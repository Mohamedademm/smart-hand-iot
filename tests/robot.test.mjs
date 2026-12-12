import test from 'node:test';
import assert from 'node:assert/strict';
import { LINES, pickLine, thinkDelay, eyeOffset, THINK_MIN_MS, THINK_MAX_MS, EYE_MAX } from '../web-app/js/rps/robot.js';

test('robot : chaque situation a au moins 3 répliques distinctes', () => {
  for (const [kind, pool] of Object.entries(LINES)) {
    assert.ok(pool.length >= 3, kind);
    assert.equal(new Set(pool).size, pool.length, `doublon dans ${kind}`);
  }
});

test('robot : jamais la même réplique deux fois de suite, pour tout tirage', () => {
  for (const kind of Object.keys(LINES)) {
    for (let k = 0; k < 20; k += 1) {
      const rng = () => k / 20;
      for (const last of LINES[kind]) assert.notEqual(pickLine(kind, last, rng), last, `${kind}/${last}`);
    }
  }
  assert.throws(() => pickLine('inconnue'), RangeError);
});

test('robot : les répliques varient vraiment sur 200 tirages enchaînés', () => {
  let last = null; const seen = new Set();
  for (let i = 0; i < 200; i += 1) { last = pickLine('draw', last); seen.add(last); }
  assert.equal(seen.size, LINES.draw.length);
});

test('robot : délai de réflexion borné même avec un tirage aberrant', () => {
  assert.equal(thinkDelay(() => 0), THINK_MIN_MS);
  assert.equal(thinkDelay(() => 1), THINK_MAX_MS);
  for (const bad of [-5, 7, NaN, Infinity]) {
    const d = thinkDelay(() => bad);
    assert.ok(d >= THINK_MIN_MS && d <= THINK_MAX_MS, String(bad));
  }
  for (let i = 0; i < 100; i += 1) { const d = thinkDelay(); assert.ok(d >= THINK_MIN_MS && d <= THINK_MAX_MS); }
});

test('robot : les yeux suivent la main, restent bornés, reviennent au centre sans main', () => {
  assert.deepEqual(eyeOffset(0.5, 0.5), { dx: 0, dy: 0 });
  assert.deepEqual(eyeOffset(1, 0), { dx: EYE_MAX, dy: -EYE_MAX });
  assert.deepEqual(eyeOffset(-9, 9), { dx: -EYE_MAX, dy: EYE_MAX });
  assert.ok(eyeOffset(0.75, 0.5).dx > 0 && eyeOffset(0.25, 0.5).dx < 0);
  for (const bad of [[undefined, 0.5], [0.5, null], [NaN, NaN], ['a', 'b']]) assert.deepEqual(eyeOffset(...bad), { dx: 0, dy: 0 });
});
