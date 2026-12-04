import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { validateBroker, brokerConfig, loadBroker, saveBroker, clearBroker, HOST_KEY, PASS_KEY } from '../web-app/js/brokerSettings.js';
import { createMqttLink } from '../web-app/js/mqtt.js';

const ok = { host: 'abc123.s1.eu.hivemq.cloud', username: 'web', password: 'S3cret!x' };
const store = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('hôte, identifiant et mot de passe valides acceptés', () => {
  const r = validateBroker(ok); assert.equal(r.ok, true); assert.equal(r.value.host, 'abc123.s1.eu.hivemq.cloud');
  assert.equal(validateBroker({ ...ok, host: ' ABC123.S1.EU.HIVEMQ.CLOUD ' }).ok, true);
});

test('hôtes hors hivemq.cloud ou piégés refusés (la CSP ne les autorise pas)', () => {
  for (const host of ['broker.hivemq.com', 'evil.com', 'x.hivemq.cloud.evil.com', 'https://a.hivemq.cloud', 'a.hivemq.cloud:8884', 'a.hivemq.cloud/path', '.hivemq.cloud', 'a b.hivemq.cloud', '', undefined]) {
    assert.equal(validateBroker({ ...ok, host }).ok, false, String(host));
  }
});

test('identifiant et mot de passe obligatoires et bornés', () => {
  assert.equal(validateBroker({ ...ok, username: '' }).ok, false);
  assert.equal(validateBroker({ ...ok, username: 'a b' }).ok, false);
  assert.equal(validateBroker({ ...ok, password: '' }).ok, false);
  assert.equal(validateBroker({ ...ok, password: 'x'.repeat(129) }).ok, false);
});

test('URL WSS construite sur le port 8884', () => {
  assert.equal(brokerConfig(ok).wsUrl, 'wss://abc123.s1.eu.hivemq.cloud:8884/mqtt');
});

test('le mot de passe va en sessionStorage, jamais en localStorage', () => {
  const l = store(); const s = store();
  assert.equal(saveBroker(l, s, ok), true);
  assert.ok(!l.m.get(HOST_KEY).includes('S3cret')); assert.equal(s.m.get(PASS_KEY), 'S3cret!x');
  assert.deepEqual(loadBroker(l, s), ok);
  s.m.clear(); assert.equal(loadBroker(l, s), null);         // nouvel onglet : retour au broker public
  clearBroker(l, s); assert.equal(l.m.size, 0);
  assert.equal(saveBroker(l, s, { ...ok, host: 'evil.com' }), false);
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
  assert.equal(loadBroker(broken, broken), null); assert.equal(saveBroker(broken, broken, ok), false);
});

test('mqtt.js transmet identifiant et mot de passe à la connexion, et rien sinon', () => {
  const made = [];
  const lib = { connect(url, opts) { const c = new EventEmitter(); c.opts = opts; c.url = url; c.end = () => {}; c.subscribe = () => {}; made.push(c); return c; } };
  createMqttLink({ mqtt: lib, url: 'wss://a.hivemq.cloud:8884/mqtt', username: 'web', password: 'pw', room: '2f1bb9e723b02278' }).connect();
  assert.equal(made[0].opts.username, 'web'); assert.equal(made[0].opts.password, 'pw'); assert.equal(made[0].url, 'wss://a.hivemq.cloud:8884/mqtt');
  createMqttLink({ mqtt: lib, room: '2f1bb9e723b02278' }).connect();
  assert.equal('username' in made[1].opts, false);
});

test('aucun secret dans le dépôt : identifiants vides dans le croquis, CSP limitée à *.hivemq.cloud', () => {
  const ino = readFileSync(new URL('../esp32/sketch.ino', import.meta.url), 'utf8');
  assert.match(ino, /const char MQTT_USER\[\] = "";/); assert.match(ino, /const char MQTT_PASSWORD\[\] = "";/);
  const html = readFileSync(new URL('../web-app/index.html', import.meta.url), 'utf8');
  assert.match(html, /connect-src[^;]*wss:\/\/\*\.hivemq\.cloud:8884/);
});
