// Comptage des doigts à partir des 21 points MediaPipe, en coordonnées isotropes.
// Uniquement des distances et des angles : le résultat ne dépend ni de l'orientation ni du côté de la main.
import { CONFIG, GESTURES } from './config.js';

export const LM = Object.freeze({
  WRIST: 0, THUMB_CMC: 1, THUMB_MCP: 2, THUMB_IP: 3, THUMB_TIP: 4,
  INDEX_MCP: 5, INDEX_PIP: 6, INDEX_DIP: 7, INDEX_TIP: 8,
  MIDDLE_MCP: 9, MIDDLE_PIP: 10, MIDDLE_DIP: 11, MIDDLE_TIP: 12,
  RING_MCP: 13, RING_PIP: 14, RING_DIP: 15, RING_TIP: 16,
  PINKY_MCP: 17, PINKY_PIP: 18, PINKY_DIP: 19, PINKY_TIP: 20,
});

const FINGERS = [
  ['index', LM.INDEX_MCP, LM.INDEX_PIP, LM.INDEX_TIP],
  ['middle', LM.MIDDLE_MCP, LM.MIDDLE_PIP, LM.MIDDLE_TIP],
  ['ring', LM.RING_MCP, LM.RING_PIP, LM.RING_TIP],
  ['pinky', LM.PINKY_MCP, LM.PINKY_PIP, LM.PINKY_TIP],
];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// Angle en degrés au sommet b entre les segments b→a et b→c.
function angleDeg(a, b, c) {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z];
  const w = [c.x - b.x, c.y - b.y, c.z - b.z];
  const nu = Math.hypot(...u); const nw = Math.hypot(...w);
  if (nu === 0 || nw === 0) return 0;
  const cos = (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (nu * nw);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

export function toIsotropic(imageLandmarks, width, height) {
  return imageLandmarks.map((p) => ({ x: p.x * width, y: p.y * height, z: (p.z ?? 0) * width }));
}

function checkLandmarks(lm) {
  if (!Array.isArray(lm) || lm.length < 21) throw new TypeError('21 points de repère sont attendus');
  for (let i = 0; i < 21; i++) {
    const p = lm[i];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) throw new TypeError(`point ${i} invalide`);
  }
}

export function gestureFromCount(count) {
  return Number.isInteger(count) && GESTURES[count] ? GESTURES[count] : null;
}

// Poses affichées seulement dans la page (aucun changement du contrat MQTT ni de l'ESP32) : le nombre de doigts
// envoyé reste celui du geste (pouce levé = 1, victoire = 2).
export const POSES = Object.freeze({ THUMBS_UP: 'Pouce levé', VICTORY: 'Victoire' });
export function poseOf(f, count) {
  if (count === 1 && f.thumb) return 'THUMBS_UP';
  if (count === 2 && f.index && f.middle) return 'VICTORY';
  return null;
}

export function analyzeHand(landmarks, options = {}) {
  checkLandmarks(landmarks);
  const o = { ...CONFIG.recognition, ...options };
  const wrist = landmarks[LM.WRIST];
  const fingers = {};
  const metrics = {};

  for (const [name, mcp, pip, tip] of FINGERS) {
    const dPip = dist(landmarks[pip], wrist);
    const ratio = dPip > 0 ? dist(landmarks[tip], wrist) / dPip : 0;
    const angle = angleDeg(landmarks[mcp], landmarks[pip], landmarks[tip]);
    fingers[name] = ratio >= o.openRatio && angle >= o.openAngleDeg;
    metrics[name] = { ratio: +ratio.toFixed(3), angle: +angle.toFixed(1) };
  }

  const palmWidth = dist(landmarks[LM.INDEX_MCP], landmarks[LM.PINKY_MCP]);
  const tRatio = palmWidth > 0 ? dist(landmarks[LM.THUMB_TIP], landmarks[LM.PINKY_MCP]) / palmWidth : 0;
  const tAngle = angleDeg(landmarks[LM.THUMB_MCP], landmarks[LM.THUMB_IP], landmarks[LM.THUMB_TIP]);
  fingers.thumb = tRatio >= o.thumbRatio && tAngle >= o.thumbAngleDeg;
  metrics.thumb = { ratio: +tRatio.toFixed(3), angle: +tAngle.toFixed(1) };

  const ordered = { thumb: fingers.thumb, index: fingers.index, middle: fingers.middle, ring: fingers.ring, pinky: fingers.pinky };
  const count = Object.values(ordered).filter(Boolean).length;
  return { fingers: ordered, count, gesture: GESTURES[count].id, pose: poseOf(ordered, count), metrics };
}
