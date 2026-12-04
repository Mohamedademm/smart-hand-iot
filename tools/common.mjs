// Constantes partagées par les outils (doivent rester identiques à web-app/js/config.js et esp32/sketch.ino :
// tests/consistency.test.mjs le vérifie).
export const DEFAULT_ROOM = '2f1bb9e723b02278';
export const DEFAULT_HOST = 'broker.hivemq.com';
export const DEFAULT_TCP_PORT = 1883;
export const TOPIC_PREFIX = 'smart-hand';
export const GESTURES = ['FIST', 'ONE_FINGER', 'TWO_FINGERS', 'THREE_FINGERS', 'FOUR_FINGERS', 'OPEN_HAND'];

export const topicsFor = (room = DEFAULT_ROOM) => ({
  gesture: `${TOPIC_PREFIX}/${room}/gesture`,
  status: `${TOPIC_PREFIX}/${room}/status`,
});
