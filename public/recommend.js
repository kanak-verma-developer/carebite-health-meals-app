/* CareBite recommender: one explainable ranking used by Home, Cart, AI Meal Helper, Chat and Voice.
   Hard rules first (allergy, stock, veg/non-veg), then diet/condition fit, what the customer asked for, budget,
   time of day, order history, what goes with the cart, quality. Every pick comes with plain reasons. */
(function(){
const U=()=>state.user||{};
const has=(t,rx)=>rx.test(t);
// extra words (English / Hindi / Hinglish) for things MH_TAG does not know
const W={
  cheap:/sasta|sasti|cheap|budget|kam daam|kam paise|सस्ता/,
  heavy:/heavy|bhari|bhaari|pet bhar|filling|bhookh|bhukh|bhook lagi|भारी/,
  mild:/mild|less spicy|kam mirch|bina mirch|no spice|sada|simple|सादा/,
  spicy:/spicy|teekha|tikha|chatpata|तीखा/,
  sweet:/sweet|meetha|mithai|dessert|मीठा/,
  drink:/drink|pani|juice|tea|chai|coffee|lassi|chaas|buttermilk|doodh|milk|चाय|दूध/,
  fast:/quick|jaldi|fast|turant|जल्दी/
};
const SWEET=/ladoo|custard|kheer|halwa|sweet|jaggery|sugar|honey|banana|dessert|porridge/i;
const SPICY=/spicy|chilli|chili|masala|pepper|tadka|tempered/i;
const FRIED=/(?<!no |not |non-|without |never )(fried|deep|pakora|samosa|puri)/i;
const SALTY=/pickle|papad|namkeen|chaat|rasam|sambar|salted/i;
const POTASSIUM=/banana|coconut|orange|potato|tomato|spinach|pomegranate|melon|papaya|dal/i;
const PROTEIN_RX=/paneer|tofu|soya|dal|moong|rajma|chana|sprout|egg|curd|cheela|khichdi|oats/i;
const slotNow=()=>{ const h=new Date().getHours(); return h<11?'breakfast':h<16?'lunch':h<19?'snack':'dinner'; };
const textOf=m=>((m.name||'')+' '+(m.ingr||'')+' '+(m.desc||'')).toLowerCase();

function userTags(){ const u=U(), t=((u.dietType||'')+' '+(u.condition||'')+' '+(u.notes||'')).toLowerCase(), out=new Set();
  (typeof MH_TAG!=='undefined'?MH_TAG:[]).forEach(a=>{ if(a[1].test(t)) out.add(a[0]); });
  if(typeof dietTag==='function'){ const d=dietTag(); if(d) out.add(d); }
  if(u.texture==='soft'||u.texture==='liquid') out.add(u.texture);
  out.delete('normal'); return [...out]; }

function ctxFor(text,opts){ opts=opts||{}; const t=String(text||'').toLowerCase(), q=typeof mhParse==='function'?mhParse(t):{tags:[],slot:null,price:null,light:false,words:[]};
  const explicitSlot=q.slot||null;
  const c0={ text:t, q, tags:userTags(), qtags:q.tags||[], slot:explicitSlot||slotNow(), explicitSlot:!!explicitSlot, price:q.price, light:q.light,
    cheap:has(t,W.cheap), heavy:has(t,W.heavy), mild:has(t,W.mild), spicy:has(t,W.spicy), sweet:has(t,W.sweet), drink:has(t,W.drink),
    words:q.words||[], anchors:opts.anchors||[], S:(typeof stats==='function'?stats():{aff:{},freq:{},pair:{}}), cartIds:(state.cart||[]).map(c=>c.id),
    tagAff:{}, allergies:(typeof allergyTagsAll==='function'?allergyTagsAll():(U().allergyTags||[])), mine:{} };
  Object.keys(c0.S.aff||{}).forEach(id=>{ const m=typeof meal==='function'?meal(id):null; if(m) (m.tags||[]).forEach(t=>{ c0.tagAff[t]=(c0.tagAff[t]||0)+c0.S.aff[id]; }); });
  return c0; }

function score(m,c){
  const why=[]; let s=0; const tx=textOf(m), add=(v,w)=>{ s+=v; if(w&&v>0) why.push([v,w]); };
  if(typeof allergyWarning==='function'&&allergyWarning(m).length) return {s:-99,why:[[0,'Contains '+allergyWarning(m).join(', ')]]};
  if(typeof isAvailable==='function'&&!isAvailable(m.id)) return {s:-90,why:[[0,'Out of stock']]};
  if(typeof cbPrefOK==='function'&&!cbPrefOK(m)) return {s:-80,why:[]};
  const tags=m.tags||[];
  // 1 diet / condition fit
  const fitTags=tags.filter(t=>c.tags.includes(t)); if(fitTags.length){ add(Math.min(2,fitTags.length)*5,'Fits your '+(U().dietType||(TAG_L[fitTags[0]]||fitTags[0]))); }
  else if(c.tags.length&&!c.qtags.length) s-=1.5;
  if(c.tags.includes('diabetic')){ if(m.carbs>50) s-=4; if(SWEET.test(tx)&&!/no added sugar|no sugar|unsweetened/.test(tx)) s-=3; if(m.carbs<=30&&m.protein>=8) add(2,'Steady for blood sugar'); }
  if(c.tags.includes('heart')){ if(m.fat>12) s-=3; if(FRIED.test(tx)) s-=3; if(SALTY.test(tx)) s-=1.5; if(m.fat<=6&&m.kcal<=260) add(1.5,'Light on the heart'); }
  if(c.tags.includes('kidney')){ if(m.protein>15) s-=3; if(POTASSIUM.test(tx)&&!/low.?potassium/.test(tx)) s-=2; if(/low.?potassium|low.?sodium/.test(tx)) add(2,'Kidney-friendly'); }
  if(c.tags.includes('liver')){ if(m.fat>10||FRIED.test(tx)) s-=2.5; }
  if(c.tags.some(t=>t==='recovery'||t==='senior'||t==='soft')){ if(tags.includes('soft')||tags.includes('liquid')) add(2,'Soft and easy to digest'); if(SPICY.test(tx)&&!/mild|light/.test(tx)) s-=1.5; if(FRIED.test(tx)) s-=2; }
  if(c.tags.includes('highprotein')&&m.protein>=12) add(2,m.protein+' g protein');
  // 2 what they asked for right now
  const qm=tags.filter(t=>c.qtags.includes(t)); if(qm.length) add(qm.length*7,(TAG_L[qm[0]]||qm[0])+'-friendly, as you asked');
  c.words.forEach(w=>{ if((typeof MH_TAG!=='undefined'?MH_TAG:[]).some(a=>a[1].test(w))) return; if(tx.includes(w)) add(4,'Matches "'+w+'"'); });
  if(c.light){ if(m.kcal<=250) add(3,'Light, '+m.kcal+' kcal'); else if(m.kcal>350) s-=2; }
  if(c.heavy){ if(m.kcal>=280||m.protein>=12) add(3,'Filling, '+m.kcal+' kcal'); else s-=1; }
  if(c.mild&&!SPICY.test(tx)) add(1.5,'Mild'); if(c.mild&&SPICY.test(tx)) s-=2;
  if(c.spicy&&SPICY.test(tx)) add(2,'A little spice');
  if(c.sweet&&SWEET.test(tx)) add(2,'Something sweet'); if(c.sweet&&c.tags.includes('diabetic')&&SWEET.test(tx)) s-=4;
  if(c.drink&&(tags.includes('liquid')||/chai|chaas|milk|water|juice|lassi|soup/i.test(m.name))) add(3,'A drink, as you asked');
  // 3 budget
  if(c.price){ if(m.price<=c.price) add(2,'Under Rs '+c.price); else s-=6; }
  if(c.cheap) add(Math.max(0,(130-m.price)/30),'Pocket-friendly, Rs '+m.price);
  // 4 time of day
  const rx=(typeof MH_RX!=='undefined'?MH_RX:{})[c.slot]; if(rx&&rx.test(m.name)) add(c.explicitSlot?4:2,'Good for '+({breakfast:'breakfast',lunch:'lunch',snack:'a snack',dinner:'dinner'}[c.slot]));
  if(c.slot==='dinner'&&m.kcal>380) s-=2; if(c.slot==='lunch'&&m.kcal<150&&!c.light) s-=2; if(c.slot==='breakfast'&&m.kcal<100&&!c.drink) s-=1.5;
  // 5 history: what they already like, and what goes with the cart
  const aff=c.S.aff[m.id]||0; if(aff>0){ add(Math.min(3.5,1.2+aff*1.3),'You ordered this before'); }
  else { const tg=tags.reduce((a,t)=>a+(c.tagAff[t]||0),0); if(tg>0.3) add(Math.min(1.5,tg),'Similar to meals you like'); }
  let co=0,coWith=null; c.anchors.concat(c.cartIds).forEach(a=>{ const v=(c.S.pair[a]||{})[m.id]||0; if(v){ const n=v/Math.sqrt((c.S.freq[a]||1)*(c.S.freq[m.id]||1)); if(n>co){ co=n; coWith=a; } } });
  if(co){ const cm=typeof meal==='function'?meal(coWith):null; add(Math.min(3,co*4),cm?'Often ordered with '+cm.name:'Goes well with your order'); }
  if(c.cartIds.length&&!c.cartIds.includes(m.id)){ const cart=c.cartIds.map(i=>meal(i)).filter(Boolean), hasDrink=cart.some(x=>(x.tags||[]).includes('liquid')), hasProt=cart.some(x=>x.protein>=12);
    if(!hasProt&&m.protein>=12&&!c.tags.includes('kidney')) add(1.5,'Adds protein to your order'); if(!hasDrink&&(tags.includes('liquid')||/chaas|milk|soup|water/i.test(m.name))) add(1,'Completes your meal'); }
  // 6 quality + a very small business nudge
  s+=(m.rating||0)*0.9+Math.log10(1+(m.reviews||0))*0.6; if((m.rating||0)>=4.6) why.push([1,'Rated '+m.rating+'★']);
  const e=(window.CBECON&&CBECON.ECON||{})[m.id]; if(e) s+=Math.min(0.6,(e.commissionRate*m.price)/40);
  if(typeof stockOf==='function'&&stockOf(m.id)>0&&stockOf(m.id)<=3) why.push([0.5,'Only '+stockOf(m.id)+' left']);
  if(c.allergies.length) why.push([0.8,'Free from '+c.allergies.join(', ')]);
  return {s,why};
}
function reasons(why,n){ const seen=new Set(); return why.sort((a,b)=>b[0]-a[0]).map(x=>x[1]).filter(x=>!seen.has(x)&&seen.add(x)).slice(0,n||3); }
function rank(list,opts){ opts=opts||{}; const c=ctxFor(opts.text||'',opts); return (list||MEALS).map(m=>{ const r=score(m,c); return {m,s:r.s,why:reasons(r.why,opts.reasons||3)}; }).filter(x=>x.s>-50).sort((a,b)=>b.s-a.s||a.m.price-b.m.price); }
function recommend(text,opts){ opts=opts||{}; const ex=new Set(opts.exclude||[]); return rank(MEALS.filter(m=>!ex.has(m.id)),Object.assign({},opts,{text})).slice(0,opts.n||3); }

window.CBREC={rank,recommend,score,ctxFor,userTags,reasons};

// ---- wire into the app ------------------------------------------------------------
// Home / cart / upsell use cbRank(list,anchors) -> list of meals
window.cbRank=function(list,anchors){ return rank(list,{anchors:anchors||[]}).map(x=>x.m); };
// AI Meal Helper (typed + mic) and the day plan score through the same engine
mhScore=function(m,q,pk){ const c=ctxFor('',{}); c.q=q; c.qtags=q.tags||[]; c.slot=q.slot||c.slot; c.explicitSlot=!!q.slot; c.price=q.price; c.light=!!q.light; c.words=q.words||[];
  const r=score(m,c); return {m,s:r.s,why:reasons(r.why,3)}; };
mhFind=function(text,n){ const q=mhParse(text), L=MEALS.filter(mhOk); let r=L.map(m=>mhScore(m,q)).sort((a,b)=>b.s-a.s);
  const asked=(q.tags.length||q.slot||q.price||q.light||q.words.length)>0;
  const strong=r.filter(o=>o.why.some(w=>/as you asked|Matches|Under Rs|Light,|Good for|drink/i.test(w)));
  const note=!r.length?'I could not find a matching meal in the current menu.':(asked&&!strong.length?'No exact match, so here are the best meals for your profile and the time of day.':'');
  const hi=typeof mhHi==='function'&&mhHi(), note2=!hi?note:(note.indexOf('No exact')===0?'\u0915\u094b\u0908 \u092a\u0942\u0930\u093e \u092e\u0947\u0932 \u0928\u0939\u0940\u0902 \u092e\u093f\u0932\u093e, \u0907\u0938\u0932\u093f\u090f \u0906\u092a\u0915\u0940 \u092a\u094d\u0930\u094b\u092b\u093e\u0907\u0932 \u0915\u0947 \u0905\u0928\u0941\u0915\u0942\u0932 \u092e\u0940\u0932\u094d\u0938 \u0926\u093f\u0916\u093e\u090f \u0939\u0948\u0902\u0964':(note.indexOf('I could not')===0?'\u092e\u0947\u0928\u0942 \u092e\u0947\u0902 \u0905\u092d\u0940 \u0915\u094b\u0908 \u092e\u093f\u0932\u0924\u093e \u0939\u0941\u0906 \u092e\u0940\u0932 \u0928\u0939\u0940\u0902 \u092e\u093f\u0932\u093e\u0964':note));
  return {items:(strong.length>=2?strong:r).slice(0,n||4),note:note2}; };
// Home screen: show WHY each meal is picked (screens.home builds cards from cbRank; add reasons after render)
const _render=render; render=function(){ _render(); try{ if(state.screen==='home') decorateHome(); }catch(e){} };
function decorateHome(){ const rows=document.querySelectorAll('#app [onclick*="currentMealId"]'); if(!rows.length||document.getElementById('cbWhyDone')) return;
  rows.forEach(el=>{ const m=/currentMealId:'([^']+)'/.exec(el.getAttribute('onclick')||''); if(!m) return; const meal0=meal(m[1]); if(!meal0||el.querySelector('.cbwhy')) return;
    const w=rank([meal0],{reasons:1})[0]; if(!w||!w.why.length) return; const d=document.createElement('div'); d.className='small cbwhy'; d.style.cssText='color:var(--green-700);font-size:11px;margin-top:2px'; d.textContent=w.why[0]; (el.querySelector('b')||el).parentNode.appendChild(d); });
  const mk=document.createElement('i'); mk.id='cbWhyDone'; mk.style.display='none'; document.getElementById('app').appendChild(mk); }
// Chat: "recommend / suggest / what should I eat" now explains each pick
window.CBREC.chatReply=function(text){ const r=recommend(text,{n:3}); if(!r.length) return 'Add your diet details and allergies in Profile and I can suggest meals.';
  return 'Based on your diet'+(allergyTagsAll().length?', allergies ('+allergyTagsAll().join(', ')+')':'')+', past orders and the time of day:\n'+r.map((x,i)=>(i+1)+'. '+x.m.name+' (₹'+x.m.price+') — '+x.why.join('; ')).join('\n')+'\nNone of these match your saved allergies.'; };
})();
