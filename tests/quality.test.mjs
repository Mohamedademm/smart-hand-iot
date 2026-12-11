import test from 'node:test';
import assert from 'node:assert/strict';
import { palmWidthRatio, touchesEdge, meanLuma, assessFraming } from '../web-app/js/quality.js';

// Main factice : 21 points au centre, paume de largeur `w` (fraction de la largeur de l'image).
function hand(w, cx = 0.5, cy = 0.5) {
  const pts = Array.from({ length: 21 }, () => ({ x: cx, y: cy }));
  pts[5] = { x: cx - w / 2, y: cy }; pts[17] = { x: cx + w / 2, y: cy };
  return pts;
}

test('largeur de paume : mesurée en fraction de la largeur d\'image, entrée invalide refusée', () => {
  assert.ok(Math.abs(palmWidthRatio(hand(0.2)) - 0.2) < 1e-9);
  assert.equal(palmWidthRatio(null), null);
  assert.equal(palmWidthRatio([{ x: 0, y: 0 }]), null);
});

test('bords : main coupée détectée, main centrée acceptée', () => {
  assert.equal(touchesEdge(hand(0.2)), false);
  const cut = hand(0.2); cut[8] = { x: 0.5, y: 0.005 };
  assert.equal(touchesEdge(cut), true);
  const cutRight = hand(0.2); cutRight[4] = { x: 0.995, y: 0.5 };
  assert.equal(touchesEdge(cutRight), true);
});

test('luminosité : noir, blanc, gris', () => {
  const px = (v, n = 10) => new Uint8ClampedArray(Array.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? 255 : v)));
  assert.equal(meanLuma(px(0)), 0);
  assert.ok(Math.abs(meanLuma(px(255)) - 1) < 1e-9);
  assert.ok(Math.abs(meanLuma(px(128)) - 0.502) < 0.01);
  assert.equal(meanLuma(new Uint8ClampedArray(0)), null);
});

test('verdict de cadrage : chaque cas, avec la priorité lumière > main absente > bords > distance', () => {
  assert.equal(assessFraming({ landmarks: hand(0.2), luma: 0.5 }).code, 'ok');
  assert.equal(assessFraming({ landmarks: hand(0.2), luma: 0.05 }).code, 'dark');
  assert.equal(assessFraming({ landmarks: hand(0.2), luma: 0.97 }).code, 'bright');
  assert.equal(assessFraming({ landmarks: null, luma: 0.5 }).code, 'no_hand');
  assert.equal(assessFraming({ landmarks: hand(0.03), luma: 0.5 }).code, 'far');
  assert.equal(assessFraming({ landmarks: hand(0.5, 0.5), luma: 0.5 }).code, 'near');
  const cut = hand(0.2); cut[0] = { x: 0.001, y: 0.5 };
  assert.equal(assessFraming({ landmarks: cut, luma: 0.5 }).code, 'cut');
  assert.equal(assessFraming({ landmarks: null, luma: 0.02 }).code, 'dark', 'lumière prioritaire');
  assert.equal(assessFraming({ landmarks: hand(0.2) }).ok, true, 'luminosité inconnue = ignorée');
});
