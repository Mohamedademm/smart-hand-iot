import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeHand, gestureFromCount, toIsotropic } from '../web-app/js/gestureRecognition.js';
import { syntheticHand, fromMask, NAMES } from './helpers/syntheticHand.mjs';
import { GESTURES } from '../web-app/js/config.js';

const countOf = (m) => NAMES.filter((n, i) => m & (1 << i)).length;

test('main fermée -> 0 doigt, FIST', () => {
  const r = analyzeHand(syntheticHand());
  assert.equal(r.count, 0); assert.equal(r.gesture, 'FIST');
});
test('index seul -> 1 doigt, ONE_FINGER', () => {
  const r = analyzeHand(syntheticHand({ open: { index: true } }));
  assert.equal(r.count, 1); assert.equal(r.gesture, 'ONE_FINGER'); assert.equal(r.fingers.index, true);
});
test('index + majeur -> 2, TWO_FINGERS', () => assert.equal(analyzeHand(syntheticHand({ open: { index: true, middle: true } })).gesture, 'TWO_FINGERS'));
test('index + majeur + annulaire -> 3, THREE_FINGERS', () => assert.equal(analyzeHand(syntheticHand({ open: { index: true, middle: true, ring: true } })).gesture, 'THREE_FINGERS'));
test('quatre doigts sans le pouce -> 4, FOUR_FINGERS', () => assert.equal(analyzeHand(syntheticHand({ open: { index: true, middle: true, ring: true, pinky: true } })).gesture, 'FOUR_FINGERS'));
test('main ouverte -> 5, OPEN_HAND', () => assert.equal(analyzeHand(syntheticHand({ open: fromMask(31) })).gesture, 'OPEN_HAND'));

test('32 combinaisons de doigts relues exactement', () => {
  for (let mask = 0; mask < 32; mask++) {
    const r = analyzeHand(syntheticHand({ open: fromMask(mask) }));
    assert.deepEqual(r.fingers, fromMask(mask), `masque ${mask}`);
    assert.equal(r.count, countOf(mask));
  }
});

test('invariance à la rotation dans le plan image (0, 90, 180, 270°)', () => {
  for (const z of [0, 90, 180, 270]) for (let mask = 0; mask < 32; mask += 3) {
    assert.deepEqual(analyzeHand(syntheticHand({ open: fromMask(mask), rot: { z } })).fingers, fromMask(mask), `z=${z} masque ${mask}`);
  }
});

test('invariance à l’inclinaison (±40°) et à l’échelle', () => {
  for (const rot of [{ x: 40 }, { x: -40 }, { y: 40 }, { y: -40 }, { x: 30, y: 30, z: 45 }]) for (let mask = 0; mask < 32; mask += 3) {
    assert.deepEqual(analyzeHand(syntheticHand({ open: fromMask(mask), rot, scale: 1.4 })).fingers, fromMask(mask), `${JSON.stringify(rot)} masque ${mask}`);
  }
});

test('main gauche = main droite en miroir', () => {
  for (let mask = 0; mask < 32; mask++) {
    assert.deepEqual(analyzeHand(syntheticHand({ open: fromMask(mask), mirror: true })).fingers, fromMask(mask), `masque ${mask}`);
  }
});

test('points invalides (moins de 21, NaN, null) -> erreur explicite', () => {
  assert.throws(() => analyzeHand([]), TypeError);
  assert.throws(() => analyzeHand(null), TypeError);
  const bad = syntheticHand(); bad[5] = { x: NaN, y: 0, z: 0 };
  assert.throws(() => analyzeHand(bad), TypeError);
});

test('toIsotropic corrige le format 16:9', () => {
  const [p] = toIsotropic([{ x: 0.5, y: 0.5, z: 0.1 }], 1920, 1080);
  assert.deepEqual(p, { x: 960, y: 540, z: 192 });
});

test('gestureFromCount : six gestes du CDC, hors plage -> null', () => {
  GESTURES.forEach((g, i) => assert.equal(gestureFromCount(i).id, g.id));
  assert.equal(gestureFromCount(6), null); assert.equal(gestureFromCount(-1), null); assert.equal(gestureFromCount(1.5), null);
});

test('pose : pouce seul -> THUMBS_UP (1 doigt), index + majeur -> VICTORY (2 doigts)', () => {
  const thumb = analyzeHand(syntheticHand({ open: { thumb: true } }));
  assert.equal(thumb.count, 1); assert.equal(thumb.pose, 'THUMBS_UP');
  const v = analyzeHand(syntheticHand({ open: { index: true, middle: true } }));
  assert.equal(v.count, 2); assert.equal(v.pose, 'VICTORY');
});

test('pose : index seul, majeur + annulaire, poing et main ouverte -> aucune pose', () => {
  for (const open of [{ index: true }, { middle: true, ring: true }, {}, fromMask(31), { thumb: true, index: true }]) {
    assert.equal(analyzeHand(syntheticHand({ open })).pose, null, JSON.stringify(open));
  }
});

test('pose : le comptage envoyé reste celui du geste (contrat MQTT inchangé)', () => {
  assert.equal(analyzeHand(syntheticHand({ open: { thumb: true } })).gesture, 'ONE_FINGER');
  assert.equal(analyzeHand(syntheticHand({ open: { index: true, middle: true } })).gesture, 'TWO_FINGERS');
});
