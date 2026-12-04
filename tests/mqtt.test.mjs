import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createMqttLink } from '../web-app/js/mqtt.js';
import { mapCameraError, createCamera } from '../web-app/js/camera.js';
import { createHandDetector } from '../web-app/js/handDetection.js';
import { validateGestureMessage } from '../web-app/js/messages.js';

function fake() {
  const made = [];
  const lib = { connect(url, opts) { const c = new EventEmitter(); c.published = []; c.subs = []; c.opts = opts; c.ended = false;
    c.publish = (t, m, o) => c.published.push({ t, m, o }); c.subscribe = (t, o, cb) => { c.subs.push(t); cb?.(null); }; c.end = () => { c.ended = true; }; made.push(c); return c; } };
  const timers = [];
  return { lib, made, timers, setTimer: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimer: () => {} };
}
const mk = (f, extra = {}) => { const states = []; const status = []; const link = createMqttLink({ mqtt: f.lib, room: '2f1bb9e723b02278', setTimer: f.setTimer, clearTimer: f.clearTimer, onState: (s) => states.push(s), onStatus: (s) => status.push(s), ...extra }); return { link, states, status }; };

test('connexion : état connected, abonnement au sujet d’état', () => {
  const f = fake(); const { link, states } = mk(f);
  link.connect(); f.made[0].emit('connect');
  assert.equal(link.state, 'connected'); assert.deepEqual(f.made[0].subs, ['smart-hand/2f1bb9e723b02278/status']);
  assert.equal(states.at(-1).state, 'connected'); assert.equal(f.made[0].opts.reconnectPeriod, 0);
});

test('publishGesture : message valide, QoS 0, sans retain', () => {
  const f = fake(); const { link } = mk(f); link.connect(); f.made[0].emit('connect');
  assert.equal(link.publishGesture(3), true);
  const p = f.made[0].published[0];
  assert.equal(p.t, 'smart-hand/2f1bb9e723b02278/gesture'); assert.deepEqual(p.o, { qos: 0, retain: false });
  assert.equal(validateGestureMessage(p.m).value.fingers, 3);
});

test('hors ligne : publishGesture renvoie false et rien n’est mis en file', () => {
  const f = fake(); const { link } = mk(f);
  assert.equal(link.publishGesture(1), false);
  link.connect(); assert.equal(link.publishGesture(1), false);
  f.made[0].emit('connect'); assert.equal(f.made[0].published.length, 0);
});

test('reconnexion : attentes 1/2/4/8/15/15/15/15 s puis failed ; retry() repart de zéro', () => {
  const f = fake(); const { link } = mk(f); link.connect();
  const delays = [];
  for (let i = 0; i < 8; i++) { f.made.at(-1).emit('close'); delays.push(f.timers.at(-1).ms); f.timers.at(-1).f(); }
  assert.deepEqual(delays, [1000, 2000, 4000, 8000, 15000, 15000, 15000, 15000]);
  f.made.at(-1).emit('close');
  assert.equal(link.state, 'failed');
  const n = f.made.length; link.retry(); assert.equal(f.made.length, n + 1); assert.equal(link.state, 'connecting');
});

test('disconnect() arrête les reconnexions', () => {
  const f = fake(); const { link } = mk(f); link.connect(); const c = f.made[0];
  link.disconnect(); c.emit('close');
  assert.equal(link.state, 'disconnected'); assert.equal(f.timers.length, 0); assert.equal(c.ended, true);
});

test('état ESP32 valide transmis, état malformé ignoré sans exception', () => {
  const f = fake(); const { link, status } = mk(f); link.connect(); const c = f.made[0]; c.emit('connect');
  c.emit('message', 'smart-hand/2f1bb9e723b02278/status', new TextEncoder().encode('{"state":"online","leds":[0,1,0]}'));
  c.emit('message', 'smart-hand/2f1bb9e723b02278/status', new TextEncoder().encode('%%%'));
  c.emit('message', 'autre/sujet', new TextEncoder().encode('{"state":"online"}'));
  assert.equal(status.length, 2); assert.equal(status[0].ok, true); assert.equal(status[1].ok, false);
});

test('publishRaw publie tel quel sur le sujet gesture', () => {
  const f = fake(); const { link } = mk(f); link.connect(); f.made[0].emit('connect');
  assert.equal(link.publishRaw('pas du json'), true); assert.equal(f.made[0].published[0].m, 'pas du json');
});

test('mapCameraError : refus, aucune caméra, occupée, contexte non sécurisé', () => {
  assert.equal(mapCameraError({ name: 'NotAllowedError' }).state, 'denied');
  assert.equal(mapCameraError({ name: 'NotFoundError' }).state, 'no-device');
  assert.equal(mapCameraError({ name: 'OverconstrainedError' }).state, 'no-device');
  assert.equal(mapCameraError({ name: 'NotReadableError' }).state, 'in-use');
  assert.equal(mapCameraError({ name: 'SecurityError' }).state, 'insecure');
  assert.equal(mapCameraError(new Error('x')).state, 'error');
});

function fakeMedia() {
  const tracks = []; const calls = { n: 0 };
  return { calls, tracks, mediaDevices: { getUserMedia: async () => { calls.n++; const t = new EventEmitter(); t.stopped = false; t.stop = () => { t.stopped = true; }; t.addEventListener = (e, h) => t.on(e, h); tracks.push(t); return { getTracks: () => [t], getVideoTracks: () => [t] }; }, enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'a', label: '' }, { kind: 'audioinput', deviceId: 'b', label: 'm' }] } };
}

test('caméra : cycles start/stop/start sans flux orphelin ; « ended » -> erreur', async () => {
  const { mediaDevices, tracks } = fakeMedia(); const video = { play: async () => {}, srcObject: null }; const states = [];
  const cam = createCamera({ videoEl: video, mediaDevices, isSecureContext: true, onState: (s) => states.push(s.state) });
  assert.equal(await cam.start(), true); cam.stop(); assert.equal(tracks[0].stopped, true); assert.equal(video.srcObject, null);
  assert.equal(await cam.start(), true); assert.equal(cam.state, 'active');
  tracks[1].emit('ended'); assert.equal(cam.state, 'error'); assert.equal(tracks[1].stopped, true);
  assert.deepEqual((await cam.listDevices()).map((d) => d.label), ['Caméra 1']);
});

test('caméra : contexte non sécurisé -> insecure, refus -> denied', async () => {
  const c1 = createCamera({ videoEl: {}, mediaDevices: fakeMedia().mediaDevices, isSecureContext: false });
  assert.equal(await c1.start(), false); assert.equal(c1.state, 'insecure');
  const c2 = createCamera({ videoEl: {}, mediaDevices: { getUserMedia: async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); } }, isSecureContext: true });
  assert.equal(await c2.start(), false); assert.equal(c2.state, 'denied');
});

test('détecteur : échec GPU -> repli CPU ; échec de chargement -> état error', async () => {
  const delegates = [];
  const mod = { FilesetResolver: { forVisionTasks: async () => ({}) }, HandLandmarker: { createFromOptions: async (_f, o) => { delegates.push(o.baseOptions.delegate); if (o.baseOptions.delegate === 'GPU') throw new Error('gpu'); return { detectForVideo: () => ({ landmarks: [] }), close() {} }; } } };
  const d = createHandDetector({ importModule: async () => mod }); await d.init();
  assert.deepEqual(delegates, ['GPU', 'CPU']); assert.equal(d.state, 'ready'); assert.equal(d.detect({}, 1).detected, false);
  const bad = createHandDetector({ importModule: async () => { throw new Error('réseau'); } });
  await assert.rejects(bad.init()); assert.equal(bad.state, 'error');
});
