// Interface : met à jour le DOM de index.html. Jamais d'exception ; texte inséré uniquement par textContent.
import { createHandGraphic } from './handGraphic.js';
import { CONFIG } from './config.js';
import { EXPECTED_REASON } from './testPayloads.js';
import { validateBroker } from './brokerSettings.js';

const ICON = { ok: 'i-check', warn: 'i-warn', error: 'i-error', info: 'i-info', busy: 'i-busy', idle: 'i-idle' };
const CAMERA = {
  idle: ['idle', 'Caméra arrêtée. Autorisation non demandée.'],
  requesting: ['busy', 'Autorisation en cours : acceptez la demande du navigateur.'],
  active: ['ok', 'Caméra active.'],
  denied: ['error', 'Accès à la caméra refusé.'],
  'no-device': ['error', 'Aucune caméra détectée.'],
  'in-use': ['error', 'Caméra occupée par une autre application.'],
  insecure: ['error', 'Caméra bloquée : page non sécurisée (HTTPS requis).'],
  error: ['error', 'Erreur de caméra.'],
};
const MQTT = {
  idle: ['idle', 'MQTT : inactif', 'Appuyez sur « Se connecter » pour publier les gestes.'],
  connecting: ['busy', 'MQTT : connexion…', 'Connexion au broker en cours.'],
  connected: ['ok', 'MQTT : connecté', 'Les gestes confirmés sont publiés.'],
  reconnecting: ['busy', 'MQTT : reconnexion…', 'Connexion perdue : nouvelle tentative automatique.'],
  failed: ['error', 'MQTT : connexion impossible', 'Les tentatives automatiques sont épuisées. Vérifiez le réseau puis réessayez.'],
  disconnected: ['idle', 'MQTT : déconnecté', 'Aucun geste n’est publié tant que MQTT est coupé.'],
};
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

export function createUi(doc = document) {
  const $ = (id) => doc.getElementById(id);
  const handlers = new Map();
  const emit = (name, data) => { for (const h of handlers.get(name) ?? []) { try { h(data); } catch (e) { console.error(e); } } };
  const st = { camera: 'idle', mqtt: 'idle', device: 'unknown', hand: false };
  const safe = (fn) => (...a) => { try { return fn(...a); } catch (e) { console.error(e); return undefined; } };

  const hand = createHandGraphic($('hand'));
  hand.render(null);

  function setLevel(box, useId, textId, level, text) {
    $(box)?.setAttribute('data-level', level);
    $(useId)?.setAttribute('href', `#${ICON[level] ?? ICON.idle}`);
    if ($(textId)) $(textId).textContent = text;
  }

  function overall() {
    const lv = { camera: CAMERA[st.camera]?.[0] ?? 'idle', mqtt: MQTT[st.mqtt]?.[0] ?? 'idle', device: st.device === 'online' ? 'ok' : st.device === 'offline' ? 'warn' : 'idle' };
    const vals = Object.values(lv);
    let level = 'idle'; let text = 'Système à l’arrêt';
    if (lv.camera === 'error') { level = 'error'; text = 'Problème de caméra'; }
    else if (lv.mqtt === 'error') { level = 'error'; text = 'Problème de connexion MQTT'; }
    else if (vals.every((v) => v === 'ok')) { level = 'ok'; text = 'Système opérationnel'; }
    else if (vals.includes('busy')) { level = 'busy'; text = 'Démarrage en cours'; }
    else if (vals.includes('ok')) { level = 'warn'; text = lv.device === 'warn' ? 'ESP32 hors ligne' : 'Système partiellement prêt'; }
    setLevel('overall', 'overall-use', 'overall-text', level, text);
  }

  function refreshDetection() {
    if (st.camera !== 'active') setLevel('detection', 'detection-use', 'detection-text', 'idle', 'Détection à l’arrêt');
    else if (st.hand) { setLevel('detection', 'detection-use', 'detection-text', 'ok', 'Main détectée'); $('detection-use').setAttribute('href', '#i-hand'); }
    else { setLevel('detection', 'detection-use', 'detection-text', 'warn', 'Aucune main détectée'); $('detection-use').setAttribute('href', '#i-hand-off'); }
  }

  const ui = {
    setCamera: safe(({ state, message } = {}) => {
      const [level, text] = CAMERA[state] ?? CAMERA.error;
      st.camera = CAMERA[state] ? state : 'error';
      $('video-frame').setAttribute('data-state', state === 'active' ? 'active' : 'idle');
      setLevel('camera-status', 'camera-status-use', 'camera-status-text', level, text);
      const alert = $('camera-alert');
      if (level === 'error') {
        const box = doc.createElement('div'); box.className = 'callout'; box.setAttribute('data-level', 'error');
        const p = doc.createElement('p'); p.textContent = message || text; box.appendChild(p); alert.replaceChildren(box);
      } else alert.replaceChildren();
      const btn = $('btn-camera');
      btn.textContent = state === 'active' ? 'Arrêter la caméra' : 'Démarrer la caméra';
      btn.disabled = state === 'requesting';
      btn.classList.toggle('btn-primary', state !== 'active');
      refreshDetection(); overall();
    }),
    setCameraDevices: safe((devices = [], selectedId = '') => {
      const sel = $('camera-select');
      const opts = [new Option('Caméra par défaut', '')];
      devices.forEach((d) => opts.push(new Option(d.label, d.deviceId)));
      sel.replaceChildren(...opts);
      sel.value = selectedId || '';
      sel.disabled = devices.length < 2;
    }),
    setModel: safe(({ state, message } = {}) => {
      const t = { idle: 'pas encore chargé', loading: 'chargement en cours…', ready: 'prêt', error: `erreur${message ? ` : ${message}` : ''}` };
      $('debug-model').textContent = t[state] ?? t.idle;
    }),
    setDetection: safe(({ handPresent } = {}) => { st.hand = !!handPresent; refreshDetection(); }),
    setGesture: safe((g) => {
      const value = $('count-value');
      if (!g) {
        value.textContent = '–'; value.classList.add('is-empty'); $('count-unit').textContent = 'doigts levés';
        $('gesture-name').textContent = 'Aucun geste'; hand.render(null);
        $('gesture-live').textContent = st.camera === 'active' ? 'Aucune main détectée' : '';
        return;
      }
      value.textContent = String(g.count); value.classList.remove('is-empty');
      $('count-unit').textContent = g.count === 1 ? 'doigt levé' : 'doigts levés';
      $('gesture-name').textContent = g.label;
      hand.render(g.fingers ?? null, { label: g.label });
      const announce = `${g.label} : ${g.count} ${g.count === 1 ? 'doigt' : 'doigts'}`;
      if ($('gesture-live').textContent !== announce) $('gesture-live').textContent = announce;
    }),
    setMqtt: safe(({ state, message, attempt, maxAttempts } = {}) => {
      const [level, text, detail] = MQTT[state] ?? MQTT.idle;
      st.mqtt = MQTT[state] ? state : 'idle';
      const label = state === 'reconnecting' && attempt ? `${text.replace('…', '')} (tentative ${attempt}/${maxAttempts})` : text;
      setLevel('mqtt-item', 'mqtt-use', 'mqtt-text', level, label);
      $('mqtt-detail').textContent = detail;
      const m = $('mqtt-message'); m.textContent = message || ''; m.hidden = !message;
      const active = ['connecting', 'connected', 'reconnecting'].includes(state);
      $('btn-mqtt').textContent = active ? 'Couper MQTT' : 'Se connecter';
      $('btn-mqtt-retry').hidden = state !== 'failed';
      const on = state === 'connected';
      for (let i = 0; i <= 5; i++) $(`test-count-${i}`).disabled = !on;
      $('btn-invalid').disabled = !on;
      $('test-hint').textContent = on ? 'Choisissez un geste à publier.' : 'Connectez MQTT pour activer ces boutons.';
      overall();
    }),
    setDevice: safe(({ state = 'unknown', leds = null, fingers = null, gesture = null, ack = null, rejected = 0, rssi = null, reason = null } = {}) => {
      st.device = state;
      const [level, text, detail] = {
        unknown: ['idle', 'ESP32 : état inconnu', 'Aucun message reçu de l’ESP32. Démarrez la simulation Wokwi.'],
        online: ['ok', 'ESP32 : en ligne', 'L’ESP32 répond sur le sujet d’état.'],
        offline: ['warn', 'ESP32 : hors ligne', 'L’ESP32 ne répond plus (arrêt de la simulation ou perte du réseau).'],
      }[state] ?? ['idle', 'ESP32 : état inconnu', ''];
      setLevel('device-item', 'device-use', 'device-text', level, text);
      $('device-detail').textContent = detail;
      const facts = $('device-facts'); facts.hidden = state === 'unknown';
      $('device-gesture').textContent = gesture ? `${gesture} (${fingers})` : 'Aucun';
      $('device-ack').textContent = ack === null ? 'Aucune' : `n° ${ack}`;
      $('device-rejected').textContent = String(rejected);
      $('device-reason').textContent = reason || '–'; $('device-reason-row').hidden = !reason;
      $('device-rssi').textContent = rssi === null ? '–' : `${rssi} dBm`;
      const known = state === 'online' && Array.isArray(leds);
      [1, 2, 3].forEach((n, i) => {
        const s = known ? (leds[i] ? 'on' : 'off') : 'unknown';
        $(`led-${n}`).setAttribute('data-state', s);
        $(`led-${n}-use`).setAttribute('href', `#i-led-${s === 'on' ? 'on' : s === 'off' ? 'off' : 'unknown'}`);
        $(`led-${n}-state`).textContent = { on: 'allumée', off: 'éteinte', unknown: 'inconnue' }[s];
      });
      overall();
    }),
    setConfig: safe(({ room, broker, topicGesture, topicStatus } = {}) => {
      $('cfg-room').textContent = room ?? '–'; $('cfg-broker').textContent = broker ?? '–';
      $('cfg-topic-gesture').textContent = topicGesture ?? '–'; $('cfg-topic-status').textContent = topicStatus ?? '–';
      $('broker-name').textContent = broker ?? '–'; $('room-input').value = room ?? '';
    }),
    addHistory: safe(({ time = new Date(), count, label, kind = 'info' } = {}) => {
      const level = { gesture: 'ok', 'hand-found': 'ok', 'hand-lost': 'warn', error: 'error', info: 'info' }[kind] ?? 'info';
      const li = doc.createElement('li'); li.className = 'history-item'; li.setAttribute('data-level', level);
      const t = doc.createElement('span'); t.className = 'history-time'; t.textContent = time.toLocaleTimeString('fr-FR');
      const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true');
      const use = doc.createElementNS('http://www.w3.org/2000/svg', 'use'); use.setAttribute('href', `#${ICON[level]}`); svg.appendChild(use);
      const l = doc.createElement('span'); l.className = 'history-label'; l.textContent = label ?? '';
      li.append(t, svg, l);
      if (Number.isInteger(count)) { const c = doc.createElement('span'); c.className = 'history-count'; c.textContent = String(count); li.appendChild(c); }
      const list = $('history-list'); list.prepend(li);
      while (list.children.length > 8) list.lastElementChild.remove();
      $('history-empty').hidden = true;
    }),
    setFps: safe((n) => { $('debug-fps').textContent = n == null ? '–' : `${Math.round(n)}`; }),
    setDebugMetrics: safe((metrics) => {
      const dl = $('debug-metrics'); dl.replaceChildren();
      $('debug-empty').hidden = !!metrics;
      if (!metrics) return;
      for (const [name, m] of Object.entries(metrics)) {
        const row = doc.createElement('div'); const dt = doc.createElement('dt'); const dd = doc.createElement('dd');
        dt.textContent = name; dd.textContent = `rapport ${m.ratio} · angle ${m.angle}°`; row.append(dt, dd); dl.appendChild(row);
      }
    }),
    drawOverlay: safe((data) => {
      const canvas = $('overlay'); const video = $('video');
      const w = video.videoWidth || canvas.clientWidth || 640; const h = video.videoHeight || canvas.clientHeight || 480;
      if (canvas.width !== w) canvas.width = w; if (canvas.height !== h) canvas.height = h;
      const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, w, h);
      const lm = data?.landmarks; if (!lm) return;
      ctx.lineWidth = Math.max(2, w / 240); ctx.strokeStyle = '#22c55e'; ctx.fillStyle = '#ffffff';
      for (const [a, b] of BONES) { ctx.beginPath(); ctx.moveTo(lm[a].x * w, lm[a].y * h); ctx.lineTo(lm[b].x * w, lm[b].y * h); ctx.stroke(); }
      for (const p of lm) { ctx.beginPath(); ctx.arc(p.x * w, p.y * h, ctx.lineWidth * 1.2, 0, Math.PI * 2); ctx.fill(); }
    }),
    showError: safe((message) => {
      const box = doc.createElement('div'); box.className = 'callout'; box.setAttribute('data-level', 'error');
      const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true');
      const use = doc.createElementNS('http://www.w3.org/2000/svg', 'use'); use.setAttribute('href', '#i-error'); svg.appendChild(use);
      const p = doc.createElement('p'); p.textContent = message; box.append(svg, p); $('error-banner').replaceChildren(box);
    }),
    setCalibration: safe(({ message, progress, canStart, active, saved } = {}) => {
      if (message != null) $('calib-message').textContent = message;
      const bar = $('calib-progress'); bar.hidden = progress == null; if (progress != null) bar.value = Math.round(progress * 100);
      if (canStart != null || active != null) { $('btn-calib-start').disabled = !!active || canStart === false; $('btn-calib-start').textContent = active ? 'Calibrage en cours…' : 'Calibrer'; }
      if (saved != null) $('btn-calib-reset').hidden = !saved;
    }),
    setBroker: safe(({ private: priv, host, username } = {}) => {
      $('broker-kind').textContent = priv ? 'privé' : 'public';
      $('btn-broker-reset').hidden = !priv;
      if (priv) { $('broker-host').value = host ?? ''; $('broker-user').value = username ?? ''; }
    }),
    setTimeline: safe((d, hasData) => {
      $("timeline-path").setAttribute("d", d || "");
      $("timeline-caption").textContent = hasData ? "Doigts confirmés (0 en bas, 5 en haut) sur 2 minutes." : "Doigts confirmés (0 en bas, 5 en haut) sur 2 minutes. Aucun geste pour le moment.";
    }),
    setAccuracy: safe(({ message, progress, canStart, active, report } = {}) => {
      if (message != null) $('acc-message').textContent = message;
      const bar = $('acc-progress'); bar.hidden = progress == null; if (progress != null) bar.value = Math.round(progress * 100);
      if (canStart != null || active != null) { $('btn-acc-start').disabled = !!active || canStart === false; $('btn-acc-cancel').hidden = !active; }
      if (report !== undefined) { const pre = $('acc-result'); pre.hidden = !report; pre.textContent = report ?? ''; $('btn-acc-copy').hidden = !report; }
    }),
    clearError: safe(() => $('error-banner').replaceChildren()),
    getVideoElement: () => $('video'),
    getOverlayCanvas: () => $('overlay'),
    on(name, handler) {
      if (!handlers.has(name)) handlers.set(name, new Set());
      handlers.get(name).add(handler);
      return () => handlers.get(name)?.delete(handler);
    },
  };

  // Événements de l'interface
  $('btn-camera').addEventListener('click', () => {
    if (st.camera === 'active') emit('camera:stop');
    else emit('camera:start', { deviceId: $('camera-select').value || undefined });
  });
  $('camera-select').addEventListener('change', () => emit('camera:switch', { deviceId: $('camera-select').value || undefined }));
  $('btn-mqtt').addEventListener('click', () => emit('mqtt:toggle'));
  $('btn-mqtt-retry').addEventListener('click', () => emit('mqtt:retry'));
  $('room-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const room = $('room-input').value.trim().toLowerCase();
    if (!CONFIG.roomPattern.test(room)) { $('room-error').textContent = 'La salle doit contenir exactement 16 caractères hexadécimaux (0-9, a-f).'; return; }
    $('room-error').textContent = ''; emit('room:change', { room });
  });
  for (let i = 0; i <= 5; i++) $(`test-count-${i}`).addEventListener('click', () => emit('test:publish', { count: i }));
  const sel = $('invalid-select');
  const expected = () => { $('invalid-expected').textContent = `Rejet attendu côté ESP32 : ${EXPECTED_REASON[sel.value] ?? 'inconnu'}.`; };
  sel.addEventListener('change', expected); expected();
  $('btn-invalid').addEventListener('click', () => emit('test:invalid', { name: sel.value }));
  $('btn-acc-start').addEventListener('click', () => emit('acc:start'));
  $('btn-acc-cancel').addEventListener('click', () => emit('acc:cancel'));
  $('btn-acc-copy').addEventListener('click', async () => {
    const text = $('acc-result').textContent;
    try { await navigator.clipboard.writeText(text); $('acc-message').textContent = 'Résultat copié.'; }
    catch { $('acc-result').focus(); $('acc-message').textContent = 'Copie impossible : sélectionnez le texte ci-dessous et copiez-le (Ctrl+C).'; }
  });
  $('btn-calib-start').addEventListener('click', () => emit('calib:start'));
  $('btn-calib-reset').addEventListener('click', () => emit('calib:reset'));
  $('broker-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = validateBroker({ host: $('broker-host').value, username: $('broker-user').value, password: $('broker-pass').value });
    if (!v.ok) { $('broker-error').textContent = v.error; return; }
    $('broker-error').textContent = ''; $('broker-pass').value = ''; emit('broker:save', v.value);
  });
  $('btn-broker-reset').addEventListener('click', () => emit('broker:reset'));
  $('debug-panel').addEventListener('toggle', () => emit('debug:toggle', { open: $('debug-panel').open }));

  overall();
  return ui;
}
