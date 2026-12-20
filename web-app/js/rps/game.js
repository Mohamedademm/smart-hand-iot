// Pierre-Feuille-Ciseaux : logique pure (aucun accès au DOM), testée dans tests/rps.test.mjs.
// Mode normal : le robot s'engage avant le joueur (empreinte SHA-256 vérifiable). Mode impossible : il joue après le joueur.

export const MOVES = Object.freeze(['ROCK', 'PAPER', 'SCISSORS']);
export const MOVE_LABEL = Object.freeze({ ROCK: 'Pierre', PAPER: 'Feuille', SCISSORS: 'Ciseaux' });
export const MODES = Object.freeze({ normal: 'Mode normal', adaptive: 'Mode adaptatif', impossible: 'Mode impossible' });

const BEATS = Object.freeze({ ROCK: 'SCISSORS', PAPER: 'ROCK', SCISSORS: 'PAPER' }); // clé bat valeur
const COUNTER = Object.freeze({ ROCK: 'PAPER', PAPER: 'SCISSORS', SCISSORS: 'ROCK' }); // coup qui bat la clé

export const isMove = (m) => MOVES.includes(m);

/** 'player' | 'robot' | 'draw'. Lève une erreur si un coup est invalide. */
export function winner(player, robot) {
  if (!isMove(player) || !isMove(robot)) throw new RangeError('coup invalide');
  if (player === robot) return 'draw';
  return BEATS[player] === robot ? 'player' : 'robot';
}

/** Nombre de doigts levés -> coup : 0 = pierre, 2 = ciseaux, 4 ou 5 = feuille, sinon null. */
export function moveFromCount(count) {
  if (count === 0) return 'ROCK';
  if (count === 2) return 'SCISSORS';
  if (count === 4 || count === 5) return 'PAPER';
  return null;
}

/**
 * Coup d'après les doigts levés, SANS le pouce (souvent mal lu) : aucun doigt = pierre ; index + majeur seuls = ciseaux ;
 * au moins trois des quatre autres doigts = feuille ; tout le reste (un seul doigt, deux doigts non voisins…) = illisible.
 */
export function moveFromFingers(f) {
  if (!f || typeof f !== 'object') return null;
  const { index, middle, ring, pinky } = f;
  const up = [index, middle, ring, pinky].filter(Boolean).length;
  if (up === 0) return 'ROCK';
  if (index && middle && !ring && !pinky) return 'SCISSORS';
  if (up >= 3) return 'PAPER';
  return null;
}

/** Coup retenu sur une fenêtre d'images (nombres de doigts, ou coups déjà lus) : le plus fréquent parmi les coups valides, avec au moins `minFrames` images. */
export function readMove(counts, { minFrames = 4 } = {}) {
  const tally = { ROCK: 0, PAPER: 0, SCISSORS: 0 };
  for (const c of counts) { const m = isMove(c) ? c : moveFromCount(c); if (m) tally[m] += 1; }
  const best = MOVES.reduce((a, b) => (tally[b] > tally[a] ? b : a));
  if (tally[best] < minFrames) return null;
  const ties = MOVES.filter((m) => tally[m] === tally[best]);
  if (ties.length > 1) return null; // lecture ambiguë : on ne devine pas
  return { move: best, frames: tally[best], total: counts.length };
}

// ---- hasard et engagement vérifiable --------------------------------------------------
export function randomInt(n, rng = globalThis.crypto) {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do { rng.getRandomValues(buf); } while (buf[0] >= limit);
  return buf[0] % n;
}
export const randomMove = (rng) => MOVES[randomInt(3, rng)];

const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
async function sha256(text, subtle) { return hex(new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(text)))); }

/** Le robot choisit son coup et publie l'empreinte avant de voir celui du joueur. */
export async function commitMove(move, { rng = globalThis.crypto, subtle = globalThis.crypto.subtle } = {}) {
  if (!isMove(move)) throw new RangeError('coup invalide');
  const bytes = new Uint8Array(16); rng.getRandomValues(bytes);
  const nonce = hex(bytes);
  return { move, nonce, hash: await sha256(`${move}:${nonce}`, subtle) };
}
export async function verifyCommit({ move, nonce, hash }, { subtle = globalThis.crypto.subtle } = {}) {
  if (!isMove(move) || typeof nonce !== 'string' || typeof hash !== 'string') return false;
  return (await sha256(`${move}:${nonce}`, subtle)) === hash;
}

// ---- mode adaptatif : le robot apprend vos habitudes (jamais votre coup en cours) ----------
/**
 * Coup du robot d'après l'HISTORIQUE des coups passés du joueur : s'il en a au moins 3, il joue le coup qui bat votre coup
 * le plus fréquent avec une probabilité de 0,6, sinon il tire au hasard. Il est engagé (empreinte) avant votre coup : il ne triche pas.
 */
export function adaptiveMove(history, rng = globalThis.crypto) {
  const past = (history ?? []).filter(isMove);
  if (past.length < 3 || randomInt(100, rng) >= 60) return randomMove(rng);
  const tally = { ROCK: 0, PAPER: 0, SCISSORS: 0 };
  for (const m of past) tally[m] += 1;
  const top = MOVES.reduce((a, b) => (tally[b] > tally[a] ? b : a));
  const tied = MOVES.filter((m) => tally[m] === tally[top]);
  return tied.length > 1 ? randomMove(rng) : COUNTER[top];
}

// ---- le robot -------------------------------------------------------------------------
/** Mode impossible : coup qui bat celui du joueur ; coup illisible = forfait. */
export const impossibleMove = (playerMove) => (isMove(playerMove) ? COUNTER[playerMove] : null);

/**
 * Résout une manche.
 * @returns {{outcome:'player'|'robot'|'draw'|'void', robotMove:string|null, reason:string}}
 * `void` : manche non comptée (geste illisible en mode normal).
 */
export function resolveRound({ mode, playerMove, committedMove }) {
  if (mode === 'impossible') {
    if (!isMove(playerMove)) return { outcome: 'robot', robotMove: null, reason: 'forfait : geste illisible' };
    const robotMove = impossibleMove(playerMove);
    return { outcome: winner(playerMove, robotMove), robotMove, reason: 'le robot a joué après vous' };
  }
  if (!isMove(playerMove)) return { outcome: 'void', robotMove: committedMove ?? null, reason: 'geste illisible : manche rejouée' };
  const outcome = winner(playerMove, committedMove);
  return { outcome, robotMove: committedMove, reason: outcome === 'draw' ? 'égalité : manche rejouée' : '' };
}

// ---- partie ---------------------------------------------------------------------------
export function createMatch({ target = 3 } = {}) {
  const s = { target, player: 0, robot: 0, rounds: [], over: false, winner: null };
  return {
    get state() { return { ...s, rounds: [...s.rounds] }; },
    record(result, playerMove) {
      if (s.over) throw new Error('partie terminée');
      if (result.outcome === 'void' || result.outcome === 'draw') {
        s.rounds.push({ playerMove: playerMove ?? null, robotMove: result.robotMove, outcome: result.outcome, counted: false });
        return this.state;
      }
      s[result.outcome] += 1;
      s.rounds.push({ playerMove: playerMove ?? null, robotMove: result.robotMove, outcome: result.outcome, counted: true });
      if (s[result.outcome] >= target) { s.over = true; s.winner = result.outcome; }
      return this.state;
    },
  };
}

// ---- statistiques locales -------------------------------------------------------------
export const emptyStats = () => ({ normal: { played: 0, won: 0 }, adaptive: { played: 0, won: 0 }, impossible: { played: 0, won: 0 }, bestStreak: 0, streak: 0 });

export function updateStats(stats, { mode, winner: w }) {
  const s = { ...emptyStats(), ...stats, normal: { ...emptyStats().normal, ...stats?.normal }, adaptive: { ...emptyStats().adaptive, ...stats?.adaptive }, impossible: { ...emptyStats().impossible, ...stats?.impossible } };
  if (!s[mode]) return s;
  s[mode].played += 1;
  if (w === 'player') { s[mode].won += 1; s.streak += 1; s.bestStreak = Math.max(s.bestStreak, s.streak); } else s.streak = 0;
  return s;
}

const cnt = (v) => (Number.isInteger(v) && v >= 0 && v <= 1e6 ? v : 0);
/** Reprend des statistiques lues du stockage : seuls des entiers positifs bornés sont acceptés, tout le reste est remis à 0. */
export function sanitizeStats(v) {
  const base = emptyStats();
  if (!v || typeof v !== 'object') return base;
  for (const m of ['normal', 'adaptive', 'impossible']) {
    const played = cnt(v[m]?.played); const won = Math.min(cnt(v[m]?.won), played);
    base[m] = { played, won };
  }
  base.streak = cnt(v.streak); base.bestStreak = Math.max(cnt(v.bestStreak), base.streak);
  return base;
}
const KEY = 'smart-hand.rps.v1';
export function loadStats(store) {
  try { const v = JSON.parse(store.getItem(KEY)); return sanitizeStats(v); } catch { return emptyStats(); }
}
export function saveStats(store, stats) { try { store.setItem(KEY, JSON.stringify(stats)); return true; } catch { return false; } }
export function loadMode(store) { try { const m = store.getItem('smart-hand.rps.mode'); return m === 'impossible' || m === 'adaptive' ? m : 'normal'; } catch { return 'normal'; } }
export function saveMode(store, mode) { try { store.setItem('smart-hand.rps.mode', mode === 'impossible' || mode === 'adaptive' ? mode : 'normal'); } catch { /* stockage indisponible */ } }
