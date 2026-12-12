// Messages invalides du panneau « Test sans caméra » (copie du catalogue de tools/mqtt-cli.mjs, CONTRAT-MQTT.md §6).
export const BAD_PAYLOADS = {
  'not-json': 'ceci n est pas du json',
  'empty-object': '{}',
  'fingers-6': '{"fingers":6,"gesture":"OPEN_HAND","detected":true}',
  'fingers-neg': '{"fingers":-1,"gesture":"FIST","detected":true}',
  'fingers-float': '{"fingers":1.5,"gesture":"ONE_FINGER","detected":true}',
  'fingers-string': '{"fingers":"1","gesture":"ONE_FINGER","detected":true}',
  'gesture-unknown': '{"fingers":1,"gesture":"UNKNOWN","detected":true}',
  'gesture-mismatch': '{"fingers":1,"gesture":"FIST","detected":true}',
  'detected-false': '{"fingers":1,"gesture":"ONE_FINGER","detected":false}',
  'detected-missing': '{"fingers":1,"gesture":"ONE_FINGER"}',
  array: '[1,2,3]',
  null: 'null',
  'seq-negative': '{"fingers":1,"gesture":"ONE_FINGER","detected":true,"seq":-5}',
  'too-big': JSON.stringify({ fingers: 1, gesture: 'ONE_FINGER', detected: true, session: 'x'.repeat(300) }),
};

export const EXPECTED_REASON = {
  'not-json': 'bad_json', 'empty-object': 'bad_fingers', 'fingers-6': 'bad_fingers', 'fingers-neg': 'bad_fingers',
  'fingers-float': 'bad_fingers', 'fingers-string': 'bad_fingers', 'gesture-unknown': 'bad_gesture', 'gesture-mismatch': 'mismatch',
  'detected-false': 'bad_detected', 'detected-missing': 'bad_detected', array: 'not_object', null: 'not_object',
  'seq-negative': 'bad_seq', 'too-big': 'too_big',
};
