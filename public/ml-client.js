/* CareBite ML client: shows server-side ML picks (Home "Smart picks", Meal "Customers also like").
   Safe by design: only in server mode for logged-in customers; any failure simply hides the section. */
(function(){
  if(typeof screens==='undefined'||typeof api!=='function') return;
  const C={recs:null,recAt:0,sim:{},busy:{}}, TTL=300000;
  const ok=()=>{ const g=CB&&CB.server&&CB.token&&state.user&&state.user.role==='Customer'; if(g&&C.u!==state.user.phone){ C.u=state.user.phone; C.recs=null; C.sim={}; } return !!g; };
  const T=(en,hi)=>typeof mhT==='function'?mhT(en,hi):en;
  function load(key,path,done,screen){
    if(C.busy[key]) return; C.busy[key]=1;
    api(path).then(j=>done(j&&j.items||[])).catch(()=>done([])).then(()=>{ C.busy[key]=0; if(state.screen===screen) try{ render(); }catch(e){} });
  }
  function ensureRecs(){ if(!C.recs||Date.now()-C.recAt>TTL){ if(C.recs===null||!C.busy.recs) load('recs','/ml/recommend?k=8',it=>{ C.recs=it; C.recAt=Date.now(); },'home'); } }
  const card=(m,why)=>`<div class="h2-meal" onclick="go('meal',{currentMealId:'${m.id}'})"><div class="im">${mealVisual(m,156)}</div><div class="bd"><b>${esc(m.name)}</b><div class="between" style="margin-top:6px"><span class="price">₹${m.price}</span><span class="small">★ ${m.rating||'New'}</span></div>${why?`<div class="small" style="margin-top:4px;opacity:.75">${esc(why)}</div>`:''}</div></div>`;
  const _home=screens.home;
  screens.home=()=>{ let h=_home(); if(!ok()) return h; ensureRecs();
    const list=(C.recs||[]).map(r=>({m:meal(r.id),why:(r.reasons||[])[0]})).filter(x=>x.m).slice(0,8); if(!list.length) return h;
    const blk=`<div class="h2-sec"><h3>${T('Smart picks for you','आपके लिए चुने गए')}</h3></div><div class="h2-scroll">${list.map(x=>card(x.m,x.why)).join('')}</div>`;
    const i=h.indexOf('<div class="h2-voice"'); return i<0?h:h.slice(0,i)+blk+h.slice(i); };
  const _meal=screens.meal;
  screens.meal=()=>{ let t=_meal(); if(!ok()||!state.currentMealId) return t; const id=state.currentMealId;
    if(!(id in C.sim)) load('sim'+id,'/ml/similar/'+encodeURIComponent(id)+'?k=4',it=>{ C.sim[id]=it; },'meal');
    const list=(C.sim[id]||[]).map(s=>meal(s.id)).filter(Boolean); if(!list.length) return t;
    const blk=`<div style="padding:0 0 18px"><h3 style="margin:14px 20px 8px">${T('Customers also like','ग्राहकों को ये भी पसंद है')}</h3><div class="h2-scroll">${list.map(m=>card(m)).join('')}</div></div>`;
    const i=t.lastIndexOf('</div>'); return t.slice(0,i)+blk+t.slice(i); };
  window.cbMlReset=()=>{ C.recs=null; C.sim={}; };
})();
