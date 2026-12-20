// Réglages du jeu : vitesse du décompte et nombre de points pour gagner. Bornés, mémorisés, tolérants à un stockage corrompu.
export const SPEEDS = Object.freeze({ fast: 500, normal: 700, slow: 1000 }); // durée d'un chiffre du décompte (ms)
export const TARGETS = Object.freeze([3, 5, 7]);
const KEY = 'smart-hand.rps.settings';
export const DEFAULTS = Object.freeze({ speed: 'normal', target: 3 });

export function sanitize(v) {
  const o = v && typeof v === 'object' ? v : {};
  return {
    speed: Object.hasOwn(SPEEDS, o.speed) ? o.speed : DEFAULTS.speed,
    target: TARGETS.includes(o.target) ? o.target : DEFAULTS.target,
  };
}
export function loadSettings(store) { try { return sanitize(JSON.parse(store.getItem(KEY))); } catch { return { ...DEFAULTS }; } }
export function saveSettings(store, s) { try { store.setItem(KEY, JSON.stringify(sanitize(s))); return true; } catch { return false; } }
/** Durée totale d'une manche automatique (3 chiffres + fenêtre de lecture de 900 ms). */
export const roundMs = (speed) => 3 * (SPEEDS[speed] ?? SPEEDS.normal) + 900;
