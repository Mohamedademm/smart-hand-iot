#!/usr/bin/env node
// Client MQTT 3.1.1 minimal (QoS 0), sans dépendance : outil de test de SMART-HAND-IOT.
//   node tools/mqtt-cli.mjs gesture <0..5> [--room R] [--seq N]   publie un geste valide
//   node tools/mqtt-cli.mjs bad <nom>      [--room R]              publie un message invalide (CONTRAT-MQTT.md §6)
//   node tools/mqtt-cli.mjs pub <topic> <payload> [--retain]       publie tel quel
//   node tools/mqtt-cli.mjs sub <topic> [--count N] [--timeout S]  écoute un sujet
//   node tools/mqtt-cli.mjs status [--room R] [--count N] [--timeout S]  écoute le sujet d'état de la salle
// Options communes : --host broker.hivemq.com --port 1883
// Broker privé : --host <cluster>.hivemq.cloud --tls --user <identifiant>, mot de passe dans la variable SMART_HAND_MQTT_PASS (jamais en argument).
import net from 'node:net';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ROOM, DEFAULT_HOST, DEFAULT_TCP_PORT, GESTURES, topicsFor } from './common.mjs';

export const BAD_PAYLOADS = {
  'not-json': 'ceci n est pas du json',
  'empty-object': '{}',
  'fingers-6': '{"fingers":6,"gesture":"OPEN_HAND","detected":true}',
  'fingers-neg': '{"fingers":-1,"gesture":"FIST","detected":true}',
  'fingers-float': '{"fingers":1.5,"gesture":"ONE_FINGER","detected":true}',
  'fingers-string': '{"fingers":"1","gesture":"ONE_FINGER","detected":true}',
  'gesture-unknown': '{"fingers":1,"gesture":"UNKNOWN","detected":true}',
  'gesture-mismatch': '{"fingers":1,"gesture":"FIST","detected":true}',
  'detected-false': '{"fingers":1,"gesture":"ONE_FINGER","detected":false}',
  'detected-missing': '{"fingers":1,"gesture":"ONE_FINGER"}',
  array: '[1,2,3]',
  null: 'null',
  'seq-negative': '{"fingers":1,"gesture":"ONE_FINGER","detected":true,"seq":-5}',
  'too-big': JSON.stringify({ fingers: 1, gesture: 'ONE_FINGER', detected: true, session: 'x'.repeat(300) }),
};

// ---- paquets MQTT 3.1.1 -------------------------------------------------------------
const str = (s) => { const b = Buffer.from(s, 'utf8'); return Buffer.concat([Buffer.from([b.length >> 8, b.length & 255]), b]); };
const varint = (n) => { const o = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; o.push(d); } while (n > 0); return Buffer.from(o); };
const packet = (first, body) => Buffer.concat([Buffer.from([first]), varint(body.length), body]);

function readPacket(buf) {
  if (buf.length < 2) return null;
  let mult = 1, len = 0, i = 1, b;
  do { if (i >= buf.length) return null; b = buf[i++]; len += (b & 127) * mult; mult *= 128; } while (b & 128);
  if (buf.length < i + len) return null;
  return { first: buf[0], body: buf.subarray(i, i + len), size: i + len };
}

function open({ host, port, tls: useTls }) {
  const sock = useTls ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
  const listeners = [];
  let buf = Buffer.alloc(0);
  sock.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    let p;
    while ((p = readPacket(buf))) { buf = buf.subarray(p.size); [...listeners].forEach((l) => l(p)); }
  });
  sock.on('error', (e) => { console.error('erreur réseau :', e.message); process.exit(1); });
  const waitFor = (pred, ms, label) => new Promise((resolve, reject) => {
    const t = setTimeout(() => { off(); reject(new Error(`délai dépassé : ${label}`)); }, ms);
    const l = (p) => { if (pred(p)) { clearTimeout(t); off(); resolve(p); } };
    const off = () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); };
    listeners.push(l);
  });
  return {
    sock, listeners, waitFor,
    send: (b) => sock.write(b),
    close: () => { try { sock.write(Buffer.from([0xe0, 0])); } catch { /* socket déjà fermée */ } sock.end(); },
  };
}

async function connect(opts) {
  const c = open(opts);
  const clientId = 'shi-cli-' + Math.random().toString(16).slice(2, 8);
  const { user, pass } = opts;
  const flags = 2 | (user ? 0x80 : 0) | (user && pass ? 0x40 : 0);
  const auth = user ? Buffer.concat([str(user), ...(pass ? [str(pass)] : [])]) : Buffer.alloc(0);
  c.send(packet(0x10, Buffer.concat([str('MQTT'), Buffer.from([4, flags, 0, 60]), str(clientId), auth])));
  const ack = await c.waitFor((p) => p.first === 0x20, 10000, 'CONNACK');
  if (ack.body[1] !== 0) throw new Error(`connexion refusée (code ${ack.body[1]})`);
  return c;
}

const publish = (topic, payload, retain) => packet(0x30 | (retain ? 1 : 0), Buffer.concat([str(topic), Buffer.from(payload, 'utf8')]));

export async function pub({ host, port, topic, payload, retain = false, tls: useTls, user, pass }) {
  const c = await connect({ host, port, tls: useTls, user, pass });
  c.send(publish(topic, payload, retain));
  await new Promise((r) => setTimeout(r, 200));
  c.close();
  console.log(`PUBLIÉ ${topic} = ${payload.length > 120 ? payload.slice(0, 117) + '…' : payload}${retain ? ' (retain)' : ''}`);
}

export async function sub({ host, port, topic, count = Infinity, timeoutS = 60, tls: useTls, user, pass }) {
  const c = await connect({ host, port, tls: useTls, user, pass });
  c.send(packet(0x82, Buffer.concat([Buffer.from([0, 1]), str(topic), Buffer.from([0])])));
  await c.waitFor((p) => p.first === 0x90, 10000, 'SUBACK');
  console.log(`ABONNÉ ${topic} (délai ${timeoutS} s, ${count === Infinity ? 'sans limite' : count + ' message(s)'})`);
  let n = 0;
  const ping = setInterval(() => c.send(Buffer.from([0xc0, 0])), 30000);
  await new Promise((resolve) => {
    const done = () => { clearInterval(ping); clearTimeout(t); resolve(); };
    const t = setTimeout(done, timeoutS * 1000);
    c.listeners.push((p) => {
      if ((p.first >> 4) !== 3) return;
      const tl = (p.body[0] << 8) | p.body[1];
      const tp = p.body.subarray(2, 2 + tl).toString('utf8');
      const qos = (p.first >> 1) & 3;
      const payload = p.body.subarray(2 + tl + (qos ? 2 : 0)).toString('utf8');
      console.log(`[${new Date().toLocaleTimeString('fr-FR')}] ${tp}${p.first & 1 ? ' (retain)' : ''} ${payload}`);
      if (++n >= count) done();
    });
  });
  c.close();
  console.log(`${n} message(s) reçu(s)`);
}

// ---- ligne de commande --------------------------------------------------------------
async function main(argv) {
  const [cmd, ...rest] = argv;
  const flags = {}; const pos = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i].startsWith('--')) { const k = rest[i].slice(2); const v = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true; flags[k] = v; } else pos.push(rest[i]);
  }
  // Broker privé : --tls --user <identifiant> ; le mot de passe se passe par la variable SMART_HAND_MQTT_PASS (jamais en argument).
  const useTls = !!flags.tls;
  const common = { host: flags.host || DEFAULT_HOST, port: Number(flags.port || (useTls ? 8883 : DEFAULT_TCP_PORT)), tls: useTls, user: typeof flags.user === 'string' ? flags.user : undefined, pass: process.env.SMART_HAND_MQTT_PASS };
  const topics = topicsFor(flags.room || DEFAULT_ROOM);
  if (cmd === 'gesture') {
    const n = Number(pos[0]);
    if (!Number.isInteger(n) || n < 0 || n > 5) throw new Error('usage : gesture <0..5>');
    const msg = { fingers: n, gesture: GESTURES[n], detected: true, seq: Number(flags.seq ?? Math.floor(Math.random() * 1e6)), ts: Date.now(), session: 'cli' };
    return pub({ ...common, topic: topics.gesture, payload: JSON.stringify(msg) });
  }
  if (cmd === 'bad') {
    if (!(pos[0] in BAD_PAYLOADS)) throw new Error(`message inconnu. Choix : ${Object.keys(BAD_PAYLOADS).join(', ')}`);
    return pub({ ...common, topic: topics.gesture, payload: BAD_PAYLOADS[pos[0]] });
  }
  if (cmd === 'pub') return pub({ ...common, topic: pos[0], payload: pos.slice(1).join(' '), retain: !!flags.retain });
  if (cmd === 'sub') return sub({ ...common, topic: pos[0], count: flags.count ? Number(flags.count) : Infinity, timeoutS: Number(flags.timeout || 60) });
  if (cmd === 'status') return sub({ ...common, topic: topics.status, count: flags.count ? Number(flags.count) : Infinity, timeoutS: Number(flags.timeout || 60) });
  console.error('commandes : gesture | bad | pub | sub | status (voir l\'en-tête du fichier)');
  process.exit(2);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(() => process.exit(0), (e) => { console.error('ERREUR :', e.message); process.exit(1); });
}
