// Main graphique SVG : chaque doigt est dessiné levé (capsule haute) ou plié (repère sur la paume).
const NS = 'http://www.w3.org/2000/svg';
const FINGERS = [
  { name: 'index', cx: 70, top: 30 },
  { name: 'middle', cx: 96, top: 16 },
  { name: 'ring', cx: 122, top: 28 },
  { name: 'pinky', cx: 147, top: 54 },
];

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (parent) parent.appendChild(n);
  return n;
}

export function createHandGraphic(container) {
  const svg = el('svg', { class: 'hand', viewBox: '0 0 200 220', role: 'img', 'aria-label': 'Aucune main détectée', 'data-state': 'none' });
  const title = el('title', {}, svg);
  title.textContent = 'Aucune main détectée';
  el('rect', { class: 'palm', x: 50, y: 104, width: 118, height: 100, rx: 30 }, svg);
  const parts = {};
  for (const f of FINGERS) {
    const up = el('rect', { class: 'finger-up', 'data-finger': f.name, 'data-state': 'up', x: f.cx - 11, y: f.top, width: 22, height: 122 - f.top, rx: 11 }, svg);
    const fold = el('rect', { class: 'finger-fold', 'data-finger': f.name, 'data-state': 'up', x: f.cx - 11, y: 106, width: 22, height: 24, rx: 9 }, svg);
    parts[f.name] = { up, fold };
  }
  const tUp = el('rect', { class: 'finger-up', 'data-finger': 'thumb', 'data-state': 'up', x: 30, y: 98, width: 24, height: 70, rx: 12, transform: 'rotate(-38 42 150)' }, svg);
  const tFold = el('rect', { class: 'finger-fold', 'data-finger': 'thumb', 'data-state': 'up', x: 52, y: 134, width: 30, height: 18, rx: 9 }, svg);
  parts.thumb = { up: tUp, fold: tFold };
  container.replaceChildren(svg);

  return {
    render(fingers, { label } = {}) {
      const none = !fingers;
      svg.setAttribute('data-state', none ? 'none' : 'hand');
      const text = label || (none ? 'Aucune main détectée' : 'Main');
      svg.setAttribute('aria-label', text);
      title.textContent = text;
      for (const [name, { up, fold }] of Object.entries(parts)) {
        const state = none || fingers[name] ? 'up' : 'down';
        up.setAttribute('data-state', state);
        fold.setAttribute('data-state', state);
      }
    },
  };
}
