// Courbe d'historique : nombre de doigts confirmés au fil des deux dernières minutes (courbe en escalier).
// Module pur : calcule les points et le tracé ; l'interface ne fait que les afficher.
export const VIEW = Object.freeze({ width: 300, height: 80, top: 8, bottom: 72, maxCount: 5 });

export function createTimeline({ windowMs = 120000, max = 200 } = {}) {
  const events = [];
  return {
    windowMs,
    record(count, t) {
      if (!Number.isInteger(count) || count < 0 || count > VIEW.maxCount || !Number.isFinite(t)) return false;
      if (events.length && events.at(-1).count === count) return false;
      events.push({ count, t });
      while (events.length > max) events.shift();
      return true;
    },
    clear() { events.length = 0; },
    // Points [{count, t}] de la fenêtre [now - windowMs, now], le dernier état se prolongeant jusqu'à maintenant.
    points(now) {
      const start = now - windowMs; const out = []; let before = null;
      for (const e of events) { if (e.t < start) before = e; else if (e.t <= now) out.push(e); }
      if (before) out.unshift({ count: before.count, t: start });
      if (out.length) out.push({ count: out.at(-1).count, t: now });
      return out;
    },
  };
}

// Tracé SVG en escalier (attribut d) pour une liste de points ; chaîne vide s'il n'y a rien à tracer.
export function stepPath(points, now, windowMs = 120000) {
  if (!points.length) return '';
  const x = (t) => (((t - (now - windowMs)) / windowMs) * VIEW.width).toFixed(1);
  const y = (c) => (VIEW.bottom - (c / VIEW.maxCount) * (VIEW.bottom - VIEW.top)).toFixed(1);
  let d = `M${x(points[0].t)} ${y(points[0].count)}`;
  for (let i = 1; i < points.length; i++) d += ` H${x(points[i].t)} V${y(points[i].count)}`;
  return d;
}
