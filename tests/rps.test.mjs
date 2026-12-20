import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOVES, winner, moveFromCount, moveFromFingers, readMove, randomMove, commitMove, verifyCommit, impossibleMove,
  resolveRound, createMatch, emptyStats, updateStats, loadStats, saveStats, loadMode, saveMode,
} from '../web-app/js/rps/game.js';

test('les 9 combinaisons donnent le bon vainqueur', () => {
  const expected = {
    'ROCK-ROCK': 'draw', 'ROCK-PAPER': 'robot', 'ROCK-SCISSORS': 'player',
    'PAPER-ROCK': 'player', 'PAPER-PAPER': 'draw', 'PAPER-SCISSORS': 'robot',
    'SCISSORS-ROCK': 'robot', 'SCISSORS-PAPER': 'player', 'SCISSORS-SCISSORS': 'draw',
  };
  for (const p of MOVES) for (const r of MOVES) assert.equal(winner(p, r), expected[`${p}-${r}`], `${p} contre ${r}`);
  assert.throws(() => winner('LIZARD', 'ROCK'), RangeError);
});

test('doigts -> coup : 0 pierre, 2 ciseaux, 4 et 5 feuille, 1 et 3 non reconnus', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(moveFromCount), ['ROCK', null, 'SCISSORS', null, 'PAPER', 'PAPER']);
  assert.equal(moveFromCount(6), null);
  assert.equal(moveFromCount(undefined), null);
});

test('lecture d\'une fenêtre : majorité, minimum d\'images, ambiguïté refusée', () => {
  assert.deepEqual(readMove([0, 0, 0, 0, 0, 1, 2]), { move: 'ROCK', frames: 5, total: 7 });
  assert.equal(readMove([0, 0, 0]), null, 'moins de 4 images valides');
  assert.equal(readMove([1, 3, 1, 3, 1, 3]), null, 'aucun coup valide');
  assert.equal(readMove([0, 0, 0, 0, 5, 5, 5, 5]), null, 'égalité entre deux coups : on ne devine pas');
  assert.equal(readMove([5, 4, 5, 4, 5]).move, 'PAPER', '4 et 5 doigts comptent tous deux pour la feuille');
});

test('mode impossible : le robot ne perd jamais, sur chaque coup possible et 10 000 tirages', () => {
  for (const p of MOVES) assert.equal(resolveRound({ mode: 'impossible', playerMove: p }).outcome, 'robot');
  let robotWins = 0;
  for (let i = 0; i < 10000; i += 1) {
    const r = resolveRound({ mode: 'impossible', playerMove: randomMove() });
    if (r.outcome === 'robot') robotWins += 1;
  }
  assert.equal(robotWins, 10000);
  assert.equal(impossibleMove('ROCK'), 'PAPER');
  assert.equal(impossibleMove('PAPER'), 'SCISSORS');
  assert.equal(impossibleMove('SCISSORS'), 'ROCK');
  const forfeit = resolveRound({ mode: 'impossible', playerMove: null });
  assert.equal(forfeit.outcome, 'robot');
  assert.match(forfeit.reason, /forfait/);
});

test('mode normal : équilibré (chaque coup du robot entre 30 % et 37 %) et indépendant du joueur', () => {
  const tally = { ROCK: 0, PAPER: 0, SCISSORS: 0 }; const N = 30000;
  for (let i = 0; i < N; i += 1) tally[randomMove()] += 1;
  for (const m of MOVES) assert.ok(tally[m] / N > 0.3 && tally[m] / N < 0.37, `${m} : ${tally[m] / N}`);
  const out = { player: 0, robot: 0, draw: 0 };
  for (let i = 0; i < 9000; i += 1) out[resolveRound({ mode: 'normal', playerMove: 'ROCK', committedMove: randomMove() }).outcome] += 1;
  for (const k of Object.keys(out)) assert.ok(out[k] / 9000 > 0.3 && out[k] / 9000 < 0.37, `${k} : ${out[k] / 9000}`);
});

test('mode normal : geste illisible = manche non comptée', () => {
  const r = resolveRound({ mode: 'normal', playerMove: null, committedMove: 'ROCK' });
  assert.equal(r.outcome, 'void');
});

test('engagement vérifiable : empreinte correcte, et toute falsification est détectée', async () => {
  const c = await commitMove('PAPER');
  assert.match(c.hash, /^[0-9a-f]{64}$/);
  assert.equal(c.nonce.length, 32);
  assert.equal(await verifyCommit(c), true);
  assert.equal(await verifyCommit({ ...c, move: 'ROCK' }), false, 'coup changé après coup');
  assert.equal(await verifyCommit({ ...c, nonce: '0'.repeat(32) }), false);
  assert.equal(await verifyCommit({ ...c, hash: c.hash.replace(/^./, (x) => (x === 'a' ? 'b' : 'a')) }), false);
  assert.equal(await verifyCommit({ move: 'X', nonce: 'a', hash: 'b' }), false);
  const c2 = await commitMove('PAPER');
  assert.notEqual(c.hash, c2.hash, 'clé aléatoire différente à chaque manche');
  await assert.rejects(() => commitMove('LIZARD'), RangeError);
});

test('partie : premier à 3, égalités et manches nulles non comptées', () => {
  const m = createMatch({ target: 3 });
  m.record({ outcome: 'draw', robotMove: 'ROCK' }, 'ROCK');
  m.record({ outcome: 'void', robotMove: 'ROCK' }, null);
  assert.deepEqual([m.state.player, m.state.robot], [0, 0]);
  m.record({ outcome: 'player', robotMove: 'SCISSORS' }, 'ROCK');
  m.record({ outcome: 'robot', robotMove: 'PAPER' }, 'ROCK');
  m.record({ outcome: 'player', robotMove: 'SCISSORS' }, 'ROCK');
  assert.equal(m.state.over, false);
  const s = m.record({ outcome: 'player', robotMove: 'SCISSORS' }, 'ROCK');
  assert.equal(s.over, true);
  assert.equal(s.winner, 'player');
  assert.equal(s.rounds.length, 6);
  assert.throws(() => m.record({ outcome: 'robot', robotMove: 'PAPER' }, 'ROCK'), /terminée/);
});

test('statistiques : parties, victoires par mode, meilleure série', () => {
  let s = emptyStats();
  s = updateStats(s, { mode: 'normal', winner: 'player' });
  s = updateStats(s, { mode: 'normal', winner: 'player' });
  s = updateStats(s, { mode: 'impossible', winner: 'robot' });
  s = updateStats(s, { mode: 'normal', winner: 'player' });
  assert.deepEqual(s.normal, { played: 3, won: 3 });
  assert.deepEqual(s.impossible, { played: 1, won: 0 });
  assert.equal(s.bestStreak, 2);
  assert.equal(s.streak, 1);
});

test('stockage : valeurs corrompues ou stockage indisponible ne cassent rien', () => {
  const mem = new Map();
  const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.deepEqual(loadStats(store), emptyStats());
  store.setItem('smart-hand.rps.v1', '{pas du json');
  assert.deepEqual(loadStats(store), emptyStats());
  assert.equal(saveStats(store, updateStats(emptyStats(), { mode: 'normal', winner: 'player' })), true);
  assert.equal(loadStats(store).normal.won, 1);
  saveMode(store, 'impossible'); assert.equal(loadMode(store), 'impossible');
  store.setItem('smart-hand.rps.mode', 'n\'importe quoi'); assert.equal(loadMode(store), 'normal');
  const broken = { getItem() { throw new Error('bloqué'); }, setItem() { throw new Error('bloqué'); } };
  assert.deepEqual(loadStats(broken), emptyStats());
  assert.equal(saveStats(broken, emptyStats()), false);
  assert.equal(loadMode(broken), 'normal');
});

test('doigts sans le pouce : 16 combinaisons, le pouce ne change rien', () => {
  const expected = (i, m, r, p) => {
    const n = i + m + r + p;
    if (n === 0) return 'ROCK';
    if (i && m && !r && !p) return 'SCISSORS';
    if (n >= 3) return 'PAPER';
    return null;
  };
  const seen = { ROCK: 0, PAPER: 0, SCISSORS: 0, none: 0 };
  for (let b = 0; b < 16; b += 1) {
    const [i, m, r, p] = [b & 1, (b >> 1) & 1, (b >> 2) & 1, (b >> 3) & 1].map(Boolean);
    for (const thumb of [true, false]) {
      const got = moveFromFingers({ thumb, index: i, middle: m, ring: r, pinky: p });
      assert.equal(got, expected(+i, +m, +r, +p), JSON.stringify({ i, m, r, p }));
      if (thumb) seen[got ?? 'none'] += 1;
    }
  }
  assert.deepEqual(seen, { ROCK: 1, SCISSORS: 1, PAPER: 5, none: 9 });
  assert.equal(moveFromFingers(null), null);
  assert.equal(readMove(['ROCK', 'ROCK', 'ROCK', 'ROCK', null]).move, 'ROCK', 'readMove accepte aussi des coups déjà lus');
});

import { sanitizeStats } from '../web-app/js/rps/game.js';
test('D3 : les statistiques lues du stockage sont validées champ par champ', () => {
  assert.deepEqual(sanitizeStats(null), emptyStats());
  const dirty = sanitizeStats({ normal: { played: 'x', won: {} }, adaptive: { played: 3, won: 9 }, impossible: [1], streak: -4, bestStreak: 1.5 });
  assert.deepEqual(dirty, { normal: { played: 0, won: 0 }, adaptive: { played: 3, won: 3 }, impossible: { played: 0, won: 0 }, bestStreak: 0, streak: 0 });
  const st = { getItem: () => JSON.stringify({ normal: { played: 'x', won: '1' }, streak: {} }) };
  for (const v of [loadStats(st).normal.played, loadStats(st).streak]) assert.equal(typeof v, 'number');
  assert.equal(sanitizeStats({ normal: { played: 4, won: 2 }, streak: 3, bestStreak: 1 }).bestStreak, 3);
});
