import test from 'node:test';
import assert from 'node:assert/strict';
import { GestureStabilizer } from '../web-app/js/stabilizer.js';

const feed = (s, count, n) => { let last; for (let i = 0; i < n; i++) last = s.update({ detected: count !== null, count: count ?? undefined }); return last; };

test('confirme un geste après 5 images identiques', () => {
  const s = new GestureStabilizer();
  for (let i = 0; i < 4; i++) assert.notEqual(s.update({ detected: true, count: 2 }).event, 'gesture');
  const r = s.update({ detected: true, count: 2 });
  assert.equal(r.event, 'gesture'); assert.equal(r.stableCount, 2);
});

test('une image isolée ne change pas le geste confirmé', () => {
  const s = new GestureStabilizer(); feed(s, 1, 5);
  const r = s.update({ detected: true, count: 4 });
  assert.equal(r.stableCount, 1); assert.equal(r.event, null);
  assert.equal(feed(s, 1, 3).stableCount, 1);
});

test('alternance 3/4 sur 20 images : aucun changement après la confirmation initiale', () => {
  const s = new GestureStabilizer(); feed(s, 3, 5);
  let events = 0;
  for (let i = 0; i < 20; i++) if (s.update({ detected: true, count: i % 2 ? 3 : 4 }).event === 'gesture') events++;
  assert.equal(events, 0); assert.equal(s.stable, 3);
});

test('main perdue après 10 images sans détection', () => {
  const s = new GestureStabilizer(); feed(s, 5, 5);
  assert.equal(feed(s, null, 9).handPresent, true);
  const r = s.update({ detected: false });
  assert.equal(r.event, 'lost'); assert.equal(r.handPresent, false); assert.equal(r.stableCount, null);
});

test('retour de la main : « found » puis nouvelle confirmation avant tout geste', () => {
  const s = new GestureStabilizer(); feed(s, 5, 5); feed(s, null, 10);
  assert.equal(s.update({ detected: true, count: 5 }).event, 'found');
  for (let i = 0; i < 3; i++) assert.equal(s.update({ detected: true, count: 5 }).event, null);
  assert.equal(s.update({ detected: true, count: 5 }).event, 'gesture');
});

test('reset() remet tout à zéro', () => {
  const s = new GestureStabilizer(); feed(s, 2, 5); s.reset();
  assert.equal(s.stable, null); assert.equal(s.present, false);
});
