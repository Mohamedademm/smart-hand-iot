// Main synthétique anatomiquement plausible : 21 points en mètres (repère local : x à droite, y vers les doigts, z vers la caméra).
// Sert à tester la reconnaissance sans caméra. Les proportions sont usuelles, PAS mesurées sur de vraies mains.
const FINGER_DEFS = {
  index: { mcp: [-0.03, 0.092], len: [0.043, 0.025, 0.02] },
  middle: { mcp: [-0.01, 0.095], len: [0.048, 0.03, 0.022] },
  ring: { mcp: [0.012, 0.09], len: [0.044, 0.028, 0.02] },
  pinky: { mcp: [0.032, 0.083], len: [0.034, 0.02, 0.018] },
};
const THUMB = {
  open: [[-0.04, 0.045, 0], [-0.058, 0.065, 0], [-0.075, 0.08, 0]],
  closed: [[-0.03, 0.05, -0.01], [-0.012, 0.062, -0.01], [0.005, 0.07, -0.01]],
};
const rad = (d) => (d * Math.PI) / 180;

function rotate([x, y, z], { x: rx = 0, y: ry = 0, z: rz = 0 }) {
  let [a, b, c] = [x, y, z];
  let t = rad(rz); [a, b] = [a * Math.cos(t) - b * Math.sin(t), a * Math.sin(t) + b * Math.cos(t)];
  t = rad(rx); [b, c] = [b * Math.cos(t) - c * Math.sin(t), b * Math.sin(t) + c * Math.cos(t)];
  t = rad(ry); [a, c] = [a * Math.cos(t) + c * Math.sin(t), -a * Math.sin(t) + c * Math.cos(t)];
  return [a, b, c];
}

export function syntheticHand({ open = {}, rot = {}, mirror = false, scale = 1, offset = [0, 0, 0] } = {}) {
  const o = { thumb: false, index: false, middle: false, ring: false, pinky: false, ...open };
  const pts = [[0, 0, 0], [-0.025, 0.02, 0], ...(o.thumb ? THUMB.open : THUMB.closed)];
  for (const name of ['index', 'middle', 'ring', 'pinky']) {
    const { mcp, len } = FINGER_DEFS[name];
    const f = o[name] ? 0 : 1;
    const th = [f * 80, f * 180, f * 230].map(rad);
    let [y, z] = [mcp[1], 0];
    pts.push([mcp[0], y, z]);
    for (let k = 0; k < 3; k++) { y += len[k] * Math.cos(th[k]); z += -len[k] * Math.sin(th[k]); pts.push([mcp[0], y, z]); }
  }
  return pts.map((p) => {
    const m = mirror ? [-p[0], p[1], p[2]] : p;
    const r = rotate(m, rot);
    return { x: r[0] * scale + offset[0], y: r[1] * scale + offset[1], z: r[2] * scale + offset[2] };
  });
}

export const NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'];
export const fromMask = (mask) => Object.fromEntries(NAMES.map((n, i) => [n, !!(mask & (1 << i))]));
