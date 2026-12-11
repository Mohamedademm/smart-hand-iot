// Réglages du broker privé (HiveMQ Cloud). Module pur : aucun secret dans le dépôt, tout est saisi dans la page.
// Hôte et identifiant : localStorage (ce navigateur). Mot de passe : sessionStorage (effacé à la fermeture de l'onglet).
// La CSP de la page n'autorise que wss://*.hivemq.cloud:8884, d'où la restriction de l'hôte.
export const HOST_KEY = 'smart-hand.broker.v1';
export const PASS_KEY = 'smart-hand.broker.pass.v1';
export const WSS_PORT = 8884;
const HOST_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*\.hivemq\.cloud$/;

export function validateBroker({ host, username, password } = {}) {
  const h = String(host ?? '').trim().toLowerCase();
  if (!HOST_RE.test(h) || h.length > 120) return { ok: false, error: 'L’hôte doit se terminer par .hivemq.cloud (copiez-le depuis la page « Cluster details » de HiveMQ Cloud, sans https:// ni port).' };
  const u = String(username ?? '').trim();
  if (u.length < 1 || u.length > 64 || /[\s\u0000-\u001f]/.test(u)) return { ok: false, error: 'L’identifiant est obligatoire (1 à 64 caractères, sans espace).' };
  const p = String(password ?? '');
  if (p.length < 1 || p.length > 128 || /[\u0000-\u001f]/.test(p)) return { ok: false, error: 'Le mot de passe est obligatoire (1 à 128 caractères).' };
  return { ok: true, value: { host: h, username: u, password: p } };
}

export function brokerConfig({ host, username, password }) {
  return { name: host, wsUrl: `wss://${host}:${WSS_PORT}/mqtt`, username, password, private: true };
}

export function loadBroker(local, session) {
  try {
    const saved = JSON.parse(local.getItem(HOST_KEY));
    const password = session.getItem(PASS_KEY);
    const v = validateBroker({ host: saved?.host, username: saved?.username, password });
    return v.ok ? v.value : null;
  } catch { return null; }
}

// Retourne true si l'hôte et l'identifiant sont enregistrés (le mot de passe va en sessionStorage uniquement).
export function saveBroker(local, session, input) {
  const v = validateBroker(input); if (!v.ok) return false;
  try {
    local.setItem(HOST_KEY, JSON.stringify({ host: v.value.host, username: v.value.username }));
    session.setItem(PASS_KEY, v.value.password);
    return true;
  } catch { return false; }
}

export function clearBroker(local, session) {
  try { local.removeItem(HOST_KEY); } catch { /* indisponible */ }
  try { session.removeItem(PASS_KEY); } catch { /* indisponible */ }
}
