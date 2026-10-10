/* CareBite on-device AI: Hinglish intent detection, health-aware recommender, allergy safety, emergency check.
   Works offline (demo mode). When the server is connected, the Gemini chat is used instead. */
(function(){
const LEX={ // word fragments (English / Hindi / Hinglish) -> meal tag
 diabetic:['sugar','shugar','diabet','madhumeh','मधुमेह','शुगर'],
 heart:['heart','bp','blood pressure','cholesterol','dil ','दिल','हृदय'],
 kidney:['kidney','gurda','gurde','किडनी','गुर्दे','stone','pathri'],
 liver:['liver','jaundice','piliya','लिवर','fatty'],
 recovery:['surgery','operation','bukhar','fever','weak','kamzor','kamjor','recovery','thakan','कमज़ोर','बुखार'],
 soft:['soft','nigal','daant','दांत','chew'],
 liquid:['liquid','soup','pet kharab','loose','dast','ulti','pet dard','पेट'],
 senior:['dadi','dada','nani','nana','bujurg','budhe','senior','बुज़ुर्ग','papa','mummy'],
 kids:['bachha','bacha','bachcha','kid','child','बच्चे'],
 highprotein:['protein','gym','muscle','प्रोटीन'],
 mood:['udaas','stress','tension','mood','anxious','sad','उदास','neend'] };
const ALG={dairy:['dairy','doodh','milk','paneer','dahi','दूध'],gluten:['gluten','gehu','wheat','गेहूं'],nuts:['nut','badam','kaju','मूंगफली','peanut'],onion:['onion','pyaaz','pyaz','प्याज'],egg:['egg','anda','अंडा'],soy:['soy'],garlic:['garlic','lahsun'],sesame:['sesame','til ']};
const EMERG=['chest pain','seene mein dard','सीने में दर्द','saans nahi','सांस नहीं','breathless','behosh','unconscious','faint','bleeding','khoon','suicide','zeher','overdose','stroke','seizure','daura'];
const hit=(t,arr)=>arr.some(w=>t.includes(w));
const tagsFromText=t=>Object.keys(LEX).filter(k=>hit(t,LEX[k]));
const userTags=u=>tagsFromText(((u&&u.condition)||'').toLowerCase()+' '+((u&&u.notes)||'').toLowerCase());
const userAllergens=(u,t)=>[...new Set([...((u&&u.allergyTags)||[]),...Object.keys(ALG).filter(k=>hit(t||'',ALG[k])&&/(allerg|nahi|no |without|se bach|mat)/.test(t))])];
const slot=()=>{const h=new Date().getHours();return h<11?'morning':h<16?'lunch':h<19?'snack':'dinner';};

function score(m,ctx){
  const why=[]; let s=0;
  if(m.allergens.some(a=>ctx.allergens.includes(a))) return {s:-99,why:['Contains '+m.allergens.filter(a=>ctx.allergens.includes(a)).join(', ')]};
  const hv=m.tags.filter(t=>ctx.tags.includes(t)); if(hv.length){ s+=4*hv.length; why.push('Matches your '+hv[0]+' needs'); }
  const qv=m.tags.filter(t=>(ctx.query||[]).includes(t)); if(qv.length){ s+=5*qv.length; why.push('Fits what you asked for'); }
  const aff=m.tags.filter(t=>ctx.history[t]).reduce((a,t)=>a+ctx.history[t],0); if(aff){ s+=Math.min(3,aff); why.push('Similar to meals you ordered'); }
  const sl=ctx.slot; if((sl==='morning'&&m.kcal<=260)||(sl==='dinner'&&m.kcal<=300)||(sl==='snack'&&m.kcal<=200)){ s+=1.5; why.push('Light for '+sl); }
  if(ctx.allergens.length) why.push('Free from '+ctx.allergens.join(', '));
  s+=m.rating*0.8+Math.log10(1+(m.reviews||0))*0.6;
  if(ctx.tags.includes('diabetic')&&m.carbs>50) s-=3;
  if(ctx.tags.includes('heart')&&m.fat>12) s-=2;
  if(ctx.tags.includes('kidney')&&m.protein>15) s-=2;
  return {s,why};
}
function ctxFor(u,orders,text){
  const history={}; (orders||[]).forEach(o=>(o.items||[]).forEach(i=>{const m=MEALS.find(x=>x.id===i.id); if(m) m.tags.forEach(t=>history[t]=(history[t]||0)+1);}));
  return {tags:userTags(u),allergens:userAllergens(u,text),query:tagsFromText(text||''),history,slot:slot()};
}
function recommend(u,orders,text,n){
  const c=ctxFor(u,orders,text||'');
  return MEALS.map(m=>({m,...score(m,c)})).filter(x=>x.s>-50).sort((a,b)=>b.s-a.s).slice(0,n||4).map(x=>({...x.m,why:x.why[0]||'Popular and well rated',whyAll:x.why}));
}
function reply(text,mode,u,orders){
  const t=' '+text.toLowerCase()+' ';
  if(hit(t,EMERG)) return {emergency:true,text:'⚠ This may be an emergency. Please call 112 (or your local emergency number) or go to the nearest hospital right now. I cannot help with emergencies.'};
  const picks=recommend(u,orders,text,3), q=tagsFromText(t), al=userAllergens(u,t);
  let intro;
  if(/(medicine|dawai|dawa|tablet|dose)/.test(t)) return {text:'I can\'t advise on medicines or doses. Please ask your doctor or pharmacist. I can still suggest meals that suit your care profile.',suggestions:picks};
  if(mode==='support'&&/(order|refund|delivery|coin|payment|track)/.test(t)&&!q.length) return {text:'For orders, open My Orders on Home. You can track delivery, reorder, or raise a refund request from there.',suggestions:[]};
  if(!q.length&&!al.length) intro='Based on your Care Profile and the time of day ('+slot()+'), these look best for you:';
  else intro='Got it'+(q.length?' — looking for '+q.join(', ')+' friendly meals':'')+(al.length?', avoiding '+al.join(', '):'')+'. Top picks:';
  const why=picks.map(p=>'• '+p.name+': '+p.why).join('\n');
  return {text:intro+'\n'+why+(mode==='health'?'\n\nThis is general information, not a diagnosis. Please follow your doctor\'s diet plan.':''),suggestions:picks};
}
function insight(u,orders){
  const tg=userTags(u), s=slot(), bits=[];
  if(tg.includes('diabetic')) bits.push('Pick low-carb meals today and keep portions steady.');
  else if(tg.includes('heart')) bits.push('Go easy on salt and fried food today.');
  else if(tg.includes('kidney')) bits.push('Stay within your doctor\'s fluid and protein limits.');
  else if(tg.includes('recovery')) bits.push('Soft, warm meals help your body heal faster.');
  bits.push(s==='morning'?'A light breakfast keeps energy steady.':s==='lunch'?'Lunch time: balance protein and fibre.':s==='snack'?'A light snack beats a heavy one now.':'Keep dinner light for better sleep.');
  return bits.join(' ');
}
function homeHtml(u,orders){
  const r=recommend(u,orders,'',4); if(!r.length) return '';
  return '<div style="margin:0 0 14px"><div class="between" style="margin-bottom:6px"><h3 style="margin:0">✨ Picked for you</h3><span class="small">AI</span></div>'
   +'<div class="small" style="background:var(--mint);color:#0E5C29;border-radius:12px;padding:8px 12px;margin-bottom:8px">'+insight(u,orders)+'</div>'
   +'<div class="row" style="gap:10px;overflow-x:auto;padding-bottom:6px">'+r.map(m=>'<div class="card" style="min-width:150px;max-width:150px;margin:0;cursor:pointer" onclick="go(\'meal\',{currentMealId:\''+m.id+'\'})"><div class="photo sm" style="margin-bottom:6px">'+dishOrImg(m.id)+'</div><b style="font-size:13px">'+esc(m.name)+'</b><div class="small" style="margin:2px 0">'+m.kcal+' kcal · ₹'+m.price+'</div><div class="small" style="color:var(--green-700)">'+esc(m.why)+'</div></div>').join('')+'</div></div>';
}
window.CBAI={recommend,reply,insight,homeHtml,tagsFromText};
})();
