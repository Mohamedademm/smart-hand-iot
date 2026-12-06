import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGestureMessage, validateGestureMessage, parseStatusMessage } from '../web-app/js/messages.js';
import { CONFIG, GESTURES, LED_MAP, topicsFor } from '../web-app/js/config.js';
import { BAD_PAYLOADS } from '../tools/mqtt-cli.mjs';
import * as tools from '../tools/common.mjs';

const EXPECTED = {
  'not-json': 'bad_json', 'empty-object': 'bad_fingers', 'fingers-6': 'bad_fingers', 'fingers-neg': 'bad_fingers',
  'fingers-float': 'bad_fingers', 'fingers-string': 'bad_fingers', 'gesture-unknown': 'bad_gesture', 'gesture-mismatch': 'mismatch',
  'detected-false': 'bad_detected', 'detected-missing': 'bad_detected', array: 'not_object', null: 'not_object',
  'seq-negative': 'bad_seq', 'too-big': 'too_big',
};

test('les 6 gestes se construisent et se revalident', () => {
  for (let n = 0; n <= 5; n++) {
    const msg = buildGestureMessage({ count: n, seq: n, session: 'abc', now: 1700000000000 });
    const r = validateGestureMessage(msg);
    assert.equal(r.ok, true, msg); assert.equal(r.value.fingers, n); assert.equal(r.value.gesture, GESTURES[n].id);
    assert.ok(new TextEncoder().encode(msg).length <= 256);
  }
});

test('message minimal du CDC accepté', () => assert.equal(validateGestureMessage('{"fingers":1,"gesture":"ONE_FINGER","detected":true}').ok, true));
test('count hors plage -> RangeError', () => { assert.throws(() => buildGestureMessage({ count: 6 }), RangeError); });

for (const [name, reason] of Object.entries(EXPECTED)) {
  test(`message invalide « ${name} » -> ${reason}`, () => {
    const r = validateGestureMessage(BAD_PAYLOADS[name]);
    assert.equal(r.ok, false); assert.equal(r.reason, reason);
  });
}
test('le catalogue partagé a exactement les 14 cas attendus', () => assert.deepEqual(Object.keys(BAD_PAYLOADS).sort(), Object.keys(EXPECTED).sort()));

test('parseStatusMessage : état valide, JSON cassé, leds invalides', () => {
  const ok = parseStatusMessage('{"state":"online","event":"applied","fingers":1,"gesture":"ONE_FINGER","leds":[1,0,0],"ack":3,"rejected":0,"rssi":-40,"uptime":9}');
  assert.equal(ok.ok, true); assert.deepEqual(ok.value.leds, [1, 0, 0]); assert.equal(ok.value.ack, 3);
  assert.equal(parseStatusMessage('{"state":"offline"}').ok, true);
  assert.equal(parseStatusMessage('pas du json').ok, false);
  assert.equal(parseStatusMessage('{"state":"online","leds":[1,2,0]}').ok, false);
  assert.equal(parseStatusMessage('{"state":"autre"}').ok, false);
});

test('table LED conforme au CDC §7.1 (lecture littérale)', () => {
  assert.deepEqual(LED_MAP.map((r) => [...r]), [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 1, 1]]);
});

test('sujets : smart-hand/<salle>/gesture et /status', () => {
  const t = topicsFor('2f1bb9e723b02278');
  assert.equal(t.gesture, 'smart-hand/2f1bb9e723b02278/gesture'); assert.equal(t.status, 'smart-hand/2f1bb9e723b02278/status');
  assert.match(CONFIG.room, CONFIG.roomPattern);
});

test('cohérence JS / outils / sketch.ino : salle, gestes, table LED', () => {
  const ino = readFileSync(new URL('../esp32/sketch.ino', import.meta.url), 'utf8');
  assert.equal(tools.DEFAULT_ROOM, CONFIG.room);
  assert.deepEqual(tools.GESTURES, GESTURES.map((g) => g.id));
  assert.equal(/const char ROOM\[\] = "([0-9a-f]{16})";/.exec(ino)?.[1], CONFIG.room, 'ROOM du sketch');
  const names = /GESTURE_NAMES\[6\]\s*=\s*\{([^}]*)\}/.exec(ino)?.[1].split(',').map((s) => s.trim().replace(/"/g, ''));
  assert.deepEqual(names, GESTURES.map((g) => g.id), 'GESTURE_NAMES du sketch');
  const rows = [...(/LED_MAP\[6\]\[3\]\s*=\s*\{(.*)\};/.exec(ino)?.[1] ?? '').matchAll(/\{(\d),(\d),(\d)\}/g)].map((m) => m.slice(1).map(Number));
  assert.deepEqual(rows, LED_MAP.map((r) => [...r]), 'LED_MAP du sketch');
});

test('pose facultative : construite seulement si cohérente avec le nombre de doigts', () => {
  assert.equal(JSON.parse(buildGestureMessage({ count: 1, pose: 'THUMBS_UP', now: 1 })).pose, 'THUMBS_UP');
  assert.equal(JSON.parse(buildGestureMessage({ count: 2, pose: 'VICTORY', now: 1 })).pose, 'VICTORY');
  assert.equal('pose' in JSON.parse(buildGestureMessage({ count: 3, pose: 'VICTORY', now: 1 })), false);
  assert.equal('pose' in JSON.parse(buildGestureMessage({ count: 1, now: 1 })), false);
});

test('pose : validation identique au firmware (bad_pose)', () => {
  const base = (n, g) => ({ fingers: n, gesture: g, detected: true });
  assert.equal(validateGestureMessage({ ...base(1, 'ONE_FINGER'), pose: 'THUMBS_UP' }).ok, true);
  assert.equal(validateGestureMessage({ ...base(2, 'TWO_FINGERS'), pose: 'VICTORY' }).ok, true);
  for (const bad of ['THUMBS_DOWN', 'VICTORY', 1, null, '']) {
    assert.equal(validateGestureMessage({ ...base(1, 'ONE_FINGER'), pose: bad }).reason, 'bad_pose');
  }
  assert.equal(validateGestureMessage({ ...base(3, 'THREE_FINGERS'), pose: 'THUMBS_UP' }).reason, 'bad_pose');
});
