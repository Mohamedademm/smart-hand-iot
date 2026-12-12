// Fin de partie partageable : résumé texte, carte image (canvas) et classement local des meilleures séries.
// Tout reste dans le navigateur : rien n'est envoyé nulle part.

export const BOARD_KEY = 'smart-hand.rps.board';
export const BOARD_MAX = 10;
const MODE_NAMES = Object.freeze({ normal: 'normal', adaptive: 'adaptatif', impossible: 'impossible' });
const modeName = (m) => MODE_NAMES[m] ?? MODE_NAMES.normal;
const int = (v, max = 99) => (Number.isInteger(v) && v >= 0 ? Math.min(v, max) : 0);

/** Résumé en une ou deux lignes, prêt à coller dans un message. Ne contient aucune donnée personnelle. */
export function summaryText({ mode, winner, score, streak = 0 } = {}) {
  const [p, r] = Array.isArray(score) ? [int(score[0]), int(score[1])] : [0, 0];
  const won = winner === 'player';
  const head = won
    ? `J’ai battu le robot ${p} à ${r} en mode ${modeName(mode)} !`
    : `Le robot m’a battu ${r} à ${p} en mode ${modeName(mode)}.`;
  const tail = won && int(streak) >= 2 ? ` ${int(streak)} victoires d’affilée.` : '';
  return `${head}${tail} Pierre-Feuille-Ciseaux · Smart Hand`;
}

/** Dessine la carte de partage 600 x 315 sur un contexte 2D (couleurs fixes : l'image doit être lisible hors du site). */
export function drawShareCard(ctx, { mode, winner, score, streak = 0 } = {}) {
  const W = 600; const H = 315; const won = winner === 'player';
  const [p, r] = Array.isArray(score) ? [int(score[0]), int(score[1])] : [0, 0];
  ctx.fillStyle = '#0f1b2d'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = won ? '#1f7a4d' : '#a3322b'; ctx.fillRect(0, 0, W, 10);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff'; ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillText(won ? 'Partie gagnée !' : 'Partie perdue', W / 2, 80);
  ctx.font = '700 96px system-ui, sans-serif';
  ctx.fillText(`${p} – ${r}`, W / 2, 190);
  ctx.fillStyle = '#c7d2e3'; ctx.font = '400 22px system-ui, sans-serif';
  ctx.fillText(`Mode ${modeName(mode)}${won && int(streak) >= 2 ? ` · série de ${int(streak)}` : ''}`, W / 2, 236);
  ctx.font = '400 18px system-ui, sans-serif';
  ctx.fillText('Pierre-Feuille-Ciseaux · Smart Hand', W / 2, 286);
}

/** Lit le classement ; tolère un stockage absent, illisible ou modifié à la main. */
export function loadBoard(store) {
  let raw;
  try { raw = JSON.parse(store?.getItem(BOARD_KEY) ?? '[]'); } catch { return []; }
  if (!Array.isArray(raw)) return [];
  const rows = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object' || !(e.mode in MODE_NAMES)) continue;
    const streak = int(e.streak); const at = Number.isFinite(e.at) ? e.at : 0;
    if (streak < 1) continue;
    rows.push({ mode: e.mode, streak, margin: int(e.margin), at });
  }
  return rank(rows);
}

const rank = (rows) => rows
  .sort((a, b) => b.streak - a.streak || b.margin - a.margin || a.at - b.at)
  .slice(0, BOARD_MAX);

/** Ajoute une victoire de partie (série en cours et écart de score) et renvoie le classement trié, plafonné à 10. */
export function addToBoard(board, { mode, streak, score, at = Date.now() }) {
  if (!(mode in MODE_NAMES) || int(streak) < 1) return rank([...board]);
  const margin = Array.isArray(score) ? Math.max(0, int(score[0]) - int(score[1])) : 0;
  return rank([...board, { mode, streak: int(streak), margin, at: Number.isFinite(at) ? at : 0 }]);
}

export function saveBoard(store, board) {
  try { store.setItem(BOARD_KEY, JSON.stringify(rank([...board]))); } catch { /* stockage plein ou interdit : le classement reste en mémoire */ }
}

export const boardLine = (e, i) => `${i + 1}. Série de ${e.streak} · mode ${modeName(e.mode)}`;
