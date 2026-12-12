// Service worker : met en cache les fichiers de la page (hors ligne pour le jeu aux boutons).
// Il n'intercepte JAMAIS les autres origines (broker MQTT, CDN MediaPipe) : seules les requêtes GET du même site passent ici.
const VERSION = 'v1';
const CACHE = `smart-hand-${VERSION}`;
const FILES = [
  './', './index.html', './rps.html', './manifest.webmanifest', './assets/images/favicon.svg',
  './css/style.css', './css/rps.css',
  './js/accuracy.js', './js/app.js', './js/brokerSettings.js', './js/calibration.js', './js/camera.js', './js/config.js',
  './js/gestureRecognition.js', './js/handDetection.js', './js/handGraphic.js', './js/messages.js', './js/mqtt.js',
  './js/noTelemetry.js', './js/pwa.js', './js/quality.js', './js/rps/game.js', './js/rps/esp32.js', './js/rps/settings.js', './js/rps/robot.js', './js/rps/share.js', './js/rps/sound.js', './js/rpsApp.js', './js/stabilizer.js',
  './js/testPayloads.js', './js/timeline.js', './js/ui.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Réseau d'abord (version à jour), cache en secours hors ligne.
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request).then((hit) => hit ?? caches.match('./index.html'))));
});
