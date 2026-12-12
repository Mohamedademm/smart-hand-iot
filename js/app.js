// Orchestration : caméra -> MediaPipe -> comptage des doigts -> filtre temporel -> interface + MQTT.
import './noTelemetry.js';
import './pwa.js';
import { CONFIG, GESTURES, topicsFor } from './config.js';
import { createUi } from './ui.js';
import { createCamera } from './camera.js';
import { createHandDetector } from './handDetection.js';
import { analyzeHand, toIsotropic, POSES } from './gestureRecognition.js';
import { GestureStabilizer } from './stabilizer.js';
import { createMqttLink } from './mqtt.js';
import { BAD_PAYLOADS } from './testPayloads.js';
import { loadBroker, saveBroker, clearBroker, brokerConfig } from './brokerSettings.js';
import { createTimeline, stepPath } from './timeline.js';
import { createAccuracyTest, formatReport } from './accuracy.js';
import { createCalibrator, loadCalibration, saveCalibration, clearCalibration } from './calibration.js';

const params = new URLSearchParams(location.search);
const room = CONFIG.roomPattern.test(params.get('room') ?? '') ? params.get('room') : CONFIG.room;
const debug = params.has('debug');
const topics = topicsFor(room);
const sessionStore = (() => { try { return window.sessionStorage; } catch { return null; } })();
const localStore = (() => { try { return window.localStorage; } catch { return null; } })();
const savedBroker = localStore && sessionStore ? loadBroker(localStore, sessionStore) : null;
const broker = savedBroker ? brokerConfig(savedBroker) : { name: CONFIG.broker.name, wsUrl: CONFIG.broker.wsUrl, private: false };

const ui = createUi(document);
const video = ui.getVideoElement();
const stab = new GestureStabilizer();
const detector = createHandDetector();
const store = (() => { try { return window.localStorage; } catch { return null; } })();
let thresholds = store ? loadCalibration(store) : null;
const calibrator = createCalibrator();
const accTest = createAccuracyTest();
const busy = () => calibrator.active || accTest.active;
let lastFps = null;
const timeline = createTimeline();
const redrawTimeline = () => { const now = Date.now(); const pts = timeline.points(now); ui.setTimeline(stepPath(pts, now, timeline.windowMs), pts.length > 0); };
let cameraActive = false;
let debugOpen = false;
let running = false;
let lastAnalysis = null;
let lastStatusAt = 0;
let frames = 0;
let fpsT = performance.now();
let refreshTimer = null;
let lastApplied = '';

ui.setBroker({ private: broker.private, host: savedBroker?.host, username: savedBroker?.username });
ui.setConfig({ room, broker: broker.name, topicGesture: topics.gesture, topicStatus: topics.status });
ui.setGesture(null);
ui.setDetection({ handPresent: false });
ui.setDevice({ state: 'unknown' });

const camera = createCamera({ videoEl: video, onState: (s) => { ui.setCamera(s); cameraActive = s.state === 'active'; if (!cameraActive) { cancelCalibration(); cancelAccuracy(); } ui.setCalibration({ canStart: cameraActive }); ui.setAccuracy({ canStart: cameraActive }); if (s.state !== 'active') stopLoop(); } });
ui.setCamera({ state: 'idle' });

// ---- MQTT ----
const hist = (label, kind = 'info', count) => ui.addHistory({ time: new Date(), label, kind, count });
const link = window.mqtt
  ? createMqttLink({
    mqtt: window.mqtt, room, url: broker.wsUrl, username: broker.username, password: broker.password,
    onState: (s) => { ui.setMqtt(s); if (s.state === 'connected') { hist('MQTT connecté'); publishCurrent(); } else if (s.state === 'failed') hist('MQTT : connexion impossible', 'error'); },
    onStatus: onDeviceStatus,
    onLog: (m) => { if (debug) console.debug('[mqtt]', m); },
  })
  : null;
if (!link) { ui.setMqtt({ state: 'failed', message: 'La bibliothèque MQTT.js n’a pas pu être chargée (réseau ou bloqueur de contenu).' }); ui.showError('MQTT.js n’a pas pu être chargé : les gestes ne seront pas transmis à l’ESP32.'); }

function onDeviceStatus(res) {
  if (!res.ok) return;
  const v = res.value;
  lastStatusAt = Date.now();
  ui.setDevice({ state: v.state, leds: v.leds, fingers: v.fingers, gesture: v.gesture, ack: v.ack, rejected: v.rejected, rssi: v.rssi, reason: v.reason });
  if (v.event === 'rejected') hist(`L’ESP32 a refusé un message (${v.reason ?? 'inconnu'})`, 'error');
  else if (v.event === 'applied' && v.leds) {
    const key = `${v.gesture}|${v.leds.join('')}`;
    if (key !== lastApplied) { lastApplied = key; hist(`ESP32 : LED ${v.leds.join('')} pour ${v.gesture}`, 'info', v.fingers ?? undefined); }
  }
  else if (v.event === 'boot') hist('ESP32 en ligne', 'info');
  else if (v.state === 'offline') hist('ESP32 hors ligne', 'hand-lost');
}
setInterval(() => { // 3 battements manqués -> hors ligne
  if (lastStatusAt && Date.now() - lastStatusAt > CONFIG.mqtt.statusTimeoutMs) { lastStatusAt = 0; ui.setDevice({ state: 'offline' }); hist('ESP32 : plus de nouvelles', 'hand-lost'); }
}, 5000);

let loopGen = 0;
let lastFrameAt = 0;
let stablePose = null; // pose du geste stable (pouce levé, victoire), envoyée à l'ESP32
// Ne republie que si une image a été analysée récemment (onglet masqué ou flux figé : rien n'est envoyé).
function publishCurrent() { if (link && !busy() && stab.present && stab.stable !== null && performance.now() - lastFrameAt < 500) link.publishGesture(stab.stable, { pose: stablePose }); }
function startRefresh() { clearInterval(refreshTimer); refreshTimer = setInterval(publishCurrent, CONFIG.mqtt.refreshMs); }

// ---- Calibrage guidé ----
const CALIB_TEXT = { open: 'Étape 1/2 : montrez la main grande ouverte, doigts écartés, face à la caméra.', fist: 'Étape 2/2 : fermez le poing et gardez-le face à la caméra.' };
function describeCalibration() { return thresholds ? 'Calibrage personnalisé actif (enregistré dans ce navigateur).' : 'Réglages par défaut actifs. Lancez le calibrage pour les adapter à votre main.'; }
function cancelCalibration() { if (calibrator.active) { calibrator.cancel(); ui.setCalibration({ message: 'Calibrage annulé. ' + describeCalibration(), progress: null, active: false }); } }
function stepCalibration(analysis) {
  const v = calibrator.add(analysis?.metrics ?? null);
  if (v.done) {
    if (v.result.ok) {
      thresholds = v.result.thresholds; if (store) saveCalibration(store, thresholds);
      stab.reset(); hist('Calibrage terminé', 'info');
      ui.setCalibration({ message: 'Calibrage terminé. ' + describeCalibration(), progress: null, active: false, saved: true });
    } else { hist('Calibrage refusé', 'error'); ui.setCalibration({ message: v.result.reason + ' Relancez le calibrage.', progress: null, active: false }); }
    return;
  }
  ui.setCalibration({ message: (v.settling ? 'Prenez la pose… ' : 'Mesure en cours… ') + CALIB_TEXT[v.phase], progress: v.progress });
}
ui.setCalibration({ message: describeCalibration(), saved: !!thresholds });

const poseLabel = (g, analysis) => (analysis?.count === g.count && analysis.pose ? `${POSES[analysis.pose]} (${g.label.toLowerCase()})` : g.label);

// ---- Test de précision guidé (L3) ----
function cancelAccuracy() { if (accTest.active) { accTest.cancel(); ui.setAccuracy({ message: 'Test annulé.', progress: null, active: false }); } }
function stepAccuracy(count) {
  const v = accTest.add(count, performance.now());
  if (v.done) {
    const report = formatReport(v.summary, { fps: lastFps, calibrated: !!thresholds });
    hist(`Test de précision : ${Math.round(v.summary.overall * 100)} %`, 'info'); stab.reset();
    ui.setAccuracy({ message: 'Test terminé. Copiez le résultat ci-dessous et envoyez-le.', progress: null, active: false, report });
    return;
  }
  const g = GESTURES[v.target];
  const what = v.target === 0 ? 'le poing fermé' : v.target === 5 ? 'la main grande ouverte' : `${v.target} doigt${v.target > 1 ? 's' : ''} levé${v.target > 1 ? 's' : ''}`;
  ui.setAccuracy({ message: `Essai ${v.index + 1}/${v.total} : montrez ${what} (${g.label.toLowerCase()}). ${v.settling ? 'Prenez la pose…' : 'Mesure en cours…'}`, progress: v.progress, active: true });
}
ui.on('acc:start', () => {
  if (!cameraActive || busy()) return;
  accTest.start(performance.now()); stab.reset(); hist('Test de précision démarré');
  ui.setAccuracy({ message: 'Préparez-vous…', progress: 0, active: true, report: null });
});
ui.on('acc:cancel', cancelAccuracy);

// ---- Boucle de détection ----
function frame(gen) {
  if (!running || gen !== loopGen) return;
  schedule(gen);
  if (video.readyState < 2 || detector.state !== 'ready') return;
  lastFrameAt = performance.now();
  const res = detector.detect(video, performance.now());
  let count = null; let analysis = null;
  if (res.detected) {
    try {
      const pts = res.worldLandmarks ?? toIsotropic(res.landmarks, video.videoWidth, video.videoHeight);
      analysis = analyzeHand(pts, thresholds ?? {}); count = analysis.count;
    } catch (e) { if (debug) console.debug('[analyse]', e.message); }
  }
  lastAnalysis = analysis;
  if (calibrator.active) stepCalibration(analysis);
  if (accTest.active) stepAccuracy(analysis?.count ?? null);
  const r = stab.update({ detected: count !== null, count: count ?? undefined });
  ui.drawOverlay(res.detected ? { landmarks: res.landmarks } : null);
  ui.setDetection({ handPresent: r.handPresent });
  stablePose = analysis && r.stableCount === analysis.count ? analysis.pose : null;
  if (r.event === 'found') hist('Main détectée', 'hand-found');
  if (r.event === 'lost') { ui.setGesture(null); hist('Aucune main détectée', 'hand-lost'); }
  if (r.event === 'gesture') {
    const g = GESTURES[r.stableCount];
    ui.setGesture({ count: g.count, id: g.id, label: poseLabel(g, analysis), fingers: analysis.fingers });
    hist(poseLabel(g, analysis), 'gesture', g.count);
    if (!busy()) { timeline.record(g.count, Date.now()); redrawTimeline(); }
    if (link && !busy()) link.publishGesture(g.count, { pose: stablePose });
  } else if (analysis && r.stableCount === analysis.count) {
    const g = GESTURES[r.stableCount];
    ui.setGesture({ count: g.count, id: g.id, label: poseLabel(g, analysis), fingers: analysis.fingers });
  }
  if (debugOpen) ui.setDebugMetrics(analysis?.metrics ?? null);
  frames += 1;
  const now = performance.now();
  if (now - fpsT >= 1000) { lastFps = (frames * 1000) / (now - fpsT); ui.setFps(lastFps); redrawTimeline(); frames = 0; fpsT = now; }
}
function schedule(gen) { const f = () => frame(gen); if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(f); else requestAnimationFrame(f); }
function startLoop() { if (running) return; running = true; loopGen += 1; stab.reset(); startRefresh(); schedule(loopGen); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { stab.reset(); ui.setGesture(null); ui.setDetection({ handPresent: false }); } });
function stopLoop() {
  if (!running && !refreshTimer) return;
  running = false; loopGen += 1; clearInterval(refreshTimer); refreshTimer = null; stab.reset();
  ui.drawOverlay(null); ui.setGesture(null); ui.setDetection({ handPresent: false }); ui.setFps(null); ui.setDebugMetrics(null);
}

async function startCamera(deviceId) {
  const ok = await camera.start({ deviceId });
  if (!ok) return;
  hist('Caméra démarrée');
  ui.setCameraDevices(await camera.listDevices(), deviceId);
  if (detector.state !== 'ready') {
    ui.setModel({ state: 'loading' });
    try { await detector.init(); ui.setModel({ state: 'ready' }); }
    catch (e) { ui.setModel({ state: 'error', message: e.message }); ui.showError('Le modèle de détection de la main n’a pas pu être chargé (réseau ?). Rechargez la page.'); camera.stop(); return; }
  }
  ui.clearError();
  startLoop();
  if (link && ['idle', 'disconnected'].includes(link.state)) link.connect();
}

ui.on('camera:start', ({ deviceId } = {}) => startCamera(deviceId));
ui.on('camera:stop', () => { camera.stop(); hist('Caméra arrêtée'); });
ui.on('camera:switch', async ({ deviceId } = {}) => { if (camera.state === 'active') { camera.stop(); await startCamera(deviceId); } });
ui.on('calib:start', () => {
  if (!cameraActive || busy()) return;
  calibrator.start(); stab.reset(); hist('Calibrage démarré');
  ui.setCalibration({ message: CALIB_TEXT.open, progress: 0, active: true });
});
ui.on('calib:reset', () => {
  thresholds = null; if (store) clearCalibration(store); stab.reset(); hist('Réglages par défaut rétablis');
  ui.setCalibration({ message: describeCalibration(), saved: false });
});
ui.on('broker:save', (v) => { if (localStore && sessionStore && saveBroker(localStore, sessionStore, v)) location.reload(); else ui.showError('Le navigateur refuse d’enregistrer les réglages du broker (stockage bloqué).'); });
ui.on('broker:reset', () => { if (localStore && sessionStore) clearBroker(localStore, sessionStore); location.reload(); });
ui.on('mqtt:toggle', () => { if (!link) return; if (['connecting', 'connected', 'reconnecting'].includes(link.state)) { link.disconnect(); hist('MQTT coupé'); } else link.connect(); });
ui.on('mqtt:retry', () => link?.retry());
ui.on('room:change', ({ room: r }) => { location.search = `?room=${r}${debug ? '&debug=1' : ''}`; });
ui.on('test:publish', ({ count }) => { const ok = link?.publishGesture(count); hist(ok ? `Test : geste ${count} publié` : 'Test : MQTT non connecté', ok ? 'info' : 'error', count); });
ui.on('test:invalid', ({ name }) => { const ok = BAD_PAYLOADS[name] !== undefined && link?.publishRaw(BAD_PAYLOADS[name]); hist(ok ? `Test : message invalide « ${name} » publié` : 'Test : MQTT non connecté', ok ? 'info' : 'error'); });
ui.on('debug:toggle', ({ open }) => { debugOpen = open; if (!open) ui.setDebugMetrics(null); });
window.addEventListener('pagehide', () => camera.stop());

if (debug) window.__smartHand = { ui, camera, detector, stab, link, get lastAnalysis() { return lastAnalysis; } };
