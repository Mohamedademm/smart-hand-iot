// Qualité de la prise de vue : taille de la main, bords du cadre, lumière. Fonctions pures, testées dans tests/quality.test.mjs.
export const LIMITS = Object.freeze({ farBelow: 0.07, nearAbove: 0.4, edgeMargin: 0.015, dark: 0.16, bright: 0.93 });

const dist = (a, b, aspect) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);

/** Largeur de la paume (index_mcp 5 à pinky_mcp 17) en fraction de la largeur de l'image. */
export function palmWidthRatio(landmarks, aspect = 4 / 3) {
  if (!Array.isArray(landmarks) || landmarks.length < 21) return null;
  const w = dist(landmarks[5], landmarks[17], aspect) / aspect;
  return Number.isFinite(w) ? w : null;
}

/** Vrai si un point de la main touche le bord de l'image (main coupée). */
export function touchesEdge(landmarks, margin = LIMITS.edgeMargin) {
  if (!Array.isArray(landmarks)) return false;
  return landmarks.some((p) => p && (p.x < margin || p.x > 1 - margin || p.y < margin || p.y > 1 - margin));
}

/** Luminosité moyenne 0..1 d'un tableau RGBA (ImageData.data). */
export function meanLuma(rgba) {
  if (!rgba || rgba.length < 4) return null;
  let sum = 0; let n = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) { sum += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]; n += 1; }
  return n ? sum / n / 255 : null;
}

/**
 * Verdict de cadrage. Ordre de priorité : lumière, absence de main, bords, distance.
 * @returns {{ok:boolean, code:string, message:string}}
 */
export function assessFraming({ landmarks = null, luma = null, aspect = 4 / 3 } = {}) {
  if (luma !== null && luma < LIMITS.dark) return { ok: false, code: 'dark', message: 'Trop sombre : allumez une lumière devant vous.' };
  if (luma !== null && luma > LIMITS.bright) return { ok: false, code: 'bright', message: 'Trop lumineux : évitez le contre-jour.' };
  if (!landmarks) return { ok: false, code: 'no_hand', message: 'Je ne vois pas votre main : placez-la devant la caméra.' };
  const w = palmWidthRatio(landmarks, aspect);
  if (touchesEdge(landmarks)) return { ok: false, code: 'cut', message: 'Main coupée : reculez ou recentrez-la.' };
  if (w !== null && w < LIMITS.farBelow) return { ok: false, code: 'far', message: 'Main trop loin : rapprochez-la.' };
  if (w !== null && w > LIMITS.nearAbove) return { ok: false, code: 'near', message: 'Main trop près : reculez un peu.' };
  return { ok: true, code: 'ok', message: 'Cadrage correct.' };
}
