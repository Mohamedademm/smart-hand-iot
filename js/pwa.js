// Enregistre le service worker (installation et mode hors ligne). Silencieux si le navigateur ne le permet pas.
export function registerServiceWorker(nav = globalThis.navigator, loc = globalThis.location) {
  if (!nav?.serviceWorker || !loc || !(loc.protocol === 'https:' || loc.hostname === 'localhost' || loc.hostname === '127.0.0.1')) return false;
  nav.serviceWorker.register('sw.js').catch(() => { /* hors ligne indisponible : le site fonctionne quand même */ });
  return true;
}
registerServiceWorker();
