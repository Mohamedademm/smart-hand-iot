import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitize, loadSettings, saveSettings, roundMs, SPEEDS } from '../web-app/js/rps/settings.js';
import { adaptiveMove, resolveRound, randomMove, MOVES, loadMode, saveMode, emptyStats, updateStats } from '../web-app/js/rps/game.js';

test('réglages : valeurs hors bornes ramenées aux défauts, mémorisation, stockage corrompu', () => {
  assert.deepEqual(sanitize({ speed: 'turbo', target: 99 }), { speed: 'normal', target: 3 });
  assert.deepEqual(sanitize(null), { speed: 'normal', target: 3 });
  assert.deepEqual(sanitize({ speed: 'slow', target: 7 }), { speed: 'slow', target: 7 });
  const m = new Map(); const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(saveSettings(st, { speed: 'fast', target: 5 }), true);
  assert.deepEqual(loadSettings(st), { speed: 'fast', target: 5 });
  st.setItem('smart-hand.rps.settings', '{pas du json');
  assert.deepEqual(loadSettings(st), { speed: 'normal', target: 3 });
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(saveSettings(broken, {}), false);
  assert.equal(roundMs('normal'), 3000);
  assert.equal(roundMs('inconnu'), 3000);
  assert.ok(roundMs('fast') < roundMs('normal') && roundMs('normal') < roundMs('slow'));
  assert.deepEqual(Object.keys(SPEEDS), ['fast', 'normal', 'slow']);
});

function winRate(player, rounds = 6000) {
  const hist = []; let robotWins = 0; let counted = 0;
  for (let i = 0; i < rounds; i += 1) {
    const robot = adaptiveMove(hist); // le robot ne voit que le passé
    const p = player(hist);
    const out = resolveRound({ mode: 'adaptive', playerMove: p, committedMove: robot }).outcome;
    if (out !== 'draw') { counted += 1; if (out === 'robot') robotWins += 1; }
    hist.push(p);
  }
  return robotWins / counted;
}

test('mode adaptatif : bat un joueur prévisible (> 60 %), reste équitable (autour de 50 %) contre un joueur aléatoire', () => {
  assert.ok(winRate(() => 'ROCK') > 0.6, 'joueur qui répète pierre');
  const r = winRate(() => randomMove());
  assert.ok(r > 0.45 && r < 0.55, 'joueur aléatoire : ' + r);
});

test('mode adaptatif : sans historique, tirage libre ; historique invalide toléré ; jamais de coup invalide', () => {
  for (const h of [[], ['ROCK'], ['ROCK', 'ROCK'], [null, 'X', 'ROCK'], undefined]) assert.ok(MOVES.includes(adaptiveMove(h)));
  const t = { ROCK: 0, PAPER: 0, SCISSORS: 0 };
  for (let i = 0; i < 6000; i += 1) t[adaptiveMove([])] += 1;
  for (const m of MOVES) assert.ok(t[m] / 6000 > 0.3 && t[m] / 6000 < 0.37);
});

test('mode mémorisé : adaptatif accepté, valeur inconnue = normal ; statistiques par mode', () => {
  const m = new Map(); const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  saveMode(st, 'adaptive'); assert.equal(loadMode(st), 'adaptive');
  saveMode(st, 'nimporte'); assert.equal(loadMode(st), 'normal');
  const s = updateStats(emptyStats(), { mode: 'adaptive', winner: 'player' });
  assert.deepEqual(s.adaptive, { played: 1, won: 1 });
});
