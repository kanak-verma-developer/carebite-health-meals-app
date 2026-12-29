(()=>{
  const codes={}; let last=0;
  async function load(){
    if(Date.now()-last<5000||typeof CB==='undefined'||!CB.token) return;
    last=Date.now();
    const r=await fetch('/api/orders',{headers:{Authorization:'Bearer '+CB.token}});
    if(!r.ok) return;
    const d=await r.json();
    d.orders.forEach(o=>{
      const name=String(d.customers[o.customer]||'USER').split(' ')[0].toUpperCase();
      codes[o.id]='CB-'+name+'-'+String(o.id).padStart(4,'0');
    });
  }
  setInterval(()=>{
    const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT); let n, missing=false;
    while((n=w.nextNode())){
      if(/^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName)) continue;
      const t=n.nodeValue.replace(/Order #(\d+)/g,(m,id)=>{ if(codes[id]) return 'Order '+codes[id]; missing=true; return m; });
      if(t!==n.nodeValue) n.nodeValue=t;
    }
    if(missing) load().catch(()=>{});
  },1000);
})();
