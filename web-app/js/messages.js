// Construction et validation des messages MQTT (CONTRAT-MQTT.md §3 à §5). Codes de rejet identiques à l'ESP32.
import { GESTURES } from './config.js';

export const MAX_PAYLOAD_BYTES = 256;
const MAX_SEQ = 2147483647;

export const POSE_FINGERS = Object.freeze({ THUMBS_UP: 1, VICTORY: 2 });

export function buildGestureMessage({ count, seq, session, pose, now = Date.now() }) {
  const g = GESTURES[count];
  if (!Number.isInteger(count) || !g) throw new RangeError('count doit être un entier de 0 à 5');
  const msg = { fingers: count, gesture: g.id, detected: true };
  if (Number.isInteger(seq) && seq >= 0) msg.seq = seq;
  if (typeof pose === 'string' && POSE_FINGERS[pose] === count) msg.pose = pose;
  msg.ts = now;
  if (typeof session === 'string' && session) msg.session = session.slice(0, 16);
  return JSON.stringify(msg);
}

const byteLength = (s) => new TextEncoder().encode(s).length;

function toObject(input) {
  if (typeof input === 'string') {
    if (byteLength(input) > MAX_PAYLOAD_BYTES) return { reason: 'too_big' };
    try { return { value: JSON.parse(input) }; } catch { return { reason: 'bad_json' }; }
  }
  return { value: input };
}

export function validateGestureMessage(input) {
  const parsed = toObject(input);
  if (parsed.reason) return { ok: false, reason: parsed.reason };
  const v = parsed.value;
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return { ok: false, reason: 'not_object' };
  if (!Number.isInteger(v.fingers) || v.fingers < 0 || v.fingers > 5) return { ok: false, reason: 'bad_fingers' };
  if (typeof v.gesture !== 'string' || !GESTURES.some((g) => g.id === v.gesture)) return { ok: false, reason: 'bad_gesture' };
  if (GESTURES[v.fingers].id !== v.gesture) return { ok: false, reason: 'mismatch' };
  if (v.detected !== true) return { ok: false, reason: 'bad_detected' };
  if ('pose' in v && !(typeof v.pose === 'string' && Object.hasOwn(POSE_FINGERS, v.pose) && POSE_FINGERS[v.pose] === v.fingers)) return { ok: false, reason: 'bad_pose' };
  if ('seq' in v && !(Number.isInteger(v.seq) && v.seq >= 0 && v.seq <= MAX_SEQ)) return { ok: false, reason: 'bad_seq' };
  return { ok: true, value: v };
}

const isLed = (x) => x === 0 || x === 1;

export function parseStatusMessage(input) {
  const parsed = toObject(input);
  if (parsed.reason) return { ok: false, reason: parsed.reason };
  const v = parsed.value;
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return { ok: false, reason: 'not_object' };
  if (v.state !== 'online' && v.state !== 'offline') return { ok: false, reason: 'bad_state' };
  let leds = null;
  if (v.leds !== undefined && v.leds !== null) {
    if (!Array.isArray(v.leds) || v.leds.length !== 3 || !v.leds.every(isLed)) return { ok: false, reason: 'bad_leds' };
    leds = [...v.leds];
  }
  const int = (x) => (Number.isInteger(x) ? x : null);
  const str = (x) => (typeof x === 'string' ? x.slice(0, 40) : null);
  return {
    ok: true,
    value: {
      state: v.state, event: str(v.event), fingers: int(v.fingers), gesture: str(v.gesture), pose: str(v.pose), leds,
      ack: int(v.ack), rejected: int(v.rejected) ?? 0, reason: str(v.reason), rssi: int(v.rssi), uptime: int(v.uptime),
    },
  };
}

// ---- Message de jeu (CONTRAT-MQTT.md §3b, v1.2) : web -> ESP32, sujet .../game ----
export const GAME_RESULTS = Object.freeze(['win', 'lose', 'draw']);

export function buildGameMessage({ result, score, over = false, seq, now = Date.now() }) {
  if (!GAME_RESULTS.includes(result)) throw new RangeError('result doit être win, lose ou draw');
  if (!Array.isArray(score) || score.length !== 2 || !score.every((n) => Number.isInteger(n) && n >= 0 && n <= 99)) throw new RangeError('score : deux entiers de 0 à 99');
  const msg = { result, score: [score[0], score[1]], over: Boolean(over) };
  if (Number.isInteger(seq) && seq >= 0) msg.seq = seq;
  msg.ts = now;
  return JSON.stringify(msg);
}

/** Mêmes codes de rejet que le firmware : too_big, bad_json, not_object, bad_result, bad_score, bad_over, bad_seq. */
export function validateGameMessage(input) {
  const parsed = toObject(input);
  if (parsed.reason) return { ok: false, reason: parsed.reason };
  const v = parsed.value;
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return { ok: false, reason: 'not_object' };
  if (typeof v.result !== 'string' || !GAME_RESULTS.includes(v.result)) return { ok: false, reason: 'bad_result' };
  if (!Array.isArray(v.score) || v.score.length !== 2 || !v.score.every((n) => Number.isInteger(n) && n >= 0 && n <= 99)) return { ok: false, reason: 'bad_score' };
  if ('over' in v && typeof v.over !== 'boolean') return { ok: false, reason: 'bad_over' };
  if ('seq' in v && !(Number.isInteger(v.seq) && v.seq >= 0 && v.seq <= MAX_SEQ)) return { ok: false, reason: 'bad_seq' };
  return { ok: true, value: v };
}
