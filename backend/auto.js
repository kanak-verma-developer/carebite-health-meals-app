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
    // AUTO RIDER
      db.prepare('SELECT * FROM orders WHERE status=3 AND partner IS NULL AND rejected=0 AND cancelled=0').all().forEach(o=>{
        if(now-JSON.parse(o.times)[3]<60000) return;
        const r=db.prepare("SELECT phone FROM users u WHERE role='Delivery Partner' AND status='active' AND NOT EXISTS(SELECT 1 FROM orders WHERE partner=u.phone AND status=4 AND rejected=0 AND cancelled=0) LIMIT 1").get();
        if(r&&db.prepare('UPDATE orders SET partner=? WHERE id=? AND partner IS NULL AND status=3').run(r.phone,o.id).changes){ moveNext(o); console.log('Auto assigned order',o.id); }
      });
    }catch(e){ console.error('AUTO failed:',e.message); }
  },15000).unref();
};
