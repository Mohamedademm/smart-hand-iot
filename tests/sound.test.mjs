import test from 'node:test';
import assert from 'node:assert/strict';
import { createSound, loadSound, saveSound } from '../web-app/js/rps/sound.js';

function fakeCtx() {
  const calls = [];
  return class { constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
    createOscillator() { const o = { frequency: {}, connect: (x) => x, start: () => calls.push('start'), stop() {} }; return o; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (x) => x }; }
    static get calls() { return calls; } };
}
test('son : une note par élément, muet = aucun son, contexte absent sans erreur', () => {
  const C = fakeCtx();
  const s = createSound({ AudioContextCtor: C, vibrate: () => {} });
  assert.equal(s.play('win'), true);
  assert.equal(C.calls.length, 3);
  assert.equal(s.play('inconnu'), false);
  s.enabled = false; assert.equal(s.play('go'), false);
  assert.equal(createSound({ AudioContextCtor: undefined }).play('go'), false);
  assert.equal(createSound({ AudioContextCtor: class { constructor() { throw new Error('bloqué'); } } }).play('go'), false);
});
test('son : choix mémorisé, stockage indisponible toléré', () => {
  const m = new Map(); const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(loadSound(st), true); saveSound(st, false); assert.equal(loadSound(st), false);
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(loadSound(broken), true); saveSound(broken, true);
});
