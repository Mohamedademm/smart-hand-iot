// Personnalité du robot : répliques variées (jamais deux fois la même d'affilée), délai de réflexion borné, regard qui suit la main.
// Module pur : aucune dépendance au DOM, donc testable.

export const THINK_MIN_MS = 300;
export const THINK_MAX_MS = 800;
export const EYE_MAX = 4; // décalage maximal de la pupille, en unités du dessin SVG

/** Répliques par situation. Le mode « impossible » a un ton plus insolent. */
export const LINES = Object.freeze({
  ready: ['Prêt quand vous l’êtes.', 'Quand vous voulez.', 'Je vous attends.'],
  committed: ['J’ai choisi. L’empreinte est affichée.', 'Mon coup est verrouillé.', 'C’est décidé, je ne changerai plus.'],
  cheat: ['Montrez votre coup, je m’adapte…', 'Je regarde d’abord, je joue ensuite.', 'Allez-y, je vous observe.'],
  playerWins: ['Bien joué… cette fois.', 'Beau coup, je m’incline.', 'Vous m’avez eu.'],
  robotWins: ['Un point pour moi.', 'Et un de plus pour la machine.', 'Je prends celle-là.'],
  robotWinsCheat: ['Je l’avais dit.', 'Trop facile.', 'Personne ne gagne ici.'],
  draw: ['On recommence.', 'Même idée que moi : on rejoue.', 'Égalité, encore une.'],
  matchWon: ['Partie à moi. Revanche ?', 'Victoire de la machine.', 'Je garde le titre.'],
  matchLost: ['Bravo, partie à vous.', 'Vous avez gagné la partie. Respect.', 'Je demande une revanche.'],
});

/**
 * Choisit une réplique de la situation `kind` différente de `last` (si au moins deux existent).
 * `rng` renvoie un réel dans [0,1[ ; par défaut, crypto.
 */
export function pickLine(kind, last = null, rng = defaultRng) {
  const pool = LINES[kind];
  if (!pool) throw new RangeError(`situation inconnue : ${kind}`);
  const choices = pool.length > 1 ? pool.filter((l) => l !== last) : pool;
  return choices[Math.min(choices.length - 1, Math.floor(rng() * choices.length))];
}

function defaultRng() {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0] / 4294967296;
}

/** Délai de réflexion en ms, toujours dans [THINK_MIN_MS, THINK_MAX_MS]. */
export function thinkDelay(rng = defaultRng) {
  const r = Number(rng());
  const x = Number.isFinite(r) ? Math.min(Math.max(r, 0), 1) : 0;
  return Math.round(THINK_MIN_MS + x * (THINK_MAX_MS - THINK_MIN_MS));
}

/**
 * Décalage des pupilles pour regarder une main au point (x, y) de l'image (0..1, vidéo affichée en miroir).
 * Sans main (valeurs absentes ou invalides), les yeux reviennent au centre.
 */
export function eyeOffset(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { dx: 0, dy: 0 };
  const clamp = (v) => Math.min(1, Math.max(-1, v));
  const round = (v) => Math.round(v * 100) / 100;
  return { dx: round(clamp((x - 0.5) * 2) * EYE_MAX), dy: round(clamp((y - 0.5) * 2) * EYE_MAX) };
}
