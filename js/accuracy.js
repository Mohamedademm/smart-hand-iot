// Test de précision guidé (lot L3) : la page demande chaque geste à tour de rôle, mesure ce que la reconnaissance compte,
// puis produit un tableau à coller dans la documentation. Module pur (aucun accès DOM, temps fourni par l'appelant).
export const GESTURE_COUNTS = Object.freeze([0, 1, 2, 3, 4, 5]);

export function buildSequence(rounds = 3) {
  const seq = [];
  for (let r = 0; r < rounds; r++) {
    const order = r % 2 === 0 ? GESTURE_COUNTS : [...GESTURE_COUNTS].reverse();   // ordre alterné : évite de répéter le même geste
    seq.push(...order);
  }
  return seq;
}

const mode = (values) => {
  const n = new Map(); for (const v of values) n.set(v, (n.get(v) ?? 0) + 1);
  let best = null; let bestN = 0; for (const [v, c] of n) if (c > bestN) { best = v; bestN = c; }
  return best;
};

export function summarize(trials) {
  const per = GESTURE_COUNTS.map((target) => ({ target, total: 0, correct: 0, confusions: {} }));
  for (const t of trials) {
    const row = per[t.target]; row.total += 1;
    if (t.got === t.target) row.correct += 1;
    else { const k = t.got === null ? 'aucune main' : String(t.got); row.confusions[k] = (row.confusions[k] ?? 0) + 1; }
  }
  const correct = per.reduce((s, r) => s + r.correct, 0); const total = per.reduce((s, r) => s + r.total, 0);
  return { per, correct, total, overall: total ? correct / total : 0 };
}

export function formatReport(summary, { fps = null, calibrated = false } = {}) {
  const lines = [`Test de précision : ${summary.correct}/${summary.total} corrects (${Math.round(summary.overall * 100)} %), calibrage ${calibrated ? 'personnalisé' : 'par défaut'}${fps ? `, ${Math.round(fps)} images/s` : ''}`];
  for (const r of summary.per) {
    const conf = Object.entries(r.confusions).map(([k, c]) => `${k} ×${c}`).join(', ');
    lines.push(`geste ${r.target} : ${r.correct}/${r.total}${conf ? ` (compté : ${conf})` : ''}`);
  }
  return lines.join('\n');
}

// Machine à états temporelle. add(count | null, now) à chaque image analysée ; count = nombre de doigts brut de l'image.
export function createAccuracyTest({ sequence = buildSequence(), settleMs = 2500, collectMs = 1500 } = {}) {
  let running = false; let index = 0; let trialStart = 0; let samples = []; let trials = [];
  const view = (now, extra = {}) => {
    const el = now - trialStart;
    return { running, index, total: sequence.length, target: sequence[index] ?? null, settling: el < settleMs, progress: running ? Math.min(1, Math.max(0, el - settleMs) / collectMs) : 0, ...extra };
  };
  return {
    get active() { return running; },
    start(now) { running = true; index = 0; trialStart = now; samples = []; trials = []; return view(now); },
    cancel() { running = false; return view(0, { cancelled: true }); },
    add(count, now) {
      if (!running) return view(now);
      if (now - trialStart >= settleMs && Number.isInteger(count)) samples.push(count);
      if (now - trialStart >= settleMs + collectMs) {
        const got = mode(samples);
        const share = samples.length ? samples.filter((c) => c === got).length / samples.length : 0;
        trials.push({ target: sequence[index], got, share });
        index += 1; samples = []; trialStart = now;
        if (index >= sequence.length) { running = false; return view(now, { done: true, trials, summary: summarize(trials) }); }
        return view(now, { changed: true });
      }
      return view(now);
    },
  };
}
