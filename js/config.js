// Configuration commune de l'application. Valeurs de salle, gestes et table LED :
// identiques à tools/common.mjs et esp32/sketch.ino (tests/consistency.test.mjs le vérifie).
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3';

export const CONFIG = Object.freeze({
  room: '2f1bb9e723b02278',
  roomPattern: /^[0-9a-f]{16}$/,
  topicPrefix: 'smart-hand',
  broker: Object.freeze({ name: 'broker.hivemq.com', wsUrl: 'wss://broker.hivemq.com:8884/mqtt' }),
  mqtt: Object.freeze({
    keepaliveS: 30,
    connectTimeoutMs: 8000,
    backoffMs: Object.freeze([1000, 2000, 4000, 8000, 15000]),
    maxAttempts: 8,
    refreshMs: 2000,
    statusTimeoutMs: 45000,
  }),
  recognition: Object.freeze({
    openRatio: 1.05,
    openAngleDeg: 130,
    thumbRatio: 1.1,
    thumbAngleDeg: 140,
    confirmFrames: 5,
    lostFrames: 10,
  }),
  mediapipe: Object.freeze({
    bundleUrl: `${MP}/vision_bundle.mjs`,
    wasmBase: `${MP}/wasm`,
    modelUrl: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    numHands: 1,
    minConfidence: 0.5,
  }),
  camera: Object.freeze({ width: 640, height: 480, frameRate: 30 }),
});

export const GESTURES = Object.freeze([
  Object.freeze({ count: 0, id: 'FIST', label: 'Main fermée' }),
  Object.freeze({ count: 1, id: 'ONE_FINGER', label: 'Un doigt levé' }),
  Object.freeze({ count: 2, id: 'TWO_FINGERS', label: 'Deux doigts levés' }),
  Object.freeze({ count: 3, id: 'THREE_FINGERS', label: 'Trois doigts levés' }),
  Object.freeze({ count: 4, id: 'FOUR_FINGERS', label: 'Quatre doigts levés' }),
  Object.freeze({ count: 5, id: 'OPEN_HAND', label: 'Main ouverte' }),
]);

export const LED_MAP = Object.freeze([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 1, 1]].map((r) => Object.freeze(r)));

export function topicsFor(room = CONFIG.room) {
  return { gesture: `${CONFIG.topicPrefix}/${room}/gesture`, status: `${CONFIG.topicPrefix}/${room}/status`, game: `${CONFIG.topicPrefix}/${room}/game` };
}
