/* Wires the ML models into the server. All endpoints need login; models retrain automatically from real orders. */
'use strict';
const express = require('express');
const { Recommender } = require('./recommender'), { IntentClassifier } = require('./intent'), D = require('./intent-data');
const TAGMAP = [[/diabet|sugar|shugar|madhumeh|शुगर|डायबिटीज/, 'diabetic'], [/heart|cardiac|bp|blood pressure|hypertens|cholesterol|दिल/, 'heart'], [/kidney|renal|dialysis|किडनी/, 'kidney'], [/liver|jaundice|fatty|hepat|लिवर/, 'liver'],
  [/surgery|recover|operat|post-op|fracture|bukhar|fever|ठीक/, 'recovery'], [/soft|chew|swallow|dental|नरम/, 'soft'], [/liquid|juice|soup only|tube/, 'liquid'], [/senior|elder|old age|bujurg|बुज़ुर्ग|बुजुर्ग/, 'senior'], [/kid|child|baby|bachch|बच्च/, 'kids'], [/protein|muscle|gym/, 'highprotein'], [/mood|stress|anxiety|sleep/, 'mood']];
const NONVEG = /\b(chicken|egg|eggs|fish|mutton|prawn|meat|keema|lamb)\b/i;
function tagsFromProfile(p) { const t = ((p.dietType || '') + ' ' + (p.condition || '') + ' ' + (p.notes || '')).toLowerCase(); return [...new Set(TAGMAP.filter(([rx]) => rx.test(t)).map(x => x[1]))]; }

module.exports = function createML({ db, ai, auth, rate, J }) {
  const router = express.Router(); let rec = null, builtFor = '', builtAt = 0;
  const intent = new IntentClassifier().fit(D.buildTrain());
  function model() { // rebuild when menu changed or (at most once a minute) when new orders exist
    const meals = ai.meals(), nOrders = db.prepare('SELECT COUNT(*) c FROM orders WHERE cancelled=0 AND rejected=0').get().c;
    const sig = meals.length + ':' + meals.map(m => m.id).join(',').length + ':' + nOrders;
    if (!rec || (sig !== builtFor && (Date.now() - builtAt > 60000 || !rec || rec.meals.length !== meals.length))) {
      const orders = db.prepare('SELECT customer,items FROM orders WHERE cancelled=0 AND rejected=0 ORDER BY id DESC LIMIT 5000').all().map(o => ({ customer: o.customer, items: J(o.items) || [] }));
      rec = new Recommender(meals.map(m => Object.assign({}, m, { ingredients: m.ingredients || m.ingr }))).fit(orders); builtFor = sig; builtAt = Date.now(); }
    return rec; }
  const stockOf = id => { const r = db.prepare('SELECT qty FROM stock WHERE meal=?').get(id); return r ? r.qty : 0; };
  function userCtx(phone) { const stored = (J((db.prepare('SELECT data FROM users WHERE phone=?').get(phone) || {}).data) || {}).user || {};
    const atags = [...new Set([...(Array.isArray(stored.allergyTags) ? stored.allergyTags : []), ...ai.tagsFromText(stored.allergies || '')])].filter(t => ai.ALLERGY_TAGS.includes(t));
    return { profile: stored, allergyTags: atags, allergyText: String(stored.allergies || ''), veg: stored.foodPref === 'veg' }; }
  const safeFilter = ctx => m => stockOf(m.id) > 0 && !m.allergens.some(a => ctx.allergyTags.includes(a)) && !ai.allergyHits(m.id, ctx.allergyTags, ctx.allergyText).length && !(ctx.veg && NONVEG.test((m.name || '') + ' ' + (m.ingredients || m.ingr || '')));
  const ids = s => String(s || '').split(',').map(x => x.trim()).filter(x => /^[\w-]{1,60}$/.test(x)).slice(0, 40);
  const lim = rate({ windowMs: 60000, max: 60, keyGenerator: req => 'ml:' + req.user.phone, message: { error: 'Too many requests, please slow down.' } });
  const shape = (r, m) => ({ id: r.id, score: r.score, reasons: r.reasons, name: m.name, price: m.price });

  router.get('/recommend', auth, lim, (req, res) => { try {
    const ctx = userCtx(req.user.phone), r = model(), k = Math.min(12, Math.max(1, parseInt(req.query.k, 10) || 8));
    const hist = db.prepare("SELECT items,created FROM orders WHERE customer=? AND cancelled=0 AND rejected=0 ORDER BY id DESC LIMIT 15").all(req.user.phone).flatMap(o => (J(o.items) || []).map(i => ({ id: i.id, at: o.created })));
    const out = r.recommend({ history: hist, tags: tagsFromProfile(ctx.profile), cart: ids(req.query.cart), exclude: ids(req.query.exclude), k, hour: new Date().getHours(), filter: safeFilter(ctx) });
    const byId = new Map(r.meals.map(m => [m.id, m])); res.json({ model: 'hybrid-v1', coldStart: !hist.length, items: out.map(o => shape(o, byId.get(o.id))) });
  } catch (e) { console.error('ML recommend', e.message); res.status(500).json({ error: 'Recommendations unavailable' }); } });

  router.get('/similar/:id', auth, lim, (req, res) => { try {
    const ctx = userCtx(req.user.phone), r = model(); if (!r.idx.has(req.params.id)) return res.status(404).json({ error: 'Unknown meal' });
    const k = Math.min(8, Math.max(1, parseInt(req.query.k, 10) || 4)), byId = new Map(r.meals.map(m => [m.id, m]));
    res.json({ items: r.similar(req.params.id, k, safeFilter(ctx)).map(s => ({ id: s.id, score: +s.score.toFixed(3), name: byId.get(s.id).name, price: byId.get(s.id).price })) });
  } catch (e) { console.error('ML similar', e.message); res.status(500).json({ error: 'Unavailable' }); } });

  router.post('/intent', auth, lim, (req, res) => { const t = req.body && req.body.text; if (typeof t !== 'string' || !t.trim() || t.length > 300) return res.status(400).json({ error: 'text must be 1-300 characters' }); res.json(intent.predict(t)); });

  router.get('/status', auth, (req, res) => { if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Not allowed' }); const r = model();
    res.json({ recommender: r.stats(), intent: { classes: intent.labels, trainingSamples: intent.total } }); });
  return { router, tagsFromProfile, intent, model };
};
