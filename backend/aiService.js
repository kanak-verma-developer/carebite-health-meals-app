// Provider abstraction. The frontend never talks to a provider; only server.js -> this file.
// The API key is read ONLY from the server environment and is never logged, returned or put in errors.
const TIMEOUT_MS=20000;
class AIUnavailable extends Error{ constructor(){ super('AI_UNAVAILABLE'); this.safe=true; } }
const providers={
  async anthropic({system,messages,maxTokens}){
    const r=await fetch((process.env.AI_BASE_URL||'https://api.anthropic.com')+'/v1/messages',{method:'POST',signal:AbortSignal.timeout(TIMEOUT_MS),
      headers:{'content-type':'application/json','x-api-key':process.env.AI_API_KEY,'anthropic-version':'2023-06-01'},
      body:JSON.stringify({model:process.env.AI_MODEL||'claude-haiku-4-5-20251001',max_tokens:maxTokens,system,messages})});
    if(!r.ok) throw new Error('status '+r.status);
    const j=await r.json(); return (j.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('\n').trim();
  },
  async gemini({system,messages,maxTokens}){ // Google Gemini. AI_MODEL may be a comma-separated list: if one model is busy/retired (404/429/5xx) the next one is tried.
    const models=String(process.env.AI_MODEL||'gemini-flash-latest,gemini-flash-lite-latest').split(',').map(x=>x.trim()).filter(Boolean);
    let lastErr;
    for(const m of models){
      try{
        const r=await fetch((process.env.AI_BASE_URL||'https://generativelanguage.googleapis.com')+'/v1beta/models/'+encodeURIComponent(m)+':generateContent',{method:'POST',signal:AbortSignal.timeout(TIMEOUT_MS),
          headers:{'content-type':'application/json','x-goog-api-key':process.env.AI_API_KEY}, // key in a header, never in the URL (keeps it out of logs)
          body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:messages.map(x=>({role:x.role==='assistant'?'model':'user',parts:[{text:String(x.content)}]})),generationConfig:{maxOutputTokens:maxTokens}})});
        if(!r.ok){ let why=''; try{ const j=await r.json(); why=String((j.error&&(j.error.status+': '+j.error.message))||'').replace(process.env.AI_API_KEY||'@@','[KEY]').slice(0,160); }catch(e){} lastErr=new Error('status '+r.status+' ('+m+') '+why); if([404,429,500,502,503,504].includes(r.status)) continue; throw lastErr; }
        const j=await r.json(); const t=(((j.candidates||[])[0]||{}).content||{parts:[]}).parts.map(x=>x.text||'').join('').trim();
        if(t) return t; lastErr=new Error('empty reply ('+m+')');
      }catch(e){ lastErr=e; }
    }
    throw lastErr||new Error('no gemini model available');
  },
  async openai({system,messages,maxTokens}){ // any OpenAI-compatible endpoint
    const r=await fetch((process.env.AI_BASE_URL||'https://api.openai.com')+'/v1/chat/completions',{method:'POST',signal:AbortSignal.timeout(TIMEOUT_MS),
      headers:{'content-type':'application/json',authorization:'Bearer '+process.env.AI_API_KEY},
      body:JSON.stringify({model:process.env.AI_MODEL||'gpt-4o-mini',max_tokens:maxTokens,messages:[{role:'system',content:system},...messages]})});
    if(!r.ok) throw new Error('status '+r.status);
    const j=await r.json(); return ((j.choices&&j.choices[0]&&j.choices[0].message.content)||'').trim();
  }
};
async function chat({system,messages,maxTokens=700}){
  const name=(process.env.AI_PROVIDER||'anthropic').toLowerCase();
  if(!process.env.AI_API_KEY||!providers[name]) throw new AIUnavailable();
  try{ const t=await providers[name]({system,messages,maxTokens}); if(!t) throw new Error('empty'); return t; }
  catch(e){ console.error('[ai] provider call failed ('+name+'):',String(e.message).replace(/[^\w\s:.-]/g,'').slice(0,60)); throw new AIUnavailable(); } // never log/forward provider detail or key
}
module.exports={chat,AIUnavailable};
