require('dotenv').config();
const express=require('express'),cors=require('cors'),path=require('path'),crypto=require('crypto');
const bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),Database=require('better-sqlite3'),rate=require('express-rate-limit');
const MENU=require('./menu.json'); const {CBECON}=require('./econ'); const RU=CBECON.R; const MIN_DISH=CBECON.MIN_DISH_PRICE; const MIN_MSG='Minimum dish price is Rs '+MIN_DISH+'.';
const SECRET=process.env.JWT_SECRET; if(!SECRET||SECRET.length<24||/change-me|example|secret123/i.test(SECRET)){console.error('Set JWT_SECRET in .env to a long random value (24+ chars). Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');process.exit(1);}
const fs0=require('fs'); const DATA_DIR=process.env.DATA_DIR||__dirname; fs0.mkdirSync(DATA_DIR,{recursive:true});
const IS_PROD=process.env.NODE_ENV==='production';
if(process.env.ADMIN_PASSWORD&&(process.env.ADMIN_PASSWORD.length<10||/^(password|admin|12345678)/i.test(process.env.ADMIN_PASSWORD))){ console.error('ADMIN_PASSWORD is too weak: use 10+ characters.'); process.exit(1); }
const db=new Database(path.join(DATA_DIR,'carebite.db')); db.pragma('journal_mode=WAL'); db.pragma('synchronous=FULL'); db.pragma('busy_timeout=5000');
db.exec(`CREATE TABLE IF NOT EXISTS users(phone TEXT PRIMARY KEY,name TEXT,role TEXT,hash TEXT,status TEXT,extra TEXT,data TEXT,coins INTEGER DEFAULT 0,used_coupons TEXT DEFAULT '[]',created INTEGER);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT,customer TEXT,items TEXT,item_total INTEGER,delivery INTEGER,coupon TEXT,coupon_amt INTEGER,coins_used INTEGER,total INTEGER,method TEXT,pay_status TEXT,pay_id TEXT,address TEXT,status INTEGER DEFAULT 0,times TEXT,rejected INTEGER DEFAULT 0,cancelled INTEGER DEFAULT 0,refunded INTEGER DEFAULT 0,delivered_credit INTEGER DEFAULT 0,lat REAL,lng REAL,rating INTEGER,review TEXT,created INTEGER);
CREATE TABLE IF NOT EXISTS drafts(rzp_order TEXT PRIMARY KEY,phone TEXT,payload TEXT,amount INTEGER,order_id INTEGER);
CREATE TABLE IF NOT EXISTS stock(meal TEXT PRIMARY KEY,qty INTEGER);
CREATE TABLE IF NOT EXISTS kphotos(phone TEXT PRIMARY KEY,photo TEXT);
CREATE TABLE IF NOT EXISTS tokens(phone TEXT,token TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS otps(phone TEXT PRIMARY KEY,code TEXT,exp INTEGER,tries INTEGER DEFAULT 0);`);
try{db.exec('ALTER TABLE orders ADD COLUMN breakdown TEXT');}catch(e){}
try{db.exec('ALTER TABLE orders ADD COLUMN kitchen_note TEXT');}catch(e){}
['edits TEXT','edit_ack INTEGER DEFAULT 0','extra_min INTEGER DEFAULT 0','paid_total INTEGER','cash_due INTEGER DEFAULT 0','refund_done INTEGER DEFAULT 0'].forEach(c=>{ try{db.exec('ALTER TABLE orders ADD COLUMN '+c);}catch(e){} });
try{db.exec('ALTER TABLE users ADD COLUMN tv INTEGER DEFAULT 0');}catch(e){}
try{db.exec('ALTER TABLE orders ADD COLUMN partner TEXT');}catch(e){}
db.exec('CREATE TABLE IF NOT EXISTS login_fails(phone TEXT PRIMARY KEY,n INTEGER,until INTEGER)');
db.exec('CREATE TABLE IF NOT EXISTS otp_log(phone TEXT,at INTEGER)');
Object.keys(MENU).forEach(k=>db.prepare('INSERT OR IGNORE INTO stock VALUES(?,?)').run(k,15));
// ---- seed accounts (Admin password MUST come from env; demo accounts only if SEED_DEMO=1)
function seed(phone,name,role,pass,extra,coins){ if(db.prepare('SELECT 1 FROM users WHERE phone=?').get(phone)) return;
  db.prepare('INSERT INTO users(phone,name,role,hash,status,extra,coins,created) VALUES(?,?,?,?,?,?,?,?)').run(phone,name,role,bcrypt.hashSync(pass,12),'active',JSON.stringify(extra||{}),coins||0,Date.now()); }
if(process.env.ADMIN_PASSWORD) seed(process.env.ADMIN_PHONE||'9876500003','CareBite Admin','Admin',process.env.ADMIN_PASSWORD);
if(process.env.SEED_DEMO==='1'){ seed('9876543210','Kanak Sharma','Customer','Care@1234',{},3);
  seed('9876500001','Heart Kitchen','Kitchen Owner','Kitchen@1234',{kitchenName:'Heart Kitchen',fssai:'10020042000001'});
  seed('9876500004','Ravi Rider','Delivery Partner','Rider@1234',{vehicleNo:'UP21AB1234'}); }
const app=express(); app.disable('x-powered-by'); app.set('trust proxy',1); const APP_ORIGINS=['https://localhost','http://localhost','capacitor://localhost','ionic://localhost'].concat(String(process.env.CORS_ORIGIN||'').split(',').map(x=>x.trim()).filter(Boolean));
app.use(cors({origin:(o,cb)=>cb(null,!o||APP_ORIGINS.includes(o)),allowedHeaders:['Content-Type','Authorization']})); // the Android app runs from https://localhost; tokens are sent as Bearer headers, not cookies
app.use((req,res,next)=>{ res.setHeader('X-Content-Type-Options','nosniff'); res.setHeader('X-Frame-Options','SAMEORIGIN'); res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy','geolocation=(self), microphone=(self), camera=()'); if(req.secure) res.setHeader('Strict-Transport-Security','max-age=31536000; includeSubDomains');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://www.gstatic.com https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' data: blob:; connect-src 'self' https://nominatim.openstreetmap.org https://*.googleapis.com https://*.firebaseio.com https://fcmregistrations.googleapis.com https://lumberjack.razorpay.com https://api.razorpay.com; frame-src https://api.razorpay.com https://checkout.razorpay.com; object-src 'none'; base-uri 'self'; form-action 'self'");
  if(req.path.startsWith('/api/')) res.setHeader('Cache-Control','no-store'); next(); });
app.use('/api/',rate({windowMs:60000,max:240,standardHeaders:true,legacyHeaders:false,message:{error:'Too many requests, please slow down.'}}));
// raw body needed for Razorpay webhook signature
app.post('/api/pay/webhook',express.raw({type:'*/*'}),(req,res)=>{
  const sig=req.headers['x-razorpay-signature']||'',exp=crypto.createHmac('sha256',process.env.RAZORPAY_WEBHOOK_SECRET||'x').update(req.body).digest('hex');
  if(!process.env.RAZORPAY_WEBHOOK_SECRET||sig.length!==exp.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(exp))) return res.sendStatus(400);
  let ev; try{ ev=JSON.parse(req.body); }catch(e){ return res.sendStatus(400); } const p=ev.payload&&ev.payload.payment&&ev.payload.payment.entity;
  try{ if(ev.event==='payment.captured'&&p) finalizeDraft(p.order_id,p.id); }catch(e){ console.error('webhook finalize failed',e.message); return res.sendStatus(500); }
  res.sendStatus(200);
});
app.use(express.json({limit:'1mb'}));
const sign=u=>jwt.sign({phone:u.phone,role:u.role,tv:u.tv||0},SECRET,{expiresIn:'7d'});
const COMMON_PW=['password1','password123','12345678a','qwerty123','abcd1234','welcome123','india1234','iloveyou1','admin1234','carebite1','carebite123'];
function pwProblem(pw,phone){ pw=String(pw||''); if(pw.length<8) return 'Password needs at least 8 characters.'; if(pw.length>72) return 'Password is too long (max 72 characters).'; if(!/[A-Za-z]/.test(pw)||!/\d/.test(pw)) return 'Password needs letters and at least one number.'; if(COMMON_PW.includes(pw.toLowerCase())||pw.includes(String(phone||'~~~'))||/^(.)\1+$/.test(pw)) return 'That password is too easy to guess. Choose another.'; return null; }
const cleanName=n=>String(n||'').replace(/[<>\u0000-\u001f]/g,'').replace(/\s+/g,' ').trim().slice(0,60);
const J=s=>{try{return JSON.parse(s);}catch(e){return null;}};
function auth(req,res,next){try{const t=jwt.verify((req.headers.authorization||'').replace('Bearer ',''),SECRET);const u=db.prepare('SELECT phone,role,status,tv FROM users WHERE phone=?').get(t.phone);
  if(!u||u.status!=='active'||(u.tv||0)!==(t.tv||0)) return res.status(401).json({error:'Please log in again'}); req.user=u; next();}catch(e){res.status(401).json({error:'Please log in again'});}}
const role=(...r)=>(req,res,next)=>r.includes(req.user.role)?next():res.status(403).json({error:'Not allowed'});
db.exec('CREATE TABLE IF NOT EXISTS coin_log(id INTEGER PRIMARY KEY AUTOINCREMENT,phone TEXT,delta INTEGER,why TEXT,created INTEGER); CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT)');
const coin=(phone,d,why)=>{ if(!d) return; db.prepare('UPDATE users SET coins=coins+? WHERE phone=?').run(d,phone); db.prepare('INSERT INTO coin_log(phone,delta,why,created) VALUES(?,?,?,?)').run(phone,d,why,Date.now()); };
{ const ov=db.prepare('SELECT v FROM settings WHERE k=?').get('econ'); if(ov) try{ Object.assign(RU,JSON.parse(ov.v)); }catch(e){} } // admin-saved business rules
try{db.exec('ALTER TABLE users ADD COLUMN ref_by TEXT')}catch(e){} try{db.exec('ALTER TABLE users ADD COLUMN ref_done INTEGER DEFAULT 0')}catch(e){}
const lim=rate({windowMs:60000,max:+process.env.AUTH_RATE_PER_MIN||10,message:{error:'Too many attempts, wait a minute'}});
const DUMMY_HASH=bcrypt.hashSync('not-a-real-password-'+crypto.randomBytes(8).toString('hex'),12);
const pub=u=>({phone:u.phone,name:u.name,role:u.role,status:u.status,...(J(u.extra)||{})});
// ---- push
let fb=null; try{ if(process.env.FIREBASE_SERVICE_ACCOUNT){fb=require('firebase-admin');fb.initializeApp({credential:fb.credential.cert(J(process.env.FIREBASE_SERVICE_ACCOUNT))});} }catch(e){console.warn('Firebase disabled:',e.message);fb=null;}
async function notify(phone,title,body){ if(!fb) return; const t=db.prepare('SELECT token FROM tokens WHERE phone=?').all(phone).map(x=>x.token); if(t.length) try{await fb.messaging().sendEachForMulticast({tokens:t,notification:{title,body}});}catch(e){} }
function notifyRole(r,title,body){ db.prepare("SELECT phone FROM users WHERE role=? AND status='active'").all(r).forEach(u=>notify(u.phone,title,body)); }
// ---- auth
const SIGNUP_OTP=process.env.SIGNUP_OTP==='1'||(process.env.SIGNUP_OTP!=='0'&&!!process.env.SMS_WEBHOOK_URL);
const signupLim=rate({windowMs:3600000,max:15,message:{error:'Too many sign-ups from this network. Try again later.'}});
app.post('/api/auth/signup',signupLim,lim,(req,res)=>{
  const {phone,role:r='Customer',password,otp}=req.body||{}; const extra=(req.body&&typeof req.body.extra==='object'&&req.body.extra)||{}; const name=cleanName(req.body&&req.body.name);
  if(!/^[6-9]\d{9}$/.test(String(phone||''))||name.length<2) return res.status(400).json({error:'Please enter your name and a valid 10-digit mobile number.'});
  { const pp=pwProblem(password,phone); if(pp) return res.status(400).json({error:pp}); }
  if(SIGNUP_OTP){ const o=db.prepare('SELECT * FROM otps WHERE phone=?').get('signup:'+phone); if(!o||o.exp<Date.now()||o.tries>=5||!bcrypt.compareSync(String(otp||''),o.code)){ if(o) db.prepare('UPDATE otps SET tries=tries+1 WHERE phone=?').run('signup:'+phone); return res.status(400).json({error:'Invalid or expired OTP. Request a new one.'}); } db.prepare('DELETE FROM otps WHERE phone=?').run('signup:'+phone); }
  if(!['Customer','Kitchen Owner','Delivery Partner'].includes(r)) return res.status(403).json({error:'Role not allowed'});
  if(r==='Delivery Partner'&&!/^[A-Za-z0-9 \-]{5,15}$/.test(String(extra.vehicleNo||'').trim())) return res.status(400).json({error:'Please enter a valid vehicle number (5-15 letters/numbers).'});
  if(r==='Kitchen Owner'&&!/^\d{14}$/.test(extra.fssai||'')) return res.status(400).json({error:'FSSAI must be 14 digits'});
  if(db.prepare('SELECT 1 FROM users WHERE phone=?').get(phone)) return res.status(409).json({error:'Account already exists'});
  const status=r==='Customer'?'active':'pending', ex={};
  ['kitchenName','fssai','vehicleNo'].forEach(k=>{if(extra[k]) ex[k]=String(extra[k]).slice(0,80);});
  db.prepare('INSERT INTO users(phone,name,role,hash,status,extra,created) VALUES(?,?,?,?,?,?,?)').run(phone,name,r,bcrypt.hashSync(password,12),status,JSON.stringify(ex),Date.now());
  if(status==='pending') notifyRole('Admin','New application',name+' applied as '+r);
  const u=db.prepare('SELECT * FROM users WHERE phone=?').get(phone); res.json({user:pub(u),token:status==='active'?sign(u):null});
});
app.post('/api/auth/login',lim,(req,res)=>{
  const phone=String((req.body||{}).phone||''), password=String((req.body||{}).password||''); const u=db.prepare('SELECT * FROM users WHERE phone=?').get(phone);
  const lf=db.prepare('SELECT * FROM login_fails WHERE phone=?').get(phone); if(lf&&lf.until>Date.now()) return res.status(429).json({error:'Too many wrong attempts. Try again in '+Math.ceil((lf.until-Date.now())/60000)+' minute(s), or reset your password.'});
  const okPw=bcrypt.compareSync(password,u?u.hash:DUMMY_HASH);
  if(!u||!okPw){ if(u){ const n=((lf&&!(lf.until>0&&lf.until<=Date.now()))?lf.n:0)+1; db.prepare('INSERT OR REPLACE INTO login_fails VALUES(?,?,?)').run(phone,n>=5?0:n,n>=5?Date.now()+15*60000:0); } return res.status(401).json({error:'Incorrect mobile number or password.'}); }
  db.prepare('DELETE FROM login_fails WHERE phone=?').run(phone);
  if(u.status==='pending') return res.status(403).json({error:'Your application is waiting for admin approval.'});
  if(u.status!=='active') return res.status(403).json({error:'This account has been blocked.'});
  res.json({user:pub(u),token:sign(u)});
});
// Password reset via OTP. Set SMS_WEBHOOK_URL (MSG91/Twilio proxy) to send real SMS; without it the OTP is only logged (dev).
app.post('/api/auth/otp/request',lim,async(req,res)=>{
  const phone=String((req.body||{}).phone||''), purpose=(req.body||{}).purpose==='signup'?'signup':'reset'; if(!/^[6-9]\d{9}$/.test(phone)) return res.json({ok:true});
  db.prepare('DELETE FROM otp_log WHERE at<?').run(Date.now()-3600000); if(db.prepare('SELECT COUNT(*) c FROM otp_log WHERE phone=?').get(phone).c>=3) return res.status(429).json({error:'Too many OTP requests for this number. Try again in an hour.'}); db.prepare('INSERT INTO otp_log VALUES(?,?)').run(phone,Date.now());
  const exists=!!db.prepare('SELECT 1 FROM users WHERE phone=?').get(phone); const ok=purpose==='signup'?(SIGNUP_OTP&&!exists):exists;
  if(ok){ const code=String(crypto.randomInt(100000,1000000)), key=(purpose==='signup'?'signup:':'')+phone; db.prepare('INSERT OR REPLACE INTO otps VALUES(?,?,?,0)').run(key,bcrypt.hashSync(code,8),Date.now()+300000);
    if(process.env.SMS_WEBHOOK_URL) fetch(process.env.SMS_WEBHOOK_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,message:'CareBite OTP: '+code+'. Do not share it with anyone.'})}).catch(()=>{}); else if(!IS_PROD) console.log('[DEV OTP]',phone,code); }
  res.json({ok:true});
});
app.post('/api/auth/otp/reset',lim,(req,res)=>{
  const phone=String((req.body||{}).phone||''), code=(req.body||{}).code, password=(req.body||{}).password; const o=db.prepare('SELECT * FROM otps WHERE phone=?').get(phone);
  if(!o||o.exp<Date.now()||o.tries>=5||!bcrypt.compareSync(String(code||''),o.code)){ if(o) db.prepare('UPDATE otps SET tries=tries+1 WHERE phone=?').run(phone); return res.status(400).json({error:'Invalid or expired OTP'}); }
  { const pp=pwProblem(password,phone); if(pp) return res.status(400).json({error:pp}); }
  db.prepare('UPDATE users SET hash=?,tv=COALESCE(tv,0)+1 WHERE phone=?').run(bcrypt.hashSync(password,12),phone); db.prepare('DELETE FROM otps WHERE phone=?').run(phone); db.prepare('DELETE FROM login_fails WHERE phone=?').run(phone); res.json({ok:true});
});
// ---- profile data: whitelisted keys only. Wallet/orders/stock are NEVER accepted from client.
const SAFE=['cart','addresses','selectedAddress','user','medicines','healthLogs','schedule','family','pushEnabled','paymentMethod','useCoins','referralCode'];
app.get('/api/state',auth,(req,res)=>{ const u=db.prepare('SELECT * FROM users WHERE phone=?').get(req.user.phone);
  res.json({data:J(u.data),wallet:{careCoins:u.coins,usedCoupons:J(u.used_coupons)||[],history:db.prepare('SELECT delta,why,created FROM coin_log WHERE phone=? ORDER BY id DESC LIMIT 40').all(u.phone)},stock:Object.fromEntries(db.prepare('SELECT * FROM stock').all().map(r=>[r.meal,r.qty]))}); });
app.put('/api/state',auth,(req,res)=>{ const d=req.body&&req.body.data||{}, out={}; SAFE.forEach(k=>{if(k in d) out[k]=d[k];}); if(JSON.stringify(out).length>200000) return res.status(413).json({error:'Too much data'}); if(out.cart&&(!Array.isArray(out.cart)||out.cart.length>60)) delete out.cart; if(out.addresses&&(!Array.isArray(out.addresses)||out.addresses.length>20)) delete out.addresses;
  if(out.user){ const {role:_r,name:_n,phone:_p,dietFile:_df,dietFileData:_dd,...rest}=out.user; out.user=rest; } // prescription/diet-file upload was removed: never store it
  db.prepare('UPDATE users SET data=? WHERE phone=?').run(JSON.stringify(out),req.user.phone); res.json({ok:true}); });
// ---- server-side pricing (client totals are ignored)
const COUPONS={CARE10:{amount:10,min:100},HEALTHY50:{amount:50,min:400},WELCOME20:{amount:20,min:299}}; // amounts are caps: the no-loss rule can lower them per order
// ---- customization + allergy: what the customer asks for is stored with the order and shown to the kitchen
const CUSTOM={
  OPTS:{less_oil:'Less oil',less_salt:'Less salt',no_sugar:'No added sugar',less_spicy:'Less spicy / mild',no_onion:'No onion',no_garlic:'No garlic',no_coriander:'No coriander / garnish',extra_soft:'Extra soft / well cooked'},
  clean:v=>String(v==null?'':v).replace(/[\u0000-\u001f<>]/g,' ').replace(/\s+/g,' ').trim(),
  item(it){ const opts=(Array.isArray(it&&it.opts)?it.opts:[]).filter((o,i,a)=>CUSTOM.OPTS[o]&&a.indexOf(o)===i).slice(0,8), note=CUSTOM.clean(it&&it.note).slice(0,150); const o={}; if(opts.length) o.opts=opts; if(note) o.note=note; return o; },
  order(b,phone){ b=b||{}; const a=b.allergy||{}; const stored=(J((db.prepare('SELECT data FROM users WHERE phone=?').get(phone)||{}).data)||{}).user||{};
    const text=CUSTOM.clean([a.text,stored.allergies].filter(Boolean).join(',').split(',').filter(x=>!/^\s*(no|none|nil|na|nahi|no allergy|no allergies|koi nahi)?\s*\.?\s*$/i.test(x)).join(', ')).slice(0,200);
    const tags=[...new Set([...(Array.isArray(a.tags)?a.tags:[]),...(Array.isArray(stored.allergyTags)?stored.allergyTags:[]),...ai.tagsFromText(text)])].filter(t=>ai.ALLERGY_TAGS.includes(t));
    return {orderNote:CUSTOM.clean(b.orderNote).slice(0,200),allergy:{tags,text,none:!!a.none&&!tags.length&&!text}}; },
  // refuse an order that contains something the customer is allergic to (server-side safety net, the app blocks it first)
  check(items,kn){ for(const it of items){ const hits=ai.allergyHits(it.id,kn.allergy.tags,kn.allergy.text); if(hits.length){ const m=MENU[it.id]; throw new Error((m?m.name:'An item')+' matches your allergy ('+hits.join(', ')+'). Please remove it or choose a safe alternative.'); } } }
};
function price(phone,items,couponCode,useCoins){
  if(!Array.isArray(items)||!items.length||items.length>30) throw new Error('Cart is empty');
  const u=db.prepare('SELECT coins,used_coupons FROM users WHERE phone=?').get(phone); let item=0; const clean=[];
  for(const it of items){ const m=MENU[it.id],q=parseInt(it.qty,10); if(!m||!(q>=1&&q<=20)) throw new Error('Invalid item');
    const st=db.prepare('SELECT qty FROM stock WHERE meal=?').get(it.id); if(!st||st.qty<q) throw new Error(m.name+' is out of stock'); item+=m.price*q; clean.push(Object.assign({id:it.id,qty:q},CUSTOM.item(it))); }
  const delivery=CBECON.delivery(item), cp=COUPONS[couponCode], used=J(u.used_coupons)||[];
  const couponAmt=(cp&&!used.includes(couponCode))?CBECON.couponAmount(cp,clean,item,delivery):0;
  const coins=CBECON.coinsFor(item,u.coins,!!useCoins,{items:clean,delivery,couponAmt}), total=Math.max(item+delivery-couponAmt-coins*RU.coinValue,RU.minPay);
  return {items:clean,item,delivery,coupon:couponAmt?couponCode:null,couponAmt,coinsUsed:coins,total,
    freeDeliveryAway:item>=RU.freeAt?0:RU.freeAt-item};
}
const createOrder=db.transaction((phone,p,method,payId,address)=>{
  const now=Date.now(), times=JSON.stringify([now,null,null,null,null,null]);
  const bd=CBECON.breakdown(p.items,{item:p.item,delivery:p.delivery,coins:p.coinsUsed,couponAmt:p.couponAmt,total:p.total},method);
  const r=db.prepare("INSERT INTO orders(customer,items,item_total,delivery,coupon,coupon_amt,coins_used,total,method,pay_status,pay_id,address,times,created,breakdown,kitchen_note) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(phone,JSON.stringify(p.items),p.item,p.delivery,p.coupon,p.couponAmt,p.coinsUsed,p.total,method,payId?'paid':'cod',payId||null,address||'',times,now,JSON.stringify(bd),JSON.stringify(p.kn||null));
  if(p.coinsUsed) coin(phone,-p.coinsUsed,'Used on order #'+r.lastInsertRowid);
  if(p.coupon){ const u=db.prepare('SELECT used_coupons FROM users WHERE phone=?').get(phone); db.prepare('UPDATE users SET used_coupons=? WHERE phone=?').run(JSON.stringify([...(J(u.used_coupons)||[]),p.coupon]),phone); }
  return r.lastInsertRowid;
});
app.post('/api/orders/quote',auth,(req,res)=>{ try{res.json(price(req.user.phone,req.body.items,req.body.coupon,req.body.useCoins));}catch(e){res.status(400).json({error:e.message});} });
const kitchenMsg=(p,base)=>{ const t=p&&p.kn&&p.kn.allergy&&p.kn.allergy.tags; const c=p&&p.items&&p.items.some(i=>i.opts||i.note)||(p&&p.kn&&p.kn.orderNote); return (t&&t.length?'ALLERGY: '+t.join(', ')+'. ':'')+(c?'Has customization. ':'')+base; };
const addrOf=b=>String((b&&b.address)||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,300);
app.post('/api/orders',auth,role('Customer'),(req,res)=>{ // Cash on delivery
  try{ const adr=addrOf(req.body); if(adr.length<5) throw new Error('Please add a delivery address.'); const p=price(req.user.phone,req.body.items,req.body.coupon,req.body.useCoins); p.kn=CUSTOM.order(req.body,req.user.phone); CUSTOM.check(p.items,p.kn);
    const COD_MAX=+process.env.COD_MAX||2000; if(p.total>COD_MAX) throw new Error('Cash on delivery is limited to Rs '+COD_MAX+'. Please pay online for this order.');
    if(db.prepare("SELECT COUNT(*) c FROM orders WHERE customer=? AND method='cod' AND status<5 AND rejected=0 AND cancelled=0").get(req.user.phone).c>=3) throw new Error('You already have 3 cash orders in progress. Please wait for them or pay online.');
    const id=createOrder(req.user.phone,p,'cod',null,adr);
    notifyRole('Kitchen Owner','New order #'+id,kitchenMsg(p,'A new order is waiting.')); res.json({id,total:p.total}); }catch(e){res.status(400).json({error:e.message});} });
let rzp=null; if(process.env.RAZORPAY_KEY_ID&&process.env.RAZORPAY_KEY_SECRET){const R=require('razorpay');rzp=new R({key_id:process.env.RAZORPAY_KEY_ID,key_secret:process.env.RAZORPAY_KEY_SECRET});}
app.post('/api/auth/password',auth,rate({windowMs:15*60*1000,max:10}),(req,res)=>{ const u=db.prepare('SELECT * FROM users WHERE phone=?').get(req.user.phone); const {oldPassword,newPassword}=req.body||{};
  if(!u||!bcrypt.compareSync(String(oldPassword||''),u.hash)) return res.status(403).json({error:'Current password is incorrect.'}); const pp=pwProblem(newPassword,u.phone); if(pp) return res.status(400).json({error:pp});
  db.prepare('UPDATE users SET hash=?,tv=COALESCE(tv,0)+1 WHERE phone=?').run(bcrypt.hashSync(newPassword,12),u.phone); const u2=db.prepare('SELECT * FROM users WHERE phone=?').get(u.phone); res.json({ok:true,token:sign(u2)}); });
app.get('/api/config',(req,res)=>res.json({econ:RU,signupOtp:SIGNUP_OTP,razorpayKey:rzp?process.env.RAZORPAY_KEY_ID:null,push:!!fb,firebase:J(process.env.FIREBASE_WEB_CONFIG||'null'),vapidKey:process.env.FIREBASE_VAPID_KEY||null}));
app.post('/api/pay/order',auth,role('Customer'),async(req,res)=>{
  if(!rzp) return res.status(503).json({error:'Payments not configured'});
  try{ const adr=addrOf(req.body); if(adr.length<5) throw new Error('Please add a delivery address.'); const p=price(req.user.phone,req.body.items,req.body.coupon,req.body.useCoins); p.kn=CUSTOM.order(req.body,req.user.phone); CUSTOM.check(p.items,p.kn);
    if(p.total<1) { const id=createOrder(req.user.phone,p,'coins',null,adr); return res.json({free:true,orderId:id}); }
    const o=await rzp.orders.create({amount:p.total*100,currency:'INR',receipt:'cb_'+Date.now()});
    db.prepare('INSERT INTO drafts VALUES(?,?,?,?,NULL)').run(o.id,req.user.phone,JSON.stringify({p,address:adr}),p.total*100);
    res.json({id:o.id,amount:p.total*100,total:p.total}); }catch(e){res.status(400).json({error:e.message});} });
function finalizeDraft(rzpOrder,payId){ // idempotent: called by verify AND webhook
  return db.transaction(()=>{ const d=db.prepare('SELECT * FROM drafts WHERE rzp_order=?').get(rzpOrder); if(!d) return null; if(d.order_id) return d.order_id;
    const pl=J(d.payload); const id=createOrder(d.phone,pl.p,'online',payId,pl.address); db.prepare('UPDATE drafts SET order_id=? WHERE rzp_order=?').run(id,rzpOrder); return id; })(); }
app.post('/api/pay/verify',auth,(req,res)=>{
  const {razorpay_order_id:o,razorpay_payment_id:p,razorpay_signature:s}=req.body||{};
  const exp=crypto.createHmac('sha256',process.env.RAZORPAY_KEY_SECRET||'').update(o+'|'+p).digest('hex');
  const d=db.prepare('SELECT * FROM drafts WHERE rzp_order=? AND phone=?').get(o,req.user.phone);
  if(!d||!s||s.length!==exp.length||!crypto.timingSafeEqual(Buffer.from(s),Buffer.from(exp))) return res.status(400).json({error:'Payment verification failed'});
  const id=finalizeDraft(o,p); { const dr=db.prepare('SELECT payload FROM drafts WHERE rzp_order=?').get(o); const dp=dr&&J(dr.payload); notifyRole('Kitchen Owner','New order #'+id,kitchenMsg(dp&&dp.p,'A new paid order is waiting.')); } res.json({ok:true,orderId:id}); });
// ---- orders read + status machine (server owns status; no fake timers)
function roleBD(b,role){ if(!b) return null; return role==='Admin'?b:role==='Kitchen Owner'?{kitchen:b.kitchen}:role==='Delivery Partner'?null:{customer:b.customer}; }
const LABEL=['Order placed','Kitchen accepted','Preparing','Packed','Out for delivery','Delivered'];
const shape=(o,role)=>({bd:roleBD(J(o.breakdown),role),id:String(o.id),customer:o.customer,items:J(o.items),total:o.total,delivery:o.delivery,coinsUsed:o.coins_used,couponAmt:o.coupon_amt,couponCode:o.coupon,placedAt:o.created,statusIndex:o.status,statusTimes:J(o.times),rejected:!!o.rejected,cancelled:!!o.cancelled,refunded:!!o.refunded,rated:o.rating,reviewText:o.review,lat:o.lat,lng:o.lng,method:o.method,payStatus:o.pay_status,coinsCredited:!!o.delivered_credit,kn:J(o.kitchen_note),edits:J(o.edits)||[],editAck:o.edit_ack||0,extraMin:o.extra_min||0,cashDue:o.cash_due||0,partner:o.partner||null,...((role==='Delivery Partner'||role==='Admin')?{address:o.address}:{})});
app.get('/api/orders',auth,(req,res)=>{ const rl=req.user.role; if(rl!=='Customer'&&rl!=='Kitchen Owner'&&rl!=='Admin'&&rl!=='Delivery Partner') return res.json({orders:[],customers:{}}); const own=rl==='Customer';
  const rows=own?db.prepare('SELECT * FROM orders WHERE customer=? ORDER BY id DESC').all(req.user.phone)
    :rl==='Delivery Partner'?db.prepare('SELECT * FROM orders WHERE rejected=0 AND cancelled=0 AND ((status=3 AND partner IS NULL) OR partner=?) ORDER BY id DESC LIMIT 100').all(req.user.phone)
    :db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 300').all();
  const names={}, phones={}; [...new Set(rows.map(o=>o.customer))].forEach(ph=>{ const u=db.prepare('SELECT name FROM users WHERE phone=?').get(ph); names[ph]=u?u.name:'Customer'; if(rl==='Delivery Partner') phones[ph]=ph; }); // only people who appear in these orders
  res.json({orders:rows.map(o=>shape(o,rl)),customers:names,...(rl==='Delivery Partner'?{phones}:{})}); });
async function refund(o){ if(o.refunded) return; db.transaction(()=>{ if(o.coins_used) coin(o.customer,o.coins_used,'Restored - order #'+o.id+' cancelled');
  if(o.coupon){ const u=db.prepare('SELECT used_coupons FROM users WHERE phone=?').get(o.customer); db.prepare('UPDATE users SET used_coupons=? WHERE phone=?').run(JSON.stringify((J(u.used_coupons)||[]).filter(c=>c!==o.coupon)),o.customer); }
  db.prepare('UPDATE orders SET refunded=1 WHERE id=?').run(o.id); })();
  const amt=(o.paid_total!=null?o.paid_total:o.total)-(o.refund_done||0); if(o.method==='online'&&o.pay_id&&rzp&&amt>0) try{ await rzp.payments.refund(o.pay_id,{amount:amt*100}); }catch(e){ console.error('REFUND FAILED order',o.id,e.message); db.prepare('UPDATE orders SET refunded=0 WHERE id=?').run(o.id); } }
function moveNext(o){
  db.transaction(()=>{ if(o.status===0) J(o.items).forEach(it=>db.prepare('UPDATE stock SET qty=MAX(0,qty-?) WHERE meal=?').run(it.qty,it.id));
      const t=J(o.times); t[o.status+1]=Date.now(); db.prepare('UPDATE orders SET status=status+1,times=? WHERE id=?').run(JSON.stringify(t),o.id);
      if(o.status+1===5){ const first=db.prepare('SELECT COUNT(*) c FROM orders WHERE customer=? AND delivered_credit=1 AND id<>?').get(o.customer,o.id).c===0;
        coin(o.customer,CBECON.earn(o.item_total),'Order #'+o.id+' delivered'); if(first) coin(o.customer,RU.firstOrderBonus,'First order bonus'); db.prepare('UPDATE orders SET delivered_credit=1 WHERE id=?').run(o.id);
        if(first){ const cu=db.prepare('SELECT ref_by,ref_done FROM users WHERE phone=?').get(o.customer); // referral rewards only after the friend's first DELIVERED order
          if(cu&&cu.ref_by&&!cu.ref_done){ coin(cu.ref_by,RU.refReferrer,'Referral - friend completed first order'); coin(o.customer,RU.refNew,'Referral welcome bonus'); db.prepare('UPDATE users SET ref_done=1 WHERE phone=?').run(o.customer); } } } })();
  notify(o.customer,LABEL[o.status+1],'Order #'+o.id+': '+LABEL[o.status+1]);
  if(o.status+1===3) notifyRole('Delivery Partner','Order ready for pickup','Order #'+o.id+' is packed and waiting for a delivery partner.'); }
app.post('/api/orders/:id/:action',auth,async(req,res)=>{
  const o=db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id); if(!o) return res.sendStatus(404); const a=req.params.action, r=req.user.role;
  if(o.rejected||o.cancelled) return res.status(400).json({error:'Order is closed'});
  if(a==='cancel'){ if(r!=='Customer'||o.customer!==req.user.phone||o.status!==0) return res.status(403).json({error:'Cannot cancel now'}); db.prepare('UPDATE orders SET cancelled=1 WHERE id=?').run(o.id); await refund(o); }
  else if(a==='reject'){ if(r!=='Kitchen Owner'||o.status!==0) return res.status(403).json({error:'Not allowed'}); db.prepare('UPDATE orders SET rejected=1 WHERE id=?').run(o.id); await refund(o); notify(o.customer,'Order declined','The kitchen could not take order #'+o.id); }
  else if(a==='accept'||a==='advance'){ if(r!=='Kitchen Owner'&&r!=='Admin') return res.status(403).json({error:'Not allowed'}); if(o.status>=5) return res.status(400).json({error:'Already delivered'});
    if(a==='accept'&&o.status!==0) return res.status(400).json({error:'Already accepted'}); if(a==='advance'&&o.status===0) return res.status(400).json({error:'Accept first'});
    if(r==='Kitchen Owner'&&o.status>=3) return res.status(400).json({error:'Packed orders are picked up by a delivery partner.'});
    moveNext(o); }
  else if(a==='pickup'){ if(r!=='Delivery Partner') return res.status(403).json({error:'Not allowed'}); if(o.status!==3||o.partner) return res.status(409).json({error:'This order is no longer available'});
    const w=db.prepare('UPDATE orders SET partner=? WHERE id=? AND partner IS NULL AND status=3').run(req.user.phone,o.id); if(!w.changes) return res.status(409).json({error:'Another partner took this order'}); moveNext(o); }
  else if(a==='deliver'){ if(r!=='Delivery Partner'||o.partner!==req.user.phone) return res.status(403).json({error:'Not allowed'}); if(o.status!==4) return res.status(400).json({error:'Order is not out for delivery'}); moveNext(o); }
  else if(a==='edit'){ // customer changes quantities until the order is packed; kitchen gets it as an updated list
    if(r!=='Customer'||o.customer!==req.user.phone) return res.status(403).json({error:'Not allowed'});
    if(o.status>=3) return res.status(400).json({error:'Your order is already packed, so it can no longer be changed.'});
    const old=J(o.items), nu=(req.body||{}).items; if(!Array.isArray(nu)||nu.length>40) return res.status(400).json({error:'Invalid items'});
    const oq=Object.fromEntries(old.map(i=>[i.id,i.qty])), want={}; const seen=new Set();
    for(const it of nu){ const id=it&&it.id, q=parseInt(it&&it.qty,10); if(!MENU[id]||!(q>=0&&q<=20)) return res.status(400).json({error:'Invalid item'}); if(!(id in oq)) return res.status(400).json({error:'Only quantities of dishes already in this order can be changed.'}); if(seen.has(id)) continue; seen.add(id); want[id]=q; }
    const clean=[]; let item=0; old.forEach(i=>{ const q=(i.id in want)?want[i.id]:i.qty; if(q>0){ clean.push(Object.assign({},i,{qty:q})); item+=MENU[i.id].price*q; } });
    if(!clean.length) return res.status(400).json({error:'An order needs at least one dish.'});
    const changes=old.map(i=>({id:i.id,from:i.qty,to:(i.id in want)?want[i.id]:i.qty})).filter(c=>c.from!==c.to);
    if(!changes.length) return res.json({ok:true,changed:false});
    for(const c of changes){ const need=o.status>=1?c.to-c.from:c.to; if(need>0){ const st=db.prepare('SELECT qty FROM stock WHERE meal=?').get(c.id); if(!st||st.qty<need) return res.status(400).json({error:MENU[c.id].name+(st&&st.qty>0?' - only '+st.qty+' more available':' is out of stock')}); } }
    const delivery=CBECON.delivery(item), cp=o.coupon&&COUPONS[o.coupon], couponAmt=cp?CBECON.couponAmount(cp,clean,item,delivery):0;
    let coins=Math.min(o.coins_used||0,Math.floor(Math.max(0,item+delivery-couponAmt-RU.minPay)/RU.coinValue)); if(couponAmt>0) coins=0;
    const total=Math.max(item+delivery-couponAmt-coins*RU.coinValue,RU.minPay), paid=o.paid_total!=null?o.paid_total:(o.method==='cod'?0:o.total);
    const cashDue=o.method==='cod'?0:Math.max(0,total-paid), refundTotal=o.method==='cod'?0:Math.max(0,paid-total), refundDelta=refundTotal-(o.refund_done||0);
    const bd=CBECON.breakdown(clean,{item,delivery,coins,couponAmt,total},o.method), edits=J(o.edits)||[]; edits.push({at:Date.now(),status:o.status,changes});
    const kn=J(o.kitchen_note)||{}; if(req.body.orderNote!==undefined){ kn.orderNote=CUSTOM.clean(req.body.orderNote).slice(0,200); }
    db.transaction(()=>{ if(o.status>=1) changes.forEach(c=>db.prepare('UPDATE stock SET qty=MAX(0,qty-?) WHERE meal=?').run(c.to-c.from,c.id));
      if(coins<(o.coins_used||0)) coin(o.customer,(o.coins_used||0)-coins,'Restored - order #'+o.id+' changed');
      db.prepare('UPDATE orders SET items=?,item_total=?,delivery=?,coupon_amt=?,coins_used=?,total=?,breakdown=?,kitchen_note=?,edits=?,paid_total=?,cash_due=? WHERE id=?').run(JSON.stringify(clean),item,delivery,couponAmt,coins,total,JSON.stringify(bd),JSON.stringify(kn),JSON.stringify(edits),paid,cashDue,o.id); })();
    let refunded=true; if(refundDelta>0&&o.method==='online'&&o.pay_id&&rzp){ try{ await rzp.payments.refund(o.pay_id,{amount:refundDelta*100}); }catch(e){ refunded=false; console.error('PARTIAL REFUND FAILED order',o.id,e.message); } }
    if(refunded) db.prepare('UPDATE orders SET refund_done=? WHERE id=?').run(refundTotal,o.id);
    notifyRole('Kitchen Owner','Order #'+o.id+' UPDATED','Customer changed the quantities. Please check the new list: '+changes.map(c=>MENU[c.id].name+' '+c.from+'→'+c.to).join(', ')+'.');
    return res.json({ok:true,changed:true,total,cashDue,refund:refundDelta>0?refundDelta:0}); }
  else if(a==='ack_edit'){ if(r!=='Kitchen Owner'&&r!=='Admin') return res.status(403).json({error:'Not allowed'}); const n=(J(o.edits)||[]).length; if(n<=(o.edit_ack||0)) return res.status(400).json({error:'Nothing to confirm'});
    const extra=Math.max(0,Math.min(60,parseInt((req.body||{}).extraMin,10)||0)); db.prepare('UPDATE orders SET edit_ack=?,extra_min=COALESCE(extra_min,0)+? WHERE id=?').run(n,extra,o.id);
    notify(o.customer,'Kitchen confirmed your changes','Order #'+o.id+' updated'+(extra?' - the kitchen needs about '+extra+' extra minutes.':'.')); }
  else if(a==='location'){ if(r!=='Kitchen Owner'&&r!=='Admin'&&!(r==='Delivery Partner'&&o.partner===req.user.phone)) return res.status(403).json({error:'Not allowed'}); const {lat,lng}=req.body||{}; if(!isFinite(lat)||!isFinite(lng)) return res.status(400).json({error:'Bad coords'}); db.prepare('UPDATE orders SET lat=?,lng=? WHERE id=?').run(lat,lng,o.id); }
  else if(a==='rate'){ if(r!=='Customer'||o.customer!==req.user.phone||o.status<5) return res.status(403).json({error:'Not allowed'}); if(o.rating) return res.status(400).json({error:'You already rated this order'}); coin(o.customer,RU.reviewBonus,'Review bonus - order #'+o.id); db.prepare('UPDATE orders SET rating=?,review=? WHERE id=?').run(Math.min(5,Math.max(1,+req.body.rating||5)),String(req.body.review||'').replace(/[\u0000-\u001f]/g,' ').slice(0,500),o.id); }
  else return res.sendStatus(404);
  res.json({ok:true}); });
app.post('/api/stock',auth,role('Kitchen Owner'),(req,res)=>{ const {meal,qty}=req.body||{}; if(db.prepare("SELECT 1 FROM custom_meals WHERE id=? AND status='removed'").get(String(meal))) return res.status(400).json({error:'This meal was removed from the menu'}); if(!MENU[meal]||!(qty>=0&&qty<=999)) return res.status(400).json({error:'Bad input'}); db.prepare('UPDATE stock SET qty=? WHERE meal=?').run(qty|0,meal); res.json({ok:true}); });
// ---- admin approvals
app.get('/api/admin/pending',auth,role('Admin'),(req,res)=>res.json({pending:db.prepare("SELECT * FROM users WHERE status='pending'").all().map(pub),users:db.prepare("SELECT phone,name,role,status FROM users").all()}));
app.post('/api/admin/users/:phone/:action',auth,role('Admin'),(req,res)=>{ const m={approve:'active',block:'blocked',unblock:'active'}, a=req.params.action;
  if(a==='reject') db.prepare("DELETE FROM users WHERE phone=? AND status='pending'").run(req.params.phone); else if(m[a]) db.prepare("UPDATE users SET status=? WHERE phone=? AND role!='Admin'").run(m[a],req.params.phone); else return res.sendStatus(404);
  if(a==='approve') notify(req.params.phone,'Account approved','You can now log in.'); res.json({ok:true}); });
app.post('/api/kitchen/photo',auth,role('Kitchen Owner'),(req,res)=>{ const ph=String((req.body||{}).photo||''); if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(ph)||ph.length>450000) return res.status(400).json({error:'Use a JPEG photo under ~300 KB'}); db.prepare('INSERT OR REPLACE INTO kphotos VALUES(?,?)').run(req.user.phone,ph); res.json({ok:true}); });
app.get('/api/kitchens',auth,(req,res)=>res.json({kitchens:db.prepare("SELECT u.phone,u.name,u.extra,k.photo FROM users u LEFT JOIN kphotos k ON k.phone=u.phone WHERE u.role='Kitchen Owner' AND u.status='active'").all().map(u=>({phone:u.phone,name:(J(u.extra)||{}).kitchenName||u.name,photo:u.photo}))}));
// ---- account deletion (required by Google Play for apps that let people create accounts)
const ECON_LIMITS={coinPct:[0,0.2],earnPer100:[0,20],minPay:[0,200],freeAt:[0,3000],fee:[0,300],deliveryCost:[0,300],payFeePct:[0,0.1],refReferrer:[0,500],refNew:[0,500],reviewBonus:[0,100],firstOrderBonus:[0,500]};
app.get('/api/admin/econ',auth,role('Admin'),(req,res)=>res.json({econ:RU,limits:ECON_LIMITS}));
app.put('/api/admin/econ',auth,role('Admin'),(req,res)=>{ const b=req.body||{}, out={};
  for(const k of Object.keys(ECON_LIMITS)){ if(b[k]===undefined) continue; const v=Number(b[k]); if(!isFinite(v)||v<ECON_LIMITS[k][0]||v>ECON_LIMITS[k][1]) return res.status(400).json({error:'Invalid value for '+k}); out[k]=v; }
  Object.assign(RU,out); db.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run('econ',JSON.stringify(Object.fromEntries(Object.keys(ECON_LIMITS).map(k=>[k,RU[k]])))); res.json({ok:true,econ:RU}); });
app.post('/api/referral/redeem',auth,role('Customer'),(req,res)=>{ // reward is released later, after the friend's first delivered order
  const code=String((req.body||{}).code||'').toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,24); if(!code) return res.status(400).json({error:'Enter a code'});
  const me=db.prepare('SELECT ref_by FROM users WHERE phone=?').get(req.user.phone); if(me&&me.ref_by) return res.status(400).json({error:'You already used a referral code'});
  if(db.prepare('SELECT 1 FROM orders WHERE customer=? LIMIT 1').get(req.user.phone)) return res.status(400).json({error:'Referral codes can only be used before your first order'});
  const ref=db.prepare("SELECT phone FROM users WHERE role='Customer' AND phone<>? AND upper(data) LIKE ?").get(req.user.phone,'%\"REFERRALCODE\":\"'+code+'\"%'); if(!ref) return res.status(404).json({error:'That referral code was not found'});
  db.prepare('UPDATE users SET ref_by=? WHERE phone=?').run(ref.phone,req.user.phone); res.json({ok:true,pending:true}); });
app.delete('/api/account',auth,rate({windowMs:15*60*1000,max:10}),(req,res)=>{ const u=db.prepare('SELECT * FROM users WHERE phone=?').get(req.user.phone); if(!u) return res.sendStatus(404);
  if(u.role==='Admin') return res.status(403).json({error:'The admin account cannot be deleted here.'});
  if(!bcrypt.compareSync(String((req.body||{}).password||''),u.hash)) return res.status(403).json({error:'Incorrect password.'}); // 403, not 401, so the app does not log the person out
  const ph=u.phone, gone='deleted-'+crypto.randomBytes(4).toString('hex');
  db.transaction(()=>{ db.prepare('DELETE FROM tokens WHERE phone=?').run(ph); db.prepare('DELETE FROM otps WHERE phone=?').run(ph); db.prepare('DELETE FROM drafts WHERE phone=?').run(ph); db.prepare('DELETE FROM kphotos WHERE phone=?').run(ph);
    db.prepare("UPDATE orders SET customer=?,address='(deleted)',lat=NULL,lng=NULL,review=NULL WHERE customer=?").run(gone,ph);
    db.prepare("UPDATE custom_meals SET owner=? WHERE owner=?").run(gone,ph); db.prepare('DELETE FROM users WHERE phone=?').run(ph); })();
  res.json({ok:true}); });
app.post('/api/push/register',auth,(req,res)=>{ if(req.body.token) db.prepare('INSERT OR REPLACE INTO tokens VALUES(?,?)').run(req.user.phone,String(req.body.token)); res.json({ok:true}); });
// ---- AI assistant (key stays on the server; frontend only knows POST /api/ai/chat)
const ai=require('./ai'); const aiDaily=new Map();
// ---- kitchen-submitted meals: admin approves; photo is saved as a file under public/assets/meals/uploads
db.exec("CREATE TABLE IF NOT EXISTS custom_meals(id TEXT PRIMARY KEY,owner TEXT,data TEXT,status TEXT,created INTEGER)");
const fsm=require('fs'); const UPD=process.env.UPLOAD_DIR||path.join(__dirname,'..','public','assets','meals','uploads'); fsm.mkdirSync(UPD,{recursive:true});
app.use('/assets/meals/uploads',express.static(UPD,{index:false,dotfiles:'deny',setHeaders:r=>r.setHeader('X-Content-Type-Options','nosniff')})); // photos kitchens uploaded
const M_TAGS=['normal','diabetic','heart','kidney','liver','senior','recovery','highprotein','liquid','mood','kids','soft'], M_ALG=['dairy','gluten','nuts','soy','egg','onion','garlic','sesame'];
const pubMeal=r=>Object.assign({id:r.id,status:r.status},J(r.data)||{},{photo:'assets/meals/uploads/'+r.id+'.jpg'});
function activateMeal(r){ const d=J(r.data); if(!d) return; if(!(d.price>=MIN_DISH)){ console.warn('Meal '+r.id+' priced below Rs '+MIN_DISH+' was not put on the menu'); return; } MENU[r.id]={name:d.name,price:d.price};
  CBECON.ECON[r.id]={price:d.price,sellingPrice:d.price,ingredientCost:Math.round(d.price*0.42),packagingCost:8,commissionRate:0.15,estimatedWaste:1.8};
  db.prepare('INSERT OR IGNORE INTO stock VALUES(?,?)').run(r.id,15);
  ai.addMeal({id:r.id,name:d.name,kitchen:d.kitchen,price:d.price,kcal:d.kcal,protein:d.protein,carbs:d.carbs,fat:d.fat,tags:d.tags,allergens:d.allergens,ingredients:d.ingr,desc:d.desc}); }
db.prepare("SELECT * FROM custom_meals WHERE status='approved'").all().forEach(activateMeal);
app.get('/api/meals',(req,res)=>res.json({meals:db.prepare("SELECT * FROM custom_meals WHERE status='approved'").all().map(pubMeal),removed:db.prepare("SELECT id FROM custom_meals WHERE status='removed'").all().map(r=>r.id)}));
app.get('/api/meals/mine',auth,role('Kitchen Owner'),(req,res)=>res.json({meals:db.prepare("SELECT * FROM custom_meals WHERE owner=? ORDER BY created DESC").all(req.user.phone).map(pubMeal)}));
app.post('/api/meals',auth,role('Kitchen Owner'),(req,res)=>{ const b=req.body||{}; const num=(v,lo,hi)=>{v=Number(v);return Number.isFinite(v)&&v>=lo&&v<=hi?Math.round(v):null;};
  const name=String(b.name||'').trim(), price=num(b.price,MIN_DISH,2000), kcal=num(b.kcal,0,2000), protein=num(b.protein,0,300), carbs=num(b.carbs,0,500), fat=num(b.fat,0,300);
  const tags=(Array.isArray(b.tags)?b.tags:[]).filter(t=>M_TAGS.includes(t)), allergens=(Array.isArray(b.allergens)?b.allergens:[]).filter(a=>M_ALG.includes(a));
  const desc=String(b.desc||'').trim().slice(0,200), ingr=String(b.ingr||'').trim().slice(0,300), ph=String(b.photo||'');
  if(Number.isFinite(Number(b.price))&&Number(b.price)<MIN_DISH) return res.status(400).json({error:MIN_MSG});
  if(name.length<2||name.length>60||[price,kcal,protein,carbs,fat].includes(null)||!tags.length||!desc||!ingr) return res.status(400).json({error:'Please fill name, price, nutrition, at least one diet tag, description and ingredients'});
  if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(ph)||ph.length>450000) return res.status(400).json({error:'Add a JPEG photo under ~300 KB'});
  if(db.prepare("SELECT COUNT(*) c FROM custom_meals WHERE owner=? AND status='pending'").get(req.user.phone).c>=10) return res.status(400).json({error:'You already have 10 meals waiting for approval'});
  const u=db.prepare('SELECT name,extra FROM users WHERE phone=?').get(req.user.phone); const kitchen=(J(u.extra)||{}).kitchenName||u.name;
  const id='k'+Date.now().toString(36)+crypto.randomBytes(3).toString('hex');
  fsm.writeFileSync(path.join(UPD,id+'.jpg'),Buffer.from(ph.split(',')[1],'base64'));
  db.prepare('INSERT INTO custom_meals VALUES(?,?,?,?,?)').run(id,req.user.phone,JSON.stringify({name,kitchen,price,kcal,protein,carbs,fat,tags,allergens,desc,ingr}),'pending',Date.now());
  notifyRole('Admin','New meal to review',name+' from '+kitchen); res.json({ok:true,id}); });
app.get('/api/admin/meals',auth,role('Admin'),(req,res)=>res.json({meals:db.prepare("SELECT * FROM custom_meals WHERE status='pending'").all().map(pubMeal)}));
// ---- edit / remove kitchen-added meals
function mealFields(b,photoRequired){ const num=(v,lo,hi)=>{v=Number(v);return Number.isFinite(v)&&v>=lo&&v<=hi?Math.round(v):null;};
  const d={name:String(b.name||'').trim(),price:num(b.price,MIN_DISH,2000),kcal:num(b.kcal,0,2000),protein:num(b.protein,0,300),carbs:num(b.carbs,0,500),fat:num(b.fat,0,300),
    tags:(Array.isArray(b.tags)?b.tags:[]).filter(t=>M_TAGS.includes(t)),allergens:(Array.isArray(b.allergens)?b.allergens:[]).filter(a=>M_ALG.includes(a)),desc:String(b.desc||'').trim().slice(0,200),ingr:String(b.ingr||'').trim().slice(0,300)};
  if(Number.isFinite(Number(b.price))&&Number(b.price)<MIN_DISH) return {err:MIN_MSG};
  if(d.name.length<2||d.name.length>60||[d.price,d.kcal,d.protein,d.carbs,d.fat].includes(null)||!d.tags.length||!d.desc||!d.ingr) return {err:'Please fill name, price, nutrition, at least one diet tag, description and ingredients'};
  const ph=String(b.photo||''); if(ph||photoRequired){ if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(ph)||ph.length>450000) return {err:'Add a JPEG photo under ~300 KB'}; }
  return {d,ph}; }
function removeMeal(r){ db.prepare("UPDATE custom_meals SET status='removed' WHERE id=?").run(r.id); db.prepare('UPDATE stock SET qty=0 WHERE meal=?').run(r.id); ai.removeMeal(r.id); }
app.put('/api/meals/:id',auth,role('Kitchen Owner'),(req,res)=>{ const r=db.prepare('SELECT * FROM custom_meals WHERE id=? AND owner=?').get(req.params.id,req.user.phone); if(!r||r.status==='removed') return res.sendStatus(404);
  if(r.status==='approved') return res.status(403).json({error:'This meal is already live. Ask CareBite admin to change it, or remove it.'});
  const f=mealFields(req.body||{},false); if(f.err) return res.status(400).json({error:f.err}); const old=J(r.data)||{}; const d=Object.assign({},f.d,{kitchen:old.kitchen});
  if(f.ph) fsm.writeFileSync(path.join(UPD,r.id+'.jpg'),Buffer.from(f.ph.split(',')[1],'base64'));
  db.prepare("UPDATE custom_meals SET data=?,status='pending' WHERE id=?").run(JSON.stringify(d),r.id); notifyRole('Admin','Meal updated, please review',d.name); res.json({ok:true}); });
app.delete('/api/meals/:id',auth,role('Kitchen Owner'),(req,res)=>{ const r=db.prepare('SELECT * FROM custom_meals WHERE id=? AND owner=?').get(req.params.id,req.user.phone); if(!r||r.status==='removed') return res.sendStatus(404);
  if(r.status!=='approved') try{ fsm.unlinkSync(path.join(UPD,r.id+'.jpg')); }catch(e){} removeMeal(r); res.json({ok:true}); });
app.get('/api/admin/meals/all',auth,role('Admin'),(req,res)=>res.json({meals:db.prepare("SELECT * FROM custom_meals WHERE status IN ('approved','pending','rejected') ORDER BY created DESC").all().map(pubMeal)}));
app.put('/api/admin/meals/:id',auth,role('Admin'),(req,res)=>{ const r=db.prepare("SELECT * FROM custom_meals WHERE id=? AND status!='removed'").get(req.params.id); if(!r) return res.sendStatus(404);
  const f=mealFields(req.body||{},false); if(f.err) return res.status(400).json({error:f.err}); const old=J(r.data)||{}; const d=Object.assign({},f.d,{kitchen:old.kitchen});
  if(f.ph) fsm.writeFileSync(path.join(UPD,r.id+'.jpg'),Buffer.from(f.ph.split(',')[1],'base64'));
  db.prepare('UPDATE custom_meals SET data=? WHERE id=?').run(JSON.stringify(d),r.id); if(r.status==='approved') activateMeal(Object.assign({},r,{data:JSON.stringify(d)})); res.json({ok:true}); });
app.delete('/api/admin/meals/:id',auth,role('Admin'),(req,res)=>{ const r=db.prepare("SELECT * FROM custom_meals WHERE id=? AND status!='removed'").get(req.params.id); if(!r) return res.sendStatus(404);
  if(r.status!=='approved') try{ fsm.unlinkSync(path.join(UPD,r.id+'.jpg')); }catch(e){} removeMeal(r); notify(r.owner,'Meal removed',((J(r.data)||{}).name||'A meal')+' was removed from the menu by CareBite.'); res.json({ok:true}); });
// ---- real ratings and reviews from delivered, rated orders
app.get('/api/ratings',(req,res)=>{ const out={}; db.prepare('SELECT items,rating,review,created FROM orders WHERE rating IS NOT NULL AND rejected=0 AND cancelled=0 ORDER BY created DESC').all().forEach(o=>{ (J(o.items)||[]).forEach(it=>{ const m=out[it.id]=out[it.id]||{sum:0,count:0,reviews:[]}; m.sum+=o.rating; m.count++; if(o.review&&m.reviews.length<3) m.reviews.push({r:o.rating,t:String(o.review).slice(0,300),d:o.created}); }); });
  const r={}; Object.keys(out).forEach(k=>{ r[k]={avg:Math.round(out[k].sum/out[k].count*10)/10,count:out[k].count,reviews:out[k].reviews}; }); res.json({meals:r}); });
app.post('/api/admin/meals/:id/:action',auth,role('Admin'),(req,res)=>{ const r=db.prepare("SELECT * FROM custom_meals WHERE id=? AND status='pending'").get(req.params.id); if(!r) return res.sendStatus(404); const a=req.params.action, nm=(J(r.data)||{}).name;
  if(a==='approve'){ if(!((J(r.data)||{}).price>=MIN_DISH)) return res.status(400).json({error:MIN_MSG+' Ask the kitchen to raise the price before approving.'}); db.prepare("UPDATE custom_meals SET status='approved' WHERE id=?").run(r.id); activateMeal(r); notify(r.owner,'Meal approved',nm+' is now on the menu.'); }
  else if(a==='reject'){ db.prepare("UPDATE custom_meals SET status='rejected' WHERE id=?").run(r.id); try{fsm.unlinkSync(path.join(UPD,r.id+'.jpg'));}catch(e){} notify(r.owner,'Meal not approved',nm+' was not approved.'); }
  else return res.sendStatus(404); res.json({ok:true}); });

const aiLimiter=rate({windowMs:60000,max:Number(process.env.AI_RATE_PER_MIN)||10,keyGenerator:req=>'u:'+req.user.phone,message:{error:'Too many questions. Please wait a minute and try again.'}});
function aiDailyCap(req,res,next){ const d=new Date().toISOString().slice(0,10),k=req.user.phone+d; const n=(aiDaily.get(k)||0)+1; aiDaily.set(k,n); if(aiDaily.size>5000) aiDaily.clear(); if(n>150) return res.status(429).json({error:'Daily AI limit reached. Please try again tomorrow.'}); next(); }
app.post('/api/ai/chat',auth,aiLimiter,aiDailyCap,(req,res)=>ai.handle(req,res,{
  stockOf:id=>{ const r=db.prepare('SELECT qty FROM stock WHERE meal=?').get(id); return r?r.qty:0; },
  recentOrders:phone=>db.prepare('SELECT id,items,total,status,created,rejected,cancelled FROM orders WHERE customer=? ORDER BY id DESC LIMIT 3').all(phone).map(o=>({id:o.id,status:o.rejected?'Declined by kitchen':o.cancelled?'Cancelled':LABEL[o.status],total:o.total,items:(J(o.items)||[]).map(i=>(MENU[i.id]?MENU[i.id].name:i.id)+' x'+i.qty),placedMinutesAgo:Math.round((Date.now()-o.created)/60000)}))
}));
const ML=require('./ml')({db,ai,auth,rate,J}); app.use('/api/ml',ML.router); // machine-learning recommendations + intent model
app.get('/api/health',(req,res)=>{ try{ db.prepare('SELECT 1').get(); res.json({ok:true}); }catch(e){ res.status(500).json({ok:false}); } });
app.use(express.static(path.join(__dirname,'..','public'),{dotfiles:'deny',index:'index.html'}));
require('./auto')({app,db,auth,role,moveNext});
app.use('/api',(req,res)=>res.status(404).json({error:'Not found'}));
app.use((err,req,res,next)=>{ if(err&&err.type==='entity.parse.failed') return res.status(400).json({error:'Bad request'}); if(err&&err.type==='entity.too.large') return res.status(413).json({error:'Too much data'}); console.error('ERROR',req.method,req.path,err&&err.message); res.status(500).json({error:'Something went wrong. Please try again.'}); });
process.on('unhandledRejection',e=>console.error('UNHANDLED',e&&e.message)); process.on('uncaughtException',e=>{ console.error('UNCAUGHT',e&&e.message); });
// ---- automatic backups (every BACKUP_HOURS, default 6) + at start
const {runBackup}=require('./backup'); const BK_DIR=process.env.BACKUP_DIR||path.join(DATA_DIR,'backups');
const doBackup=()=>runBackup(db,BK_DIR,+process.env.BACKUP_KEEP||20).then(f=>console.log('Backup saved:',path.basename(f))).catch(e=>console.error('BACKUP FAILED',e.message));
if(process.env.BACKUP_OFF!=='1'){ setTimeout(doBackup,5000); setInterval(doBackup,(+process.env.BACKUP_HOURS||6)*3600000).unref(); }
const srv=app.listen(process.env.PORT||3000,()=>console.log('CareBite running on port '+(process.env.PORT||3000)));
const bye=()=>{ srv.close(()=>{ try{ db.close(); }catch(e){} process.exit(0); }); setTimeout(()=>process.exit(0),5000).unref(); }; process.on('SIGTERM',bye); process.on('SIGINT',bye);
