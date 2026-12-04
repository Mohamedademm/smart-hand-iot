// Calibrage guidé : l'utilisateur montre une main ouverte puis un poing ; les seuils de reconnaissance
// sont placés à mi-chemin entre les deux poses mesurées. Module pur (aucun accès DOM), testé dans tests/calibration.test.mjs.
export const STORAGE_KEY = 'smart-hand.calibration.v1';
export const BOUNDS = Object.freeze({
  openRatio: [0.8, 1.6], openAngleDeg: [90, 170], thumbRatio: [0.8, 1.6], thumbAngleDeg: [100, 170],
});
const MIN_GAP = Object.freeze({ ratio: 0.15, angle: 20 });
const LONG_FINGERS = ['index', 'middle', 'ring', 'pinky'];

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
const round2 = (v) => Math.round(v * 100) / 100;

function pool(samples, names, key) {
  const out = [];
  for (const s of samples) for (const n of names) { const v = s?.[n]?.[key]; if (Number.isFinite(v)) out.push(v); }
  return out;
}

// openSamples / fistSamples : listes de `metrics` (sortie de analyzeHand). Retourne { ok, thresholds | reason }.
export function computeThresholds(openSamples, fistSamples, { minFrames = 10 } = {}) {
  if (openSamples.length < minFrames || fistSamples.length < minFrames) return { ok: false, reason: 'Pas assez de mesures : gardez la main bien visible.' };
  const groups = [['fingers', LONG_FINGERS, 'openRatio', 'openAngleDeg'], ['thumb', ['thumb'], 'thumbRatio', 'thumbAngleDeg']];
  const thresholds = {};
  for (const [label, names, rKey, aKey] of groups) {
    for (const [metric, key, gap] of [['ratio', rKey, MIN_GAP.ratio], ['angle', aKey, MIN_GAP.angle]]) {
      const open = median(pool(openSamples, names, metric)); const fist = median(pool(fistSamples, names, metric));
      if (!Number.isFinite(open) || !Number.isFinite(fist)) return { ok: false, reason: 'Mesures illisibles.' };
      if (open - fist < gap) return { ok: false, reason: `Les poses sont trop proches (${label === 'thumb' ? 'pouce' : 'doigts'}) : ouvrez la main en grand, puis fermez bien le poing.` };
      thresholds[key] = round2(clamp((open + fist) / 2, BOUNDS[key]));
    }
  }
  return { ok: true, thresholds };
}

export function validateThresholds(t) {
  if (!t || typeof t !== 'object') return null;
  const out = {};
  for (const [key, [lo, hi]] of Object.entries(BOUNDS)) {
    if (!Number.isFinite(t[key]) || t[key] < lo || t[key] > hi) return null;
    out[key] = t[key];
  }
  return out;
}

export function loadCalibration(storage) {
  try { return validateThresholds(JSON.parse(storage.getItem(STORAGE_KEY))); } catch { return null; }
}
export function saveCalibration(storage, thresholds) {
  const ok = validateThresholds(thresholds); if (!ok) return false;
  try { storage.setItem(STORAGE_KEY, JSON.stringify(ok)); return true; } catch { return false; }
}
export function clearCalibration(storage) { try { storage.removeItem(STORAGE_KEY); } catch { /* stockage indisponible */ } }

// Machine à états : 'idle' -> 'open' -> 'fist' -> 'idle'. add(metrics) à chaque image où une main est analysée.
export function createCalibrator({ settleFrames = 15, collectFrames = 25 } = {}) {
  let phase = 'idle'; let seen = 0; let open = []; let fist = [];
  const view = (extra = {}) => ({ phase, progress: phase === 'idle' ? 0 : Math.min(1, Math.max(0, seen - settleFrames) / collectFrames), settling: seen < settleFrames, ...extra });
  return {
    get active() { return phase !== 'idle'; },
    get phase() { return phase; },
    start() { phase = 'open'; seen = 0; open = []; fist = []; return view(); },
    cancel() { phase = 'idle'; seen = 0; return view({ cancelled: true }); },
    add(metrics) {
      if (phase === 'idle' || !metrics) return view();
      seen += 1;
      if (seen > settleFrames) (phase === 'open' ? open : fist).push(metrics);
      if (seen >= settleFrames + collectFrames) {
        if (phase === 'open') { phase = 'fist'; seen = 0; return view({ changed: true }); }
        phase = 'idle'; seen = 0;
        return view({ done: true, result: computeThresholds(open, fist) });
      }
      return view();
    },
  };
}
