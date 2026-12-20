// Lien MQTT : connexion WSS, reconnexion contrôlée, publication des gestes, réception de l'état de l'ESP32.
import { CONFIG, topicsFor } from './config.js';
import { buildGestureMessage, buildGameMessage, parseStatusMessage } from './messages.js';

export function createMqttLink({
  mqtt, url = CONFIG.broker.wsUrl, username, password, room = CONFIG.room, clientId, config = CONFIG.mqtt,
  onState = () => {}, onStatus = () => {}, onLog = () => {},
  setTimer = (f, ms) => setTimeout(f, ms), clearTimer = (t) => clearTimeout(t),
} = {}) {
  const topics = topicsFor(room);
  const session = Math.random().toString(36).slice(2, 8);
  const id = clientId || `smart-hand-web-${Math.random().toString(16).slice(2, 10)}`;
  let client = null;
  let state = 'idle';
  let attempt = 0;
  let timer = null;
  let gen = 0;
  let manual = false;
  let seq = 0;
  let gameSeq = 0;

  const setState = (s, message) => { state = s; onState({ state: s, attempt, maxAttempts: config.maxAttempts, message }); };
  const closeClient = () => { if (client) { try { client.end(true); } catch { /* déjà fermé */ } client = null; } };

  function scheduleRetry(why) {
    if (manual) return;
    if (attempt >= config.maxAttempts) { setState('failed', `Connexion impossible après ${config.maxAttempts} tentatives (${why}).`); return; }
    const delay = config.backoffMs[Math.min(attempt, config.backoffMs.length - 1)];
    attempt += 1;
    setState('reconnecting', `Nouvelle tentative dans ${Math.round(delay / 1000)} s (${why}).`);
    timer = setTimer(open, delay);
  }

  function open() {
    timer = null;
    closeClient();
    const mine = ++gen;
    setState(attempt === 0 ? 'connecting' : 'reconnecting');
    try {
      client = mqtt.connect(url, {
        clientId: id, keepalive: config.keepaliveS, connectTimeout: config.connectTimeoutMs,
        clean: true, queueQoSZero: false, reconnectPeriod: 0, resubscribe: true,
        ...(username ? { username, password } : {}),
      });
    } catch (e) { onLog(`connect: ${e.message}`); scheduleRetry('erreur de connexion'); return; }
    client.on('connect', () => {
      if (mine !== gen) return;
      attempt = 0;
      setState('connected');
      client.subscribe(topics.status, { qos: 1 }, (err) => { if (err) onLog(`subscribe: ${err.message}`); });
    });
    client.on('message', (topic, payload) => {
      if (mine !== gen || topic !== topics.status) return;
      try {
        const text = typeof payload === 'string' ? payload : new TextDecoder().decode(payload);
        onStatus(parseStatusMessage(text));
      } catch (e) { onLog(`état illisible: ${e.message}`); }
    });
    client.on('error', (e) => onLog(`erreur: ${e?.message ?? e}`));
    client.on('close', () => { if (mine === gen) scheduleRetry('connexion fermée'); });
  }

  function connect() { manual = false; attempt = 0; if (timer) clearTimer(timer); open(); }
  function disconnect() { manual = true; if (timer) { clearTimer(timer); timer = null; } gen += 1; closeClient(); setState('disconnected'); }

  function send(topic, payload) {
    if (state !== 'connected' || !client) return false;
    try { client.publish(topic, payload, { qos: 0, retain: false }); return true; } catch (e) { onLog(`publish: ${e.message}`); return false; }
  }

  return {
    connect, disconnect, retry: connect,
    publishGesture(count, opts = {}) {
      const s = Number.isInteger(opts.seq) ? opts.seq : seq++;
      return send(topics.gesture, buildGestureMessage({ count, seq: s, session, pose: opts.pose }));
    },
    publishRaw(payload) { return send(topics.gesture, String(payload)); },
    publishGame(result, score, over = false) { return send(topics.game, buildGameMessage({ result, score, over, seq: gameSeq++ })); },
    get state() { return state; },
    get topics() { return topics; },
  };
}
