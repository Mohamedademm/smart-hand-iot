import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSequence, summarize, formatReport, createAccuracyTest } from '../web-app/js/accuracy.js';

test('séquence : 3 tours de 6 gestes, ordre alterné', () => {
  const s = buildSequence(3); assert.equal(s.length, 18);
  assert.deepEqual(s.slice(0, 6), [0, 1, 2, 3, 4, 5]); assert.deepEqual(s.slice(6, 12), [5, 4, 3, 2, 1, 0]);
  for (let g = 0; g <= 5; g++) assert.equal(s.filter((x) => x === g).length, 3);
});

// Rejoue un essai complet : la fonction `shown(target)` donne ce que la reconnaissance compte.
function run(shown, opts = { sequence: [0, 1, 2], settleMs: 100, collectMs: 100 }) {
  const t = createAccuracyTest(opts); let now = 1000; let v = t.start(now); const target = () => v.target;
  while (t.active) { now += 10; v = t.add(shown(target()), now); }
  return v;
}

test('reconnaissance parfaite : 100 %', () => {
  const v = run((tg) => tg);
  assert.equal(v.done, true); assert.equal(v.summary.correct, 3); assert.equal(v.summary.overall, 1);
});

test('confusion mesurée : 2 compté comme 3', () => {
  const v = run((tg) => (tg === 2 ? 3 : tg));
  assert.equal(v.summary.correct, 2); assert.deepEqual(v.summary.per[2].confusions, { 3: 1 });
  const report = formatReport(v.summary, { calibrated: true, fps: 24.4 });
  assert.ok(report.includes('geste 2 : 0/1 (compté : 3 ×1)'));
  assert.ok(report.includes('calibrage personnalisé, 24 images/s'));
});

test('aucune main : compté comme « aucune main »', () => {
  const v = run(() => null); assert.equal(v.summary.correct, 0); assert.deepEqual(v.summary.per[0].confusions, { 'aucune main': 1 });
});

test('le temps de mise en place est ignoré : seules les images de la fenêtre de mesure comptent', () => {
  const t = createAccuracyTest({ sequence: [3], settleMs: 100, collectMs: 100 }); let now = 0; t.start(now);
  let v; for (now = 10; now < 100; now += 10) t.add(1, now);                 // pose en cours : ignoré
  for (now = 100; t.active; now += 10) v = t.add(3, now);
  assert.equal(v.summary.correct, 1);
});

test('la majorité l’emporte sur quelques images erronées', () => {
  const t = createAccuracyTest({ sequence: [4], settleMs: 0, collectMs: 100 }); t.start(0);
  let v; const frames = [4, 4, 3, 4, 4, 5, 4, 4, 4, 4, 4]; frames.forEach((c, i) => { v = t.add(c, i * 10); });
  assert.equal(v.summary.correct, 1);
});

test('summarize et annulation', () => {
  assert.equal(summarize([]).overall, 0);
  const t = createAccuracyTest(); t.start(0); assert.equal(t.cancel().cancelled, true); assert.equal(t.active, false);
});
