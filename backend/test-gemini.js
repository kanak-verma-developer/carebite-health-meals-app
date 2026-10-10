// Run:  node test-gemini.js   (from the backend folder). Prints Google's real error. Never prints your key.
const fs=require('fs');
const env={}; try{ fs.readFileSync('.env','utf8').split(/\r?\n/).forEach(l=>{const m=l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if(m) env[m[1]]=m[2].replace(/^["']|["']$/g,'');}); }catch(e){ console.log('Cannot read .env here. Run this inside the backend folder.'); process.exit(1); }
const key=env.AI_API_KEY||''; console.log('Key found:',key?('yes, '+key.length+' characters, starts with "'+key.slice(0,3)+'"'):'NO (AI_API_KEY is empty)');
if(/\s/.test(key)) console.log('WARNING: your key contains a space or line break. Remove it in .env.');
const models=(env.AI_MODEL||'gemini-flash-latest').split(',').map(s=>s.trim()).filter(Boolean).concat(['gemini-3.6-flash']);
const body=JSON.stringify({contents:[{parts:[{text:'Say hi in one word'}]}]});
const methods={ 'x-goog-api-key header':(u)=>[u,{'x-goog-api-key':key}], '?key= in URL':(u)=>[u+'?key='+encodeURIComponent(key),{}], 'Authorization: Bearer':(u)=>[u,{authorization:'Bearer '+key}] };
(async()=>{ let ok=false;
 for(const m of [...new Set(models)]) for(const [name,f] of Object.entries(methods)){
  const [url,h]=f('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(m)+':generateContent');
  try{ const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json',...h},body}); const t=await r.text(); let msg=t.slice(0,160); try{const j=JSON.parse(t); msg=j.error?(j.error.status+': '+j.error.message):((j.candidates[0].content.parts[0].text)||'').slice(0,60);}catch(e){}
   msg=msg.split(key).join('[KEY]'); console.log((r.ok?'WORKS  ':'fail   ')+m+' | '+name+' | '+r.status+' | '+msg); if(r.ok) ok=true; }catch(e){ console.log('fail   '+m+' | '+name+' | network: '+e.message); }
 }
 console.log(ok?'\nAt least one combination WORKS. Send me the WORKS line.':'\nNothing worked. Send me these lines (the key is hidden).'); })();
