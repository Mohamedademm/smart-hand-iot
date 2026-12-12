import test from 'node:test';
import assert from 'node:assert/strict';
import { summaryText, drawShareCard, loadBoard, addToBoard, saveBoard, boardLine, BOARD_KEY, BOARD_MAX } from '../web-app/js/rps/share.js';

const memStore = (init) => { const m = new Map(init ? [[BOARD_KEY, init]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('résumé : victoire, défaite, série, entrées aberrantes', () => {
  assert.match(summaryText({ mode: 'adaptive', winner: 'player', score: [3, 1], streak: 3 }), /battu le robot 3 à 1 en mode adaptatif.*3 victoires d’affilée/);
  assert.doesNotMatch(summaryText({ mode: 'normal', winner: 'player', score: [3, 1], streak: 1 }), /d’affilée/);
  assert.match(summaryText({ mode: 'impossible', winner: 'robot', score: [1, 3], streak: 5 }), /robot m’a battu 3 à 1 en mode impossible\./);
  assert.doesNotMatch(summaryText({ mode: 'impossible', winner: 'robot', score: [1, 3], streak: 5 }), /d’affilée/);
  assert.match(summaryText({ mode: 'x', winner: 'player', score: ['a', -4] }), /0 à 0 en mode normal/);
  assert.doesNotThrow(() => summaryText());
});

test('carte image : texte du score et de la fin de partie dessinés, fond et bandeau remplis', () => {
  const calls = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === 'fillText' ? (...a) => calls.push(a[0]) : () => {}), set: () => true });
  drawShareCard(ctx, { mode: 'normal', winner: 'player', score: [3, 2], streak: 2 });
  assert.deepEqual(calls.slice(0, 2), ['Partie gagnée !', '3 – 2']);
  assert.ok(calls.some((t) => /série de 2/.test(t)));
  calls.length = 0;
  drawShareCard(ctx, { mode: 'impossible', winner: 'robot', score: [0, 3] });
  assert.equal(calls[0], 'Partie perdue');
});

test('classement : trié par série puis écart, plafonné à 10, une défaite n’y entre pas', () => {
  let b = [];
  for (let i = 1; i <= 15; i += 1) b = addToBoard(b, { mode: 'normal', streak: i, score: [3, 0], at: i });
  assert.equal(b.length, BOARD_MAX);
  assert.equal(b[0].streak, 15);
  assert.equal(b.at(-1).streak, 6);
  const tie = addToBoard([{ mode: 'normal', streak: 4, margin: 1, at: 1 }], { mode: 'adaptive', streak: 4, score: [5, 0], at: 2 });
  assert.equal(tie[0].mode, 'adaptive', 'à série égale, le plus grand écart passe devant');
  assert.equal(addToBoard([], { mode: 'normal', streak: 0, score: [0, 3] }).length, 0);
  assert.equal(addToBoard([], { mode: 'inconnu', streak: 3, score: [3, 0] }).length, 0);
  assert.match(boardLine(b[0], 0), /^1\. Série de 15 · mode normal$/);
});

test('classement : stockage absent, illisible ou trafiqué tolérés, aller-retour fidèle', () => {
  assert.deepEqual(loadBoard(null), []);
  assert.deepEqual(loadBoard(memStore()), []);
  for (const bad of ['{pas du json', '"texte"', '{"a":1}', 'null', '[null, 5, "x", {"mode":"normal"}, {"mode":"zzz","streak":3}, {"mode":"normal","streak":-2}]']) {
    assert.deepEqual(loadBoard(memStore(bad)), [], bad);
  }
  const flood = JSON.stringify(Array.from({ length: 500 }, (_, i) => ({ mode: 'normal', streak: i + 1, margin: 0, at: i })));
  assert.equal(loadBoard(memStore(flood)).length, BOARD_MAX);
  const s = memStore();
  saveBoard(s, addToBoard([], { mode: 'adaptive', streak: 2, score: [3, 1], at: 7 }));
  assert.deepEqual(loadBoard(s), [{ mode: 'adaptive', streak: 2, margin: 2, at: 7 }]);
  assert.doesNotThrow(() => saveBoard({ setItem() { throw new Error('plein'); } }, []));
});
