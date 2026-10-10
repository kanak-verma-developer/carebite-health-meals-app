/* CareBite voice ordering v2: 10 Indian languages + English. Understands dish names, quantities ("2 khichdi aur ek soup"),
   Hindi/Devanagari/Hinglish spellings, small spelling mistakes, and needs ("sugar ke liye halka khana", "something under 100").
   Allergy-safe: a dish that matches the customer's allergies is never added; safe alternatives are offered instead. */
(function(){
const LANGS=[['auto','Auto','hi-IN'],['hi','हिन्दी','hi-IN'],['en','English','en-IN'],['ta','தமிழ்','ta-IN'],['te','తెలుగు','te-IN'],['bn','বাংলা','bn-IN'],['mr','मराठी','mr-IN'],['gu','ગુજરાતી','gu-IN'],['pa','ਪੰਜਾਬੀ','pa-IN'],['kn','ಕನ್ನಡ','kn-IN'],['ml','മലയാളം','ml-IN']];
// english dish word -> spoken forms in other languages (matched against the meal name)
const AL={
 khichdi:['खिचड़ी','खिचडी','கிச்சடி','ఖిచిడీ','খিচুড়ি','ખીચડી','ਖਿਚੜੀ','ಖಿಚಡಿ','ഖിച്ഡി','kichdi','khichri'],
 daliya:['दलिया','dalia','கஞ்சி','గోధుమ రవ్వ','দলিয়া','દળિયા','ਦਲੀਆ'],
 soup:['सूप','சூப்','సూప్','স্যুপ','સૂપ','ਸੂਪ','ಸೂಪ್','സൂപ്പ്','shorba'],
 cheela:['चीला','chilla','చీలా','চিলা'],
 roti:['रोटी','चपाती','சப்பாத்தி','రొట్టె','చపాతీ','রুটি','ਰੋਟੀ','ರೊಟ್ಟಿ','ചപ്പാത്തി','phulka','chapati'],
 milk:['दूध','doodh','பால்','పాలు','দুধ','દૂધ','ਦੁੱਧ','ಹಾಲು','പാല്','haldi'],
 fruit:['फल','phal','பழம்','పండ్లు','ফল','ફળ','ਫਲ','ಹಣ್ಣು','പഴം','fruits'],
 paneer:['पनीर','பன்னீர்','పన్నీర్','পনির','પનીર','ਪਨੀਰ','ಪನೀರ್'],
 oats:['ओट्स','ஓட்ஸ்','ఓట్స్','ওটস','ઓટ્સ'],
 idli:['इडली','இட்லி','ఇడ్లీ','ইডলি','ઇડલી','ਇਡਲੀ','ಇಡ್ಲಿ','ഇഡ്ഡലി'],
 dosa:['डोसा','தோசை','దోశ','দোসা','ડોસા','ಡೋಸೆ','ദോശ'],
 poha:['पोहा','போஹா','పోహా','পোহা','પૌંઆ','ਪੋਹਾ'],
 dal:['दाल','பருப்பு','పప్పు','ডাল','દાળ','ਦਾਲ','ಬೇಳೆ','പരിപ്പ്','moong','मूंग'],
 rice:['चावल','chawal','சாதம்','అన్నం','ভাত','ભાત','ਚੌਲ','ಅನ್ನ','ചോറ്'],
 sabzi:['सब्ज़ी','सब्जी','காய்கறி','కూర','সবজি','શાક','ਸਬਜ਼ੀ','ತರಕಾರಿ','പച്ചക്കറി','veg','vegetable'],
 chai:['चाय','tea','டீ','టీ','চা','ચા','ਚਾਹ','ಚಹಾ','ചായ'],
 chaas:['छाछ','chhach','buttermilk','lassi','மோர்','మజ్జిగ','ঘোল','છાશ','ਲੱਸੀ','ಮಜ್ಜಿಗೆ','മോര്'],
 coconut:['नारियल','நாரியல்','தேங்காய்','కొబ్బరి','নারকেল','નાળિયેર','ತೆಂಗಿನ','തേങ്ങ'], tarbooz:['तरबूज','watermelon','தர்பூசணி','పుచ్చకాయ','তরমুজ','તડબૂચ','ਤਰਬੂਜ਼'] };
const NUM={1:['ek','एक','one','ஒன்று','ఒకటి','এক','एक','એક','ਇੱਕ','ಒಂದು','ഒന്ന്'],2:['do','दो','two','இரண்டு','రెండు','দুই','બે','ਦੋ','ಎರಡು','രണ്ട്'],3:['teen','तीन','three','மூன்று','మూడు','তিন','ત્રણ','ਤਿੰਨ','ಮೂರು','മൂന്ന്'],4:['char','chaar','चार','four','நான்கு','నాలుగు','চার','ચાર','ਚਾਰ','ನಾಲ್ಕು','നാല്'],5:['paanch','panch','पांच','five','ஐந்து','ఐదు','পাঁচ','પાંચ','ਪੰਜ','ಐದು','അഞ്ച്']};
// 6-10 and Hindi/English number words
Object.assign(NUM,{6:['chhe','chah','chhah','छह','छः','six'],7:['saat','सात','seven'],8:['aath','आठ','eight'],9:['nau','नौ','nine'],10:['das','दस','ten']});
const NUMW=new Map(); Object.keys(NUM).forEach(n=>NUM[n].forEach(w=>NUMW.set(w.toLowerCase(),+n)));
// more Hindi / Hinglish forms for words that appear in dish names (group id = english word)
const MORE={ khichdi:['खिचड़ी','khichadi','kichdi','khichri','kichri'], soup:['सूप','shorba'], roti:['रोटी','चपाती','फुलका','chapati','phulka','chapatti'], idli:['इडली','idly','iddli'], dosa:['डोसा','dosai'], poha:['पोहा'],
 daliya:['दलिया','dalia','daliya'], oats:['ओट्स','oat'], cheela:['चीला','chilla','chila','cheela'], paneer:['पनीर'], bhurji:['भुर्जी','burji'], dal:['दाल','daal','dhal'], moong:['मूंग','मूँग','mung','moog'], rice:['चावल','chawal','chaval','bhaat','भात'], chawal:['चावल','chawal','chaval','rice'],
 sabzi:['सब्ज़ी','सब्जी','subzi','sabji','sabzee'], chai:['चाय','tea','chaay'], chaas:['छाछ','chhach','chhaachh','buttermilk','mattha','chaach'], buttermilk:['छाछ','chaas','chhach'], milk:['दूध','doodh','dudh'], haldi:['हल्दी','turmeric'], turmeric:['haldi','हल्दी'],
 ladoo:['लड्डू','laddu','laddoo','ladu'], makhana:['मखाना','makhane','makhanas','foxnut'], rajma:['राजमा'], chana:['चना','चने','chole','छोले','chickpea','chickpeas','kala'], thepla:['थेपला'], sambar:['सांभर','सांबर','sambhar'], rasam:['रसम'], curd:['दही','dahi'],
 apple:['सेब','seb'], banana:['केला','kela'], orange:['संतरा','santra'], santra:['orange','संतरा'], guava:['अमरूद','amrood'], amrood:['guava','अमरूद'], pomegranate:['अनार','anaar'], anaar:['pomegranate','अनार'], watermelon:['तरबूज','tarbooz','tarbuj'], tarbooz:['watermelon','तरबूज'],
 muskmelon:['खरबूजा','kharbooja','kharbuja','melon'], kharbooja:['muskmelon','खरबूजा','melon'], pear:['नाशपाती','nashpati'], nashpati:['pear','नाशपाती'], papaya:['पपीता','papita'], coconut:['नारियल','nariyal'], fruit:['फल','phal','fruits'], salad:['सलाद'],
 sprouts:['अंकुरित','sprout','अंकुर','sprauts'], sprout:['sprouts','अंकुरित'], tofu:['टोफू'], soya:['सोया','soy','soyabean'], peanut:['मूंगफली','moongfali','groundnut'], sandwich:['सैंडविच','sandwich','sandwhich'], cheese:['चीज़','चीज','cheez'], corn:['कॉर्न','भुट्टा','bhutta','makka'],
 potato:['आलू','aloo'], tomato:['टमाटर','tamatar'], cucumber:['खीरा','kheera'], barley:['जौ','jau'], ragi:['रागी','nachni'], multigrain:['मल्टीग्रेन'], pulao:['पुलाव','pulav','pulaw'], kanji:['कांजी'], stew:['स्टू'], smoothie:['स्मूदी'], custard:['कस्टर्ड'], chaat:['चाट'], chutney:['चटनी'], thali:['थाली'],
 gourd:['lauki','लौकी','tori','turai','karela'], cauliflower:['गोभी','gobi','phoolgobhi'], methi:['मेथी'], porridge:['porrige','porridge'], water:['पानी','pani'], curry:['करी'], masala:['मसाला'], bowl:['कटोरी','bowl'], basil:['तुलसी'], herbal:['हर्बल'] };
const ALIAS={}; const addForms=(k,arr)=>{ ALIAS[k]=(ALIAS[k]||[]).concat(arr.map(x=>x.toLowerCase())); };
Object.keys(AL).forEach(k=>addForms(k,AL[k])); Object.keys(MORE).forEach(k=>addForms(k,MORE[k]));
ALIAS.milk=(ALIAS.milk||[]).filter(x=>x!=='haldi'); // 'haldi milk' is two words; haldi must not turn every turmeric dish into milk
// word -> group id (all spellings of one thing share an id)
const G=new Map(); Object.keys(ALIAS).forEach(k=>{ const g=G.get(k)||k; G.set(k,g); ALIAS[k].forEach(f=>{ if(!G.has(f)) G.set(f,g); }); });
const gid=w=>G.get(w)||G.get(w.replace(/(es|s)$/,''))||w;
const GENERIC=new Set(['bowl','with','soft','low','light','fresh','steamed','veg','vegetable','seasonal','healthy','friendly','oil','salt','sugar','fat','senior','kids','mini','slices','cubes','mixed','platter','snack','sweet','lite','and','clear','potassium','sodium','the','heart','sweet','roasted','plain','special','style']);
const FILL=new Set(['please','plz','pls','order','karo','kar','karna','karde','kardo','dena','de','dedo','dijiye','dijiyega','lao','lena','lunga','lungi','hai','hain','want','wanna','need','give','get','add','cart','mein','me','mujhe','mere','meri','liye','chahiye','chahie','chaiye','i','a','an','the','plate','plates','glass','cup','katori','piece','pieces','wala','wali','wale','ke','ka','ki','ko','se','bhi','total','some','one','aap','aur','and','or','plus','tatha','और','औरr','मुझे','चाहिए','दे','दीजिए','कर','करो','प्लेट','गिलास','कटोरी','एक','वाला','वाली','के','को','का','की','से','मैं','में']);
const NEEDW=new Set(['khana','khane','khaana','halka','halke','halki','sugar','shugar','diabetes','diabetic','bp','heart','kidney','liver','protein','gym','sasta','sasti','cheap','budget','breakfast','lunch','dinner','snack','nashta','naashta','subah','raat','shaam','dopahar','bhook','bhookh','lagi','lagta','kuch','something','anything','best','good','achha','accha','healthy','meal','food','rupay','rupaye','rupees','rs','under','below','kam','tak','spicy','mild','meetha','naram','tasty','weak','bukhar','fever','surgery','senior','kids','bachha','mujhe','suggest','recommend','batao','sujhao']);
const SEPW=new Set(['aur','and','or','plus','tatha','और','phir','then','with','saath','साथ','तथा',',']);
const lev=(a,b)=>{ if(Math.abs(a.length-b.length)>2) return 9; const d=Array.from({length:a.length+1},(_,i)=>[i]); for(let j=1;j<=b.length;j++) d[0][j]=j; for(let i=1;i<=a.length;i++) for(let j=1;j<=b.length;j++) d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1)); return d[a.length][b.length]; };
const norm=s=>String(s||'').toLowerCase().replace(/[०-९]/g,c=>'०१२३४५६७८९'.indexOf(c)).replace(/[,;।.!?]+/g,' , ');
const tok=s=>norm(s).split(/[^\p{L}\p{M}\p{N},]+/u).filter(Boolean);
const YES=['haan','han','ha','yes','yeah','ok','okay','theek','thik','हाँ','हां','ठीक'];

// ---------- index of the live menu (rebuilt per call: custom meals can appear any time) ----------
function buildIndex(){
  const list=MEALS.filter(m=>m&&m.name), df=new Map(), mt=new Map();
  list.forEach(m=>{ const ws=m.name.toLowerCase().replace(/[^a-z ]/g,' ').split(/\s+/).filter(w=>w.length>=3&&w!=='and'&&w!=='with'), ids=[...new Set(ws.map(gid))]; mt.set(m.id,ids); ids.forEach(i=>df.set(i,(df.get(i)||0)+1)); });
  const N=list.length||1, wt=i=>GENERIC.has(i)?0.25:Math.log(1+N/(df.get(i)||1));
  return {list,mt,wt};
}
function qmatch(q,mid,ix){ // does query token q (group id or raw) match one of meal's word ids? -> {id,fuzzy} or null
  const ids=ix.mt.get(mid); if(ids.includes(q)) return {id:q,fuzzy:false};
  if(q.length>=5&&!NEEDW.has(q)&&/^[a-z]+$/.test(q)){ for(const i of ids){ if(i.length>=5&&/^[a-z]+$/.test(i)&&!NEEDW.has(i)&&lev(q,i)<=(i.length>=8?2:1)) return {id:i,fuzzy:true}; } }
  return null;
}
function preferRank(ms,text){ // order equally-good dishes by how well they suit this customer (allergy, diet, history, rating, what they said)
  if(window.CBREC){ const r=CBREC.rank(ms,{reasons:1,text:text||''}); const seen=new Set(r.map(x=>x.m.id)); return r.map(x=>x.m).concat(ms.filter(m=>!seen.has(m.id))); }
  return ms.slice().sort((a,b)=>(b.rating||0)-(a.rating||0)); }

// ---------- split the sentence into "I want N of X" parts ----------
function segments(text){
  const t=tok(text), segs=[]; let cur={qty:null,toks:[]};
  const flush=()=>{ if(cur.toks.length||cur.qty!=null) segs.push(cur); cur={qty:null,toks:[]}; };
  for(let i=0;i<t.length;i++){ const w=t[i];
    if(w===','||SEPW.has(w)){ if(cur.toks.length) flush(); continue; }
    const isNum=/^\d{1,2}$/.test(w)?+w:(NUMW.has(w)&&!(w==='do'&&i>0&&/^(do|karo)$/.test(t[i-1]||''))?NUMW.get(w):null);
    if(isNum!=null&&isNum>=1&&isNum<=20){
      const nxt=t[i+1];
      if(cur.toks.length&&cur.qty==null&&(nxt===undefined||nxt===','||SEPW.has(nxt)||NUMW.has(nxt)||/^\d/.test(nxt))){ cur.qty=isNum; continue; } // "khichdi 2"
      if(cur.toks.length||cur.qty!=null) flush(); cur.qty=isNum; continue; }
    if(FILL.has(w)) continue; cur.toks.push(w); }
  flush(); return segs.filter(s=>s.toks.length);
}

// ---------- main: text -> {items, suggestions, unknown} ----------
function analyze(text,u){
  const ix=buildIndex(), items=[], used=new Set(), leftovers=[];
  segments(text).forEach(seg=>{
    let ids=seg.toks.map(gid), left=ids.slice(), got=0;
    while(left.length&&got<2){
      const cands=ix.list.map(m=>{ const mids=ix.mt.get(m.id), hit=[]; left.forEach(q=>{ const h=qmatch(q,m.id,ix); if(h) hit.push(h); });
        const hw=hit.reduce((a,h)=>a+ix.wt(h.id)*(h.fuzzy?0.55:1),0), mw=mids.reduce((a,i)=>a+ix.wt(i),0)||1, strong=hit.some(h=>!GENERIC.has(h.id));
        return {m,hit,hw,cover:hw/mw,strong,fz:hit.some(h=>h.fuzzy)}; }).filter(c=>c.strong&&c.hw>0);
      if(!cands.length) break;
      cands.sort((a,b)=>b.hw-a.hw||b.cover-a.cover); const top=cands[0];
      if(got>0&&top.cover<0.7) break;                       // a 2nd dish in one phrase needs to be a clear match
      // dishes that match what was said equally well (e.g. 6 kinds of khichdi): choose by what suits this customer
      const tied=cands.filter(c=>Math.abs(c.hw-top.hw)<0.01&&c.fz===top.fz).map(c=>c.m);
      const near=cands.filter(c=>c.hw>=top.hw*0.6&&!tied.includes(c.m)).map(c=>c.m);
      const pool=preferRank(tied.concat(near),text).filter((m,i,a)=>a.findIndex(x=>x.id===m.id)===i);
      // keep the best-suited dish from the exact-match group first, then the near matches
      const ordered=pool.filter(m=>tied.includes(m)).concat(pool.filter(m=>!tied.includes(m)));
      const pick=ordered[0]; if(!used.has(pick.id)){ used.add(pick.id);
        const blocked=allergyWarning(pick);
        items.push({id:pick.id,qty:seg.qty||1,alts:ordered.slice(1,5).map(m=>m.id),blocked,pos:items.length}); }
      left=left.filter(q=>!qmatch(q,top.m.id,ix)); got++;
    }
    if(!got) leftovers.push(seg.toks.join(' '));
  });
  let suggestions=[];
  if(!items.length&&window.CBREC){ suggestions=CBREC.recommend(String(text||''),{n:4}).map(x=>({id:x.m.id,why:x.why})); }
  return {items,suggestions,unknown:leftovers};
}
const parse=(text,u)=>analyze(text,u).items;

// ---------- listening ----------
const cur=()=>LANGS.find(l=>l[0]===(state.voiceLang||'auto'))||LANGS[0];
// Language chips removed: recognition is fixed to Hindi (hi-IN), which also understands Hinglish.
// Change to 'en-IN' here if you want English only.
const recLang=()=>'hi-IN';
let rec=null, guard=null;
const stopRec=()=>{ try{ rec&&rec.stop(); }catch(e){} clearTimeout(guard); };
window.setVoiceLang=k=>{ state.voiceLang=k; save(); render(); };
window.toggleVoiceMute=()=>{ state.voiceMute=!state.voiceMute; if(state.voiceMute){ try{ speechSynthesis.cancel(); }catch(e){} } save(); render(); };
const ERR={ 'not-allowed':'Microphone is blocked. Tap the lock icon in the address bar, allow Microphone, then try again. You can also type your order below.',
  'service-not-allowed':'Voice needs a secure page (https or localhost) and microphone permission. You can type your order below.',
  'no-speech':'I did not hear anything. Tap the mic, wait for "Listening", then speak clearly.', 'audio-capture':'No microphone found. Please connect one or type your order below.',
  'network':'Voice recognition needs an internet connection. Please check it, or type your order below.', 'language-not-supported':'This language is not supported by your browser. Please type your order below.', 'aborted':'' };
function showErr(m){ state.voiceListening=false; state.voiceErr=m; state.voiceTranscript=null; state.voiceItems=null; state.voiceSug=null; save(); render(); }
window.startVoice=function(){
  if(state.voiceListening){ stopRec(); return; }
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR) return showErr('Voice input works in Chrome, Edge or Samsung Internet. In this browser please type your order below.');
  try{ speechSynthesis.cancel(); }catch(e){}
  state.voiceListening=true; state.voiceErr=null; state.voiceTranscript=null; state.voiceItems=null; state.voiceSug=null; state.voiceLive=''; save(); render();
  let finals=null, interim='', err=null, done=false;
  const finish=()=>{ if(done) return; done=true; clearTimeout(guard); state.voiceListening=false;
    if(finals&&finals.length) return handleVoiceText(finals);
    if(interim) return handleVoiceText([interim]);
    showErr(err?(ERR[err]!==undefined?ERR[err]:'Voice error: '+err):ERR['no-speech']); };
  try{ rec=new SR(); rec.lang=recLang(); rec.interimResults=true; rec.continuous=false; rec.maxAlternatives=4;
    rec.onresult=e=>{ for(let i=e.resultIndex;i<e.results.length;i++){ const r=e.results[i]; if(r.isFinal){ finals=[...r].map(a=>a.transcript); } else { interim=r[0].transcript; const el=document.getElementById('voiceLive'); if(el) el.textContent='“'+interim+'”'; } } };
    rec.onerror=e=>{ err=e.error; }; rec.onend=finish;
    rec.start(); guard=setTimeout(()=>{ try{ rec.stop(); }catch(e){} setTimeout(finish,600); },12000);
  }catch(e){ err='audio-capture'; finish(); }
};
// text can be a string (typed) or an array of recognition alternatives (best first)
window.handleVoiceText=function(text){
  const alts=(Array.isArray(text)?text:[text]).map(x=>String(x||'').trim()).filter(Boolean);
  state.voiceListening=false; state.voiceErr=null;
  if(!alts.length) return showErr(ERR['no-speech']);
  let best=alts[0], res=analyze(best,state.user);
  for(const a of alts.slice(1)){ if(res.items.length) break; const r=analyze(a,state.user); if(r.items.length){ best=a; res=r; } }
  state.voiceTranscript=best; state.voiceItems=res.items; state.voiceSug=res.suggestions; state.voiceMatch=res.items[0]?res.items[0].id:null; state.voiceUnknown=res.unknown; save(); render();
  readBack();
};
function readBack(){ if(state.voiceMute||!window.speechSynthesis) return; try{
  const ok=(state.voiceItems||[]).filter(x=>!x.blocked.length), hi=recLang().startsWith('hi'); let msg;
  if(ok.length){ const tot=ok.reduce((s,x)=>s+meal(x.id).price*x.qty,0); msg=hi?('Aapne bola: '+ok.map(x=>x.qty+' '+meal(x.id).name).join(', ')+'. Kul '+tot+' rupaye. Cart mein dalne ke liye green button dabayein.'):('I heard '+ok.map(x=>x.qty+' '+meal(x.id).name).join(', ')+'. Total '+tot+' rupees. Tap the green button to add to cart.'); }
  else if((state.voiceItems||[]).length) msg=hi?'Ye dish aapki allergy se match karti hai. Main safe options dikha raha hoon.':'That dish matches your allergy, so I cannot add it. Here are safe options.';
  else if((state.voiceSug||[]).length) msg=hi?'Main ye dishes suggest karta hoon: '+state.voiceSug.slice(0,3).map(x=>meal(x.id).name).join(', '):'I suggest: '+state.voiceSug.slice(0,3).map(x=>meal(x.id).name).join(', ');
  else msg=hi?'Mujhe koi dish samajh nahi aayi. Dish ka naam bolein, jaise khichdi.':'I could not find that dish. Please say a dish name like khichdi.';
  speechSynthesis.cancel(); const s=new SpeechSynthesisUtterance(msg); s.lang=hi?'hi-IN':'en-IN'; s.rate=0.9; speechSynthesis.speak(s); }catch(e){} }

// ---------- editing the result before adding ----------
window.voiceQty=(i,d)=>{ const it=(state.voiceItems||[])[i]; if(!it) return; it.qty=Math.max(1,Math.min(20,it.qty+d)); save(); render(); };
window.voiceDrop=i=>{ (state.voiceItems||[]).splice(i,1); save(); render(); };
window.voiceSwap=(i,id)=>{ const it=(state.voiceItems||[])[i]; if(!it) return; const old=it.id; it.alts=[old].concat(it.alts.filter(a=>a!==id)).slice(0,5); it.id=id; it.blocked=allergyWarning(meal(id)); save(); render(); };
window.voiceAddOne=id=>{ addToCart(id); render(); };
window.confirmVoice=function(){ let n=0; (state.voiceItems||[]).forEach(x=>{ if(x.blocked&&x.blocked.length) return; const b=cartQtyOf(x.id); addToCart(x.id,x.qty); if(cartQtyOf(x.id)>b) n++; });
  if(!n){ toast('Nothing could be added'); return render(); } state.voiceItems=null; state.voiceTranscript=null; save(); go('cart'); };
// the AI Meal Helper mic shares the same listener and error messages
window.mhMic=function(){ const SR=window.SpeechRecognition||window.webkitSpeechRecognition; if(!SR) return toast(ERR['not-allowed'].indexOf('x')>-1?'Voice works in Chrome or Edge. Please type.':'');
  try{ const r=new SR(); r.lang=(typeof mhHi==='function'&&mhHi())?'hi-IN':'en-IN'; let got=false; r.onresult=e=>{ got=true; MH.q=e.results[0][0].transcript; mhRun(); }; r.onerror=e=>toast(ERR[e.error]||'Could not hear you. Please try again.'); r.onend=()=>{ if(!got) toast(ERR['no-speech']); }; r.start(); toast((typeof mhHi==='function'&&mhHi())?'सुन रहे हैं...':'Listening...'); }catch(e){ toast('Voice input is not available'); } };

// ---------- screen ----------
const card=(x,i)=>{ const m=meal(x.id); if(!m) return ''; const bad=x.blocked&&x.blocked.length;
  const alts=(bad?safeAlts(m):x.alts.map(meal).filter(a=>a&&!allergyWarning(a).length&&isAvailable(a.id))).slice(0,4);
  return `<div class="card" style="text-align:left;${bad?'border:1.5px solid var(--clay);background:rgba(224,96,63,.07)':''}"><div class="row"><div class="photo sm">${mealVisual(m)}</div><div style="flex:1;min-width:0"><b style="font-size:16px">${esc(m.name)}</b><br><span class="price">₹${m.price*x.qty}</span>${isAvailable(m.id)?'':' <span class="pill clay">Out of stock</span>'}</div>
   <button onclick="voiceDrop(${i})" aria-label="Remove" style="background:none;border:0;font-size:22px;color:var(--slate);padding:6px">×</button></div>
   ${bad?`<p class="small" style="color:var(--clay);font-weight:600;margin-top:6px">⚠ Not safe for you — contains ${esc(x.blocked.join(', '))}. This dish will not be added.</p>`:`<div class="between" style="margin-top:8px"><span class="small">How many?</span><div class="qty"><button onclick="voiceQty(${i},-1)">–</button>${x.qty}<button onclick="voiceQty(${i},1)">+</button></div></div>`}
   ${alts.length?`<div class="small" style="margin:8px 0 4px;font-weight:600">${bad?'Safe options for you:':'Did you mean:'}</div><div class="row" style="flex-wrap:wrap;gap:6px">${alts.map(a=>`<button class="tab" style="font-size:13px;padding:6px 12px" onclick="voiceSwap(${i},'${a.id}')">${esc(a.name)} · ₹${a.price}</button>`).join('')}</div>`:''}</div>`; };
function safeAlts(m){ return window.CBREC?CBREC.rank(MEALS.filter(x=>x.id!==m.id&&(x.tags||[]).some(t=>(m.tags||[]).includes(t))),{reasons:1}).slice(0,4).map(r=>r.m):[]; }
screens.voice=()=>{
  const it=state.voiceItems||[], ok=it.filter(x=>!(x.blocked&&x.blocked.length)&&meal(x.id)), tot=ok.reduce((s,x)=>s+meal(x.id).price*x.qty,0), sug=state.voiceSug||[], listening=state.voiceListening;
  const hasRes=state.voiceTranscript&&!listening;
  return `<div class="content" style="padding-top:16px;text-align:center;padding-bottom:30px;">${backBtn('home')}
  <div class="between" style="margin-top:14px"><h2 style="margin:0;">${L().speak}</h2><button class="tab" onclick="toggleVoiceMute()" style="font-size:12px;padding:6px 12px">${state.voiceMute?'🔇 Voice reply off':'🔊 Voice reply on'}</button></div>
  <p class="small" style="margin:6px 0 10px;">Tap the mic and say what you want, e.g. <b>"2 khichdi aur ek soup"</b></p>
  <button class="mic-btn ${listening?'listening':''}" style="width:112px;height:112px;margin-top:12px" onclick="startVoice()" aria-label="${listening?'Stop':'Speak'}">${ic('mic',44)}</button>
  <p style="margin-top:12px;font-size:17px;font-weight:600;color:${listening?'var(--clay)':'var(--green-700)'}">${listening?'Listening… बोलिए (tap to stop)':'Tap to speak'}</p>
  <p id="voiceLive" class="small" style="min-height:20px;font-style:italic">${listening&&state.voiceLive?esc(state.voiceLive):''}</p>
  ${state.voiceErr?`<div class="card" style="text-align:left;border:1.5px solid var(--clay);background:rgba(224,96,63,.07)"><p class="small" style="color:var(--clay);font-weight:600">${esc(state.voiceErr)}</p></div>`:''}
  ${hasRes?`<div class="card" style="text-align:left;margin-top:10px"><span class="small" style="font-weight:600">You said</span><p style="margin-top:4px;font-size:17px;font-style:italic">"${esc(state.voiceTranscript)}"</p></div>
   ${it.map(card).join('')}
   ${ok.length?`<button class="btn primary" style="font-size:18px;padding:16px;margin-top:6px" onclick="confirmVoice()">${ic('check',20)} Add to cart · ₹${tot}</button>`:''}
   ${(!it.length&&sug.length)?`<div class="card" style="text-align:left;background:var(--mint-soft);border:none"><b style="font-size:14px">${/(\\d|under|below|sasta|cheap)/i.test(state.voiceTranscript)||true?'Here is what I suggest for you':''}</b><p class="small" style="margin-top:2px">Chosen from your diet, allergies, past orders and the time of day. None contain your allergens.</p></div>
     ${sug.map(x=>{ const m=meal(x.id); if(!m) return ''; return `<div class="card" style="text-align:left"><div class="row" style="cursor:pointer" onclick="go('meal',{currentMealId:'${m.id}'})"><div class="photo sm">${mealVisual(m)}</div><div style="flex:1;min-width:0"><b style="font-size:15px">${esc(m.name)}</b><br><span class="small">${m.kcal} kcal · ₹${m.price}</span></div></div>${(x.why||[]).length?`<div style="margin:6px 0 2px">${x.why.map(w=>`<span class="pill" style="margin:0 4px 4px 0;font-size:11px">${esc(w)}</span>`).join('')}</div>`:''}<button class="btn primary sm" style="margin-top:6px" onclick="voiceAddOne('${m.id}')">${cartQtyOf(m.id)?'Added ('+cartQtyOf(m.id)+') — add one more':'Add to cart'}</button></div>`; }).join('')}
     <button class="btn outline" onclick="go('cart')">Go to cart</button>`:''}
   ${(!it.length&&!sug.length)?`<p class="small" style="margin-top:12px">I could not find a meal. Say a dish name like "khichdi", or a need like "sugar ke liye halka" or "under 100". You can also type below.</p>`:''}
   <button class="btn outline" style="margin-top:8px" onclick="startVoice()">${ic('mic',16)} Speak again</button>`:''}
  <div class="card" style="text-align:left;margin-top:22px"><div class="field" style="margin-bottom:10px"><label>Or type your order</label><input id="voiceText" placeholder="e.g. 2 khichdi aur ek soup" onkeydown="if(event.key==='Enter')submitVoiceText()"></div><button class="btn outline" onclick="submitVoiceText()">Find meal</button></div></div>`;
};
window.CBVOICE={parse,analyze};
})();