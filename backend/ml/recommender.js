/* CareBite recommender (pure JavaScript, no external dependency).
 *
 * Hybrid model:
 *   1. CONTENT   - TF-IDF over name/ingredients/description + health tags + binned nutrition/price,
 *                  compared with cosine similarity.
 *   2. COLLAB    - item-item collaborative filtering from real order baskets
 *                  (cosine of co-purchase counts with shrinkage). Its weight grows automatically as orders accumulate.
 *   3. PROFILE   - match with the customer's diet/condition tags (cold start works from day one).
 *   4. DIVERSITY - Maximal Marginal Relevance so the list is not five near-identical dishes.
 *
 * Safety rules (allergy, stock, removed dishes) are NOT decided here: the caller passes a `filter`
 * function and anything it rejects can never be returned.
 */
'use strict';

const STOP = new Set(('a an and the of with in on for to or is are as at by from little some pinch tsp tbsp cup cups ' +
  'salt water light easy served soft well cooked fresh made good very mild plain').split(' '));
const tokenize = s => String(s || '').toLowerCase().replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ').split(/\s+/)
  .filter(w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)).map(w => w.replace(/(ies)$/, 'y').replace(/(es|s)$/, m => (w.length > 4 ? '' : m)));

const bin = (v, edges) => { let i = 0; while (i < edges.length && v > edges[i]) i++; return i; };
const norm = v => { let n = 0; for (const k in v) n += v[k] * v[k]; n = Math.sqrt(n) || 1; for (const k in v) v[k] /= n; return v; };
const dot = (a, b) => { let s = 0; const [x, y] = Object.keys(a).length < Object.keys(b).length ? [a, b] : [b, a]; for (const k in x) if (y[k]) s += x[k] * y[k]; return s; };

class Recommender {
  constructor(meals, opts) {
    this.opts = Object.assign({ wTags: 0.8, wText: 1.0, wNum: 0.5, mmr: 0.72, halfLife: 4, shrink: 2 }, opts || {});
    this.meals = meals.slice(); this.idx = new Map(this.meals.map((m, i) => [m.id, i]));
    this.pop = new Array(this.meals.length).fill(0); this.baskets = 0; this.cf = null; this.trainedAt = null;
    this._buildContent();
  }
  _buildContent() {
    const { wTags, wText, wNum } = this.opts, N = this.meals.length, df = {};
    const docs = this.meals.map(m => tokenize((m.name || '') + ' ' + (m.name || '') + ' ' + (m.ingredients || m.ingr || '') + ' ' + (m.desc || '')));
    docs.forEach(d => new Set(d).forEach(t => { df[t] = (df[t] || 0) + 1; }));
    this.vecs = this.meals.map((m, i) => {
      const v = {}, tf = {}; docs[i].forEach(t => { tf[t] = (tf[t] || 0) + 1; });
      const text = {}; for (const t in tf) text[t] = (1 + Math.log(tf[t])) * Math.log((N + 1) / (df[t] + 0.5)); norm(text);
      for (const t in text) v['w:' + t] = wText * text[t];
      (m.tags || []).forEach(t => { v['g:' + t] = wTags / Math.sqrt((m.tags || []).length || 1); });
      v['k:' + bin(m.kcal || 0, [120, 220, 300, 400])] = wNum; v['p:' + bin(m.protein || 0, [5, 9, 14, 20])] = wNum * 0.8;
      v['$:' + bin(m.price || 0, [70, 100, 125, 160])] = wNum * 0.6; v['f:' + bin(m.fat || 0, [3, 6, 10])] = wNum * 0.4;
      return norm(v);
    });
    this.sim = this.vecs.map((a, i) => this.vecs.map((b, j) => (i === j ? 1 : dot(a, b))));
  }
  /** Learn from order history. orders: [{customer, items:[{id,qty}], at?}] (delivered or active, not cancelled) */
  fit(orders) {
    const n = this.meals.length, cnt = new Array(n).fill(0), co = Array.from({ length: n }, () => new Float64Array(n));
    this.pop.fill(0); let baskets = 0;
    for (const o of orders || []) {
      const ids = [...new Set((o.items || []).map(i => this.idx.get(i.id)).filter(i => i !== undefined))]; if (!ids.length) continue; baskets++;
      ids.forEach(i => { cnt[i]++; this.pop[i]++; }); for (const a of ids) for (const b of ids) if (a !== b) co[a][b]++;
    }
    // per-customer co-occurrence (a customer re-ordering similar dishes over time is also a signal)
    const per = {}; for (const o of orders || []) { const s = per[o.customer] = per[o.customer] || new Set(); (o.items || []).forEach(i => { if (this.idx.has(i.id)) s.add(this.idx.get(i.id)); }); }
    const ucnt = new Array(n).fill(0), uco = Array.from({ length: n }, () => new Float64Array(n));
    for (const u in per) { const ids = [...per[u]]; ids.forEach(i => ucnt[i]++); for (const a of ids) for (const b of ids) if (a !== b) uco[a][b]++; }
    const k = this.opts.shrink; this.cf = cnt.map((ci, i) => cnt.map((cj, j) => {
      if (i === j || !ci || !cj) return 0; const c = co[i][j] + uco[i][j]; if (!c) return 0;
      return (c / Math.sqrt((ci + ucnt[i] + 1) * (cj + ucnt[j] + 1))) * (c / (c + k));
    }));
    this.baskets = baskets; this.trainedAt = Date.now(); return this;
  }
  /** weight of the collaborative part: 0 with no data, grows towards 0.6 as baskets accumulate */
  get cfWeight() { return this.cf && this.baskets ? Math.min(0.6, this.baskets / (this.baskets + 120)) : 0; }
  similar(id, k = 4, filter) {
    const i = this.idx.get(id); if (i === undefined) return [];
    const wc = this.cfWeight, out = [];
    this.meals.forEach((m, j) => { if (j === i || (filter && !filter(m))) return; const c = this.sim[i][j], f = this.cf ? this.cf[i][j] : 0;
      out.push({ id: m.id, score: (1 - wc) * c + wc * Math.min(1, f * 2), content: +c.toFixed(3), collab: +f.toFixed(3) }); });
    out.sort((a, b) => b.score - a.score); return out.slice(0, k);
  }
  /**
   * @param {object} q
   *   history : [{id, at?}]  most recent first or any order (uses `at` if present)
   *   tags    : diet/condition tags from the customer's profile (e.g. ['diabetic','soft'])
   *   cart    : [ids] currently in the cart (boosts what goes with them, never recommends them)
   *   exclude : [ids] never return
   *   k       : how many
   *   filter  : m => boolean (allergy / stock / veg rules; mandatory safety lives here)
   *   hour    : 0-23 for meal-time boost
   */
  recommend(q) {
    q = q || {}; const k = q.k || 8, filter = q.filter, tags = new Set(q.tags || []), exclude = new Set([...(q.exclude || []), ...(q.cart || [])]);
    const hist = (q.history || []).filter(h => this.idx.has(h.id)).slice().sort((a, b) => (b.at || 0) - (a.at || 0));
    const seeds = []; const hl = this.opts.halfLife; hist.slice(0, 12).forEach((h, r) => seeds.push({ i: this.idx.get(h.id), w: Math.pow(0.5, r / hl) }));
    (q.cart || []).forEach(id => { if (this.idx.has(id)) seeds.push({ i: this.idx.get(id), w: 1.2, cart: true }); });
    const wc = this.cfWeight, maxPop = Math.max(1, ...this.pop), slot = q.hour == null ? null : (q.hour < 11 ? 'breakfast' : q.hour < 16 ? 'lunch' : q.hour < 19 ? 'snack' : 'dinner');
    const wsum = seeds.reduce((s, x) => s + x.w, 0) || 1, cand = [];
    this.meals.forEach((m, j) => {
      if (exclude.has(m.id) || (filter && !filter(m))) return;
      let content = 0, collab = 0, bestSeed = null, bestV = -1, bestCf = null, bestCfV = 0;
      for (const s of seeds) { const c = this.sim[s.i][j] * s.w; content += c; if (this.sim[s.i][j] > bestV && !s.cart) { bestV = this.sim[s.i][j]; bestSeed = s.i; }
        if (this.cf) { const f = this.cf[s.i][j] * s.w; collab += f; if (this.cf[s.i][j] > bestCfV) { bestCfV = this.cf[s.i][j]; bestCf = s.i; } } }
      content /= wsum; collab = Math.min(1, (collab / wsum) * 2);
      const mt = new Set(m.tags || []); let tagFit = 0; if (tags.size) { let h = 0; tags.forEach(t => { if (mt.has(t)) h++; }); tagFit = h / tags.size; }
      const pop = this.pop[j] / maxPop, hasHist = seeds.length > 0;
      const slotBoost = slot && m.slots ? (m.slots.includes(slot) ? 0.05 : 0) : 0;
      // cold start (no history): profile + popularity; with history: personalised content + collaborative
      const score = hasHist ? (1 - wc) * (0.55 * content + 0.45 * tagFit) + wc * (0.7 * collab + 0.3 * content) + 0.08 * pop + slotBoost
        : 0.8 * tagFit + 0.2 * pop + slotBoost + 0.001 * (m.rating || 0);
      const reasons = []; if (tags.size && tagFit >= 0.99) reasons.push('Fits your ' + [...tags].join(' / ') + ' diet');
      if (hasHist && bestCf !== null && bestCfV > 0.15) reasons.push('People who order ' + this.meals[bestCf].name + ' also order this');
      else if (hasHist && bestSeed !== null && bestV > 0.45) reasons.push('Similar to ' + this.meals[bestSeed].name);
      if (pop > 0.6) reasons.push('Popular with customers'); if (!reasons.length && tagFit > 0) reasons.push('Matches part of your diet profile');
      cand.push({ id: m.id, j, score, reasons, parts: { content: +content.toFixed(3), collab: +collab.toFixed(3), tagFit: +tagFit.toFixed(3), pop: +pop.toFixed(3) } });
    });
    cand.sort((a, b) => b.score - a.score);
    // MMR diversity re-ranking
    const lam = this.opts.mmr, pool = cand.slice(0, Math.max(k * 4, 24)), out = [];
    while (out.length < k && pool.length) { let bi = 0, bv = -Infinity;
      pool.forEach((c, pi) => { const red = out.length ? Math.max(...out.map(o => this.sim[c.j][o.j])) : 0; const v = lam * c.score - (1 - lam) * red; if (v > bv) { bv = v; bi = pi; } });
      out.push(pool.splice(bi, 1)[0]); }
    return out.map(c => ({ id: c.id, score: +c.score.toFixed(4), reasons: c.reasons.slice(0, 2), parts: c.parts }));
  }
  stats() { return { meals: this.meals.length, baskets: this.baskets, collabWeight: +this.cfWeight.toFixed(3), trainedAt: this.trainedAt }; }
}
module.exports = { Recommender, tokenize };
