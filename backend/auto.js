module.exports=({app,db,auth,role,moveNext})=>{
  const isOn=()=>(db.prepare("SELECT v FROM settings WHERE k='auto'").get()||{}).v==='1';
  app.get('/api/admin/auto',auth,role('Admin'),(req,res)=>res.json({on:isOn()}));
  app.post('/api/admin/auto',auth,role('Admin'),(req,res)=>{
    db.prepare("INSERT OR REPLACE INTO settings(k,v) VALUES('auto',?)").run(req.body.on===true?'1':'0');
    res.json({on:isOn()});
  });
  const needsHuman=o=>{
    const kn=JSON.parse(o.kitchen_note||'null')||{}, a=kn.allergy||{};
    return !!(kn.orderNote||String(a.text||"").split(",").some(x=>!/^\s*(no|none|nil|na|nahi|no allergy|no allergies|koi nahi)?\s*\.?\s*$/i.test(x))||(a.tags||[]).length||JSON.parse(o.items).some(i=>i.opts||i.note));
  };
  const inStock=o=>JSON.parse(o.items).every(i=>{
    const s=db.prepare('SELECT qty FROM stock WHERE meal=?').get(i.id);
    return s&&s.qty>=i.qty;
  });
  setInterval(()=>{
    try{
      if(!isOn()) return;
      const now=Date.now();
      db.prepare('SELECT * FROM orders WHERE status=0 AND rejected=0 AND cancelled=0 AND created<? AND created>?')
        .all(now-60000,now-3600000)
        .forEach(o=>{ if(!needsHuman(o)&&inStock(o)){ moveNext(o); console.log('Auto accepted order',o.id); } });
    }catch(e){ console.error('AUTO failed:',e.message); }
  },15000).unref();
};
