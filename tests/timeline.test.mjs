import test from 'node:test';
import assert from 'node:assert/strict';
import { createTimeline, stepPath, VIEW } from '../web-app/js/timeline.js';

test('record ignore les doublons consécutifs et les valeurs invalides', () => {
  const t = createTimeline();
  assert.equal(t.record(2, 1000), true); assert.equal(t.record(2, 2000), false);
  assert.equal(t.record(6, 3000), false); assert.equal(t.record(-1, 3000), false);
  assert.equal(t.record(1.5, 3000), false); assert.equal(t.record(3, NaN), false);
  assert.equal(t.record(3, 4000), true);
  assert.equal(t.points(5000).length, 3);
});

test('points : le dernier état se prolonge jusqu’à maintenant', () => {
  const t = createTimeline(); t.record(0, 1000); t.record(5, 3000);
  assert.deepEqual(t.points(10000), [{ count: 0, t: 1000 }, { count: 5, t: 3000 }, { count: 5, t: 10000 }]);
});

test('points : un état antérieur à la fenêtre est ramené au bord gauche', () => {
  const t = createTimeline({ windowMs: 10000 }); t.record(3, 0); t.record(1, 25000);
  assert.deepEqual(t.points(30000), [{ count: 3, t: 20000 }, { count: 1, t: 25000 }, { count: 1, t: 30000 }]);
});

test('points : rien à tracer sans événement ; clear vide l’historique', () => {
  const t = createTimeline(); assert.deepEqual(t.points(1000), []); t.record(1, 10); t.clear(); assert.deepEqual(t.points(1000), []);
});

test('la mémoire est bornée', () => {
  const t = createTimeline({ max: 5 }); for (let i = 0; i < 20; i++) t.record(i % 2 ? 1 : 2, i * 10);
  assert.ok(t.points(1000).length <= 6);
});

test('stepPath : escalier dans les bornes du dessin', () => {
  const d = stepPath([{ count: 0, t: 0 }, { count: 5, t: 60000 }, { count: 5, t: 120000 }], 120000, 120000);
  assert.equal(d, `M0.0 ${VIEW.bottom}.0 H150.0 V${VIEW.top}.0 H300.0 V${VIEW.top}.0`);
  assert.equal(stepPath([], 0), '');
});
