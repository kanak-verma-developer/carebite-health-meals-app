/* CareBite intent classifier: multinomial Naive Bayes on word + character n-gram features.
 * Trained in milliseconds at server start from ml/intent-data.js (English, Hindi, Hinglish).
 * Character n-grams make it tolerant to spelling variants ("kichdi", "khichadi", "ordar"). */
'use strict';
const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9\u0900-\u097f\s₹]/g, ' ').replace(/\s+/g, ' ').trim();
function features(text) {
  const t = norm(text), words = t.split(' ').filter(Boolean), f = {};
  const add = (k, w = 1) => { f[k] = (f[k] || 0) + w; };
  words.forEach(w => add('w:' + w, 1.0));
  for (let i = 0; i < words.length - 1; i++) add('b:' + words[i] + '_' + words[i + 1], 1.2);
  words.forEach(w => { const p = '^' + w + '$'; for (let n = 3; n <= 4; n++) for (let i = 0; i + n <= p.length; i++) add('c:' + p.slice(i, i + n), 0.35); });
  if (/\d/.test(t)) add('has_number', 1); if (/\b(under|below|se kam|tak|rs|rupee|rupay|₹)\b/.test(t)) add('has_price', 1);
  return f;
}
class IntentClassifier {
  constructor(alpha = 0.6) { this.alpha = alpha; this.labels = []; }
  fit(samples) { // samples: [[text,label],...]
    const lc = {}, fc = {}, vocab = new Set(), ft = {}; this.labels = [];
    for (const [text, label] of samples) { lc[label] = (lc[label] || 0) + 1; fc[label] = fc[label] || {}; ft[label] = ft[label] || 0;
      const f = features(text); for (const k in f) { fc[label][k] = (fc[label][k] || 0) + f[k]; ft[label] += f[k]; vocab.add(k); } }
    this.labels = Object.keys(lc); this.V = vocab.size; this.fc = fc; this.ft = ft; this.total = samples.length;
    this.prior = {}; this.labels.forEach(l => { this.prior[l] = Math.log(lc[l] / this.total); }); return this;
  }
  scores(text) {
    const f = features(text), raw = {};
    for (const l of this.labels) { let s = this.prior[l]; const den = this.ft[l] + this.alpha * this.V;
      for (const k in f) s += f[k] * Math.log(((this.fc[l][k] || 0) + this.alpha) / den); raw[l] = s; }
    const m = Math.max(...Object.values(raw)); let z = 0; const p = {}; // softmax over length-normalised log scores
    const len = Math.max(1, Object.values(f).reduce((a, b) => a + b, 0)), T = Math.max(1, Math.sqrt(len) / 1.6);
    for (const l of this.labels) { p[l] = Math.exp((raw[l] - m) / T); z += p[l]; } for (const l of this.labels) p[l] /= z; return p;
  }
  predict(text, minConf = 0.45) {
    if (!norm(text)) return { intent: 'unknown', confidence: 0, top: [] };
    const p = this.scores(text), top = Object.entries(p).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([intent, c]) => ({ intent, confidence: +c.toFixed(3) }));
    return { intent: top[0].confidence >= minConf ? top[0].intent : 'unknown', confidence: top[0].confidence, top };
  }
}
module.exports = { IntentClassifier, features, norm };
