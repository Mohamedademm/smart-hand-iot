import test from 'node:test';
import assert from 'node:assert/strict';
import { computeThresholds, createCalibrator, validateThresholds, loadCalibration, saveCalibration, STORAGE_KEY } from '../web-app/js/calibration.js';
import { analyzeHand } from '../web-app/js/gestureRecognition.js';

const mk = (fRatio, fAngle, tRatio, tAngle) => ({
  index: { ratio: fRatio, angle: fAngle }, middle: { ratio: fRatio, angle: fAngle }, ring: { ratio: fRatio, angle: fAngle }, pinky: { ratio: fRatio, angle: fAngle },
  thumb: { ratio: tRatio, angle: tAngle },
});
const many = (m, n = 20) => Array.from({ length: n }, () => m);
const OPEN = mk(1.6, 170, 1.5, 170);
const FIST = mk(0.7, 60, 0.6, 90);

test('les seuils se placent à mi-chemin entre main ouverte et poing', () => {
  const r = computeThresholds(many(mk(1.5, 170, 1.4, 168)), many(mk(0.7, 60, 0.9, 100)));
  assert.equal(r.ok, true);
  assert.equal(r.thresholds.openRatio, 1.1);
  assert.equal(r.thresholds.openAngleDeg, 115);
  assert.equal(r.thresholds.thumbRatio, 1.15);
  assert.equal(r.thresholds.thumbAngleDeg, 134);
});

test('des poses trop proches sont refusées avec un message', () => {
  const r = computeThresholds(many(mk(1.2, 120, 1.2, 150)), many(mk(1.1, 115, 1.1, 145)));
  assert.equal(r.ok, false); assert.match(r.reason, /trop proches/);
});

test('trop peu de mesures sont refusées', () => {
  assert.equal(computeThresholds(many(OPEN, 3), many(FIST, 3)).ok, false);
});

test('la médiane ignore quelques images aberrantes', () => {
  const open = many(OPEN, 20); open[0] = mk(0.2, 10, 0.2, 10);
  const r = computeThresholds(open, many(FIST));
  assert.equal(r.ok, true); assert.ok(r.thresholds.openRatio > 1.0);
});

test('le calibreur enchaîne ouverte puis poing et rend les seuils', () => {
  const c = createCalibrator({ settleFrames: 2, collectFrames: 10 });
  c.start(); assert.equal(c.phase, 'open');
  let last; for (let i = 0; i < 12; i++) last = c.add(OPEN);
  assert.equal(last.changed, true); assert.equal(c.phase, 'fist');
  for (let i = 0; i < 12; i++) last = c.add(FIST);
  assert.equal(last.done, true); assert.equal(last.result.ok, true); assert.equal(c.active, false);
});

test('add sans main (metrics nul) ne fait pas avancer le calibrage', () => {
  const c = createCalibrator({ settleFrames: 1, collectFrames: 2 }); c.start();
  for (let i = 0; i < 20; i++) c.add(null);
  assert.equal(c.phase, 'open');
});

test('cancel arrête le calibrage', () => {
  const c = createCalibrator(); c.start(); c.cancel(); assert.equal(c.active, false);
});

test('validation : valeurs hors bornes ou non numériques rejetées', () => {
  const good = { openRatio: 1.1, openAngleDeg: 115, thumbRatio: 1.1, thumbAngleDeg: 140 };
  assert.deepEqual(validateThresholds(good), good);
  assert.equal(validateThresholds({ ...good, openRatio: 5 }), null);
  assert.equal(validateThresholds({ ...good, openAngleDeg: '115' }), null);
  assert.equal(validateThresholds(null), null);
  assert.equal(validateThresholds({}), null);
});

test('stockage : aller-retour, données corrompues ignorées, stockage en panne toléré', () => {
  const mem = new Map(); const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  const good = { openRatio: 1.1, openAngleDeg: 115, thumbRatio: 1.1, thumbAngleDeg: 140 };
  assert.equal(saveCalibration(st, good), true); assert.deepEqual(loadCalibration(st), good);
  mem.set(STORAGE_KEY, '{oops'); assert.equal(loadCalibration(st), null);
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(loadCalibration(broken), null); assert.equal(saveCalibration(broken, good), false);
  assert.equal(saveCalibration(st, { ...good, openRatio: 9 }), false);
});

test('analyzeHand applique des seuils calibrés passés en options', () => {
  // Index à angle 125° et ratio > 1 : fermé avec le seuil par défaut (130°), ouvert avec un seuil calibré plus bas.
  const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  const set = (i, x, y) => { lm[i] = { x, y, z: 0 }; };
  set(0, 0, 0); set(5, 0.2, 1); set(17, -0.2, 1);
  set(6, 0.2, 2); set(7, 0.2, 2.5);
  const a = (Math.PI * (180 - 125)) / 180; set(8, 0.2 + Math.sin(a) * 0.8, 2 + Math.cos(a) * 0.8);
  const base = analyzeHand(lm); const cal = analyzeHand(lm, { openAngleDeg: 115, openRatio: 0.9 });
  assert.equal(base.fingers.index, false); assert.equal(cal.fingers.index, true);
});
