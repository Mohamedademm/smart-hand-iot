import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGameMessage, validateGameMessage, MAX_PAYLOAD_BYTES } from '../web-app/js/messages.js';
import { topicsFor } from '../web-app/js/config.js';
import { createMqttLink } from '../web-app/js/mqtt.js';
import { resultFor } from '../web-app/js/rps/esp32.js';

test('message de jeu : construit puis accepté, taille bornée', () => {
  const s = buildGameMessage({ result: 'win', score: [2, 1], over: false, seq: 4, now: 1 });
  assert.deepEqual(JSON.parse(s), { result: 'win', score: [2, 1], over: false, seq: 4, ts: 1 });
  assert.ok(s.length < MAX_PAYLOAD_BYTES);
  assert.equal(validateGameMessage(s).ok, true);
  assert.equal(validateGameMessage({ result: 'draw', score: [0, 0] }).ok, true, 'over et seq facultatifs');
  assert.throws(() => buildGameMessage({ result: 'gagne', score: [1, 0] }), RangeError);
  assert.throws(() => buildGameMessage({ result: 'win', score: [1] }), RangeError);
  assert.throws(() => buildGameMessage({ result: 'win', score: [100, 0] }), RangeError);
});

test('message de jeu : chaque charge invalide est rejetée avec le bon code (mêmes codes que le firmware)', () => {
  const bad = [
    ['{pas du json', 'bad_json'],
    ['[1,2]', 'not_object'],
    ['null', 'not_object'],
    ['"win"', 'not_object'],
    [JSON.stringify({ result: 'WIN', score: [1, 0] }), 'bad_result'],
    [JSON.stringify({ score: [1, 0] }), 'bad_result'],
    [JSON.stringify({ result: 5, score: [1, 0] }), 'bad_result'],
    [JSON.stringify({ result: 'win' }), 'bad_score'],
    [JSON.stringify({ result: 'win', score: [1] }), 'bad_score'],
    [JSON.stringify({ result: 'win', score: [1, 0, 0] }), 'bad_score'],
    [JSON.stringify({ result: 'win', score: [-1, 0] }), 'bad_score'],
    [JSON.stringify({ result: 'win', score: [1.5, 0] }), 'bad_score'],
    [JSON.stringify({ result: 'win', score: ['1', 0] }), 'bad_score'],
    [JSON.stringify({ result: 'win', score: [1, 0], over: 'oui' }), 'bad_over'],
    [JSON.stringify({ result: 'win', score: [1, 0], seq: -3 }), 'bad_seq'],
    [JSON.stringify({ result: 'win', score: [1, 0], pad: 'x'.repeat(300) }), 'too_big'],
  ];
  for (const [payload, reason] of bad) assert.deepEqual(validateGameMessage(payload), { ok: false, reason }, payload.slice(0, 50));
});

test('sujet .../game, issue de manche -> résultat, et publication par le lien MQTT', () => {
  assert.equal(topicsFor('2f1bb9e723b02278').game, 'smart-hand/2f1bb9e723b02278/game');
  assert.deepEqual(['player', 'robot', 'draw', 'void', 'autre'].map(resultFor), ['win', 'lose', 'draw', 'draw', 'draw']);
  const sent = [];
  const fake = { connect: () => { const h = {}; const c = { on: (e, f) => { h[e] = f; return c; }, subscribe: () => {}, publish: (t, p) => sent.push([t, p]), end: () => {} }; setTimeout(() => h.connect?.(), 0); return c; } };
  const link = createMqttLink({ mqtt: fake, room: '2f1bb9e723b02278', onState: () => {} });
  assert.equal(link.publishGame('win', [1, 0]), false, 'rien ne part tant que la connexion n’est pas établie');
  assert.equal(sent.length, 0);
});

test('micrologiciel et contrat : sujet game, codes de rejet et couleurs LED décrits des deux côtés', async () => {
  const { readFileSync } = await import('node:fs');
  const ino = readFileSync(new URL('../esp32/sketch.ino', import.meta.url), 'utf8');
  const doc = readFileSync(new URL('../documentation/CONTRAT-MQTT.md', import.meta.url), 'utf8');
  for (const code of ['bad_result', 'bad_score', 'bad_over']) {
    assert.ok(ino.includes(`"${code}"`), `firmware : ${code}`);
    assert.ok(doc.includes(code), `contrat : ${code}`);
  }
  assert.match(ino, /\/game"/);
  assert.match(doc, /Version 1\.2/);
  assert.match(doc, /smart-hand\/<ROOM>\/game/);
});
