// Caméra : permissions, démarrage/arrêt, liste des périphériques. Aucune image n'est enregistrée.
import { CONFIG } from './config.js';

const MESSAGES = {
  denied: 'Accès à la caméra refusé. Autorisez la caméra dans les réglages du navigateur (icône de cadenas près de l’adresse), puis cliquez sur « Démarrer la caméra ».',
  'no-device': 'Aucune caméra détectée. Branchez une caméra ou utilisez un appareil qui en possède une.',
  'in-use': 'La caméra est utilisée par une autre application. Fermez-la, puis réessayez.',
  insecure: 'La caméra exige une page en HTTPS (ou localhost). Ouvrez l’application depuis une adresse sécurisée.',
  error: 'La caméra n’a pas pu démarrer.',
};

export function mapCameraError(err) {
  const name = err?.name || '';
  let state = 'error';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') state = 'denied';
  else if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') state = 'no-device';
  else if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') state = 'in-use';
  else if (name === 'SecurityError') state = 'insecure';
  return { state, message: MESSAGES[state] };
}

export function createCamera({ videoEl, mediaDevices = globalThis.navigator?.mediaDevices, isSecureContext = globalThis.isSecureContext, onState = () => {} }) {
  let state = 'idle';
  let stream = null;
  let token = 0;
  const set = (s, message) => { state = s; onState({ state: s, message }); };

  function release() {
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    if (videoEl) videoEl.srcObject = null;
  }

  return {
    async start({ deviceId, facingMode = 'user' } = {}) {
      if (state === 'requesting' || state === 'active') return state === 'active';
      if (!isSecureContext || !mediaDevices?.getUserMedia) { set('insecure', MESSAGES.insecure); return false; }
      const mine = ++token;
      set('requesting');
      const video = { width: { ideal: CONFIG.camera.width }, height: { ideal: CONFIG.camera.height }, frameRate: { ideal: CONFIG.camera.frameRate } };
      if (deviceId) video.deviceId = { exact: deviceId }; else video.facingMode = facingMode;
      try {
        const s = await mediaDevices.getUserMedia({ video, audio: false });
        if (mine !== token) { s.getTracks().forEach((t) => t.stop()); return false; }
        stream = s;
        stream.getVideoTracks().forEach((t) => t.addEventListener('ended', () => {
          if (stream === s) { release(); set('error', 'La caméra a été déconnectée ou coupée.'); }
        }));
        videoEl.srcObject = stream;
        try { await videoEl.play(); } catch { /* lecture automatique bloquée : la vidéo démarrera au premier geste */ }
        set('active');
        return true;
      } catch (err) {
        if (mine !== token) return false;
        const m = mapCameraError(err);
        set(m.state, m.message);
        return false;
      }
    },
    stop() { token += 1; release(); set('idle'); },
    async listDevices() {
      try {
        const all = await mediaDevices.enumerateDevices();
        return all.filter((d) => d.kind === 'videoinput').map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Caméra ${i + 1}` }));
      } catch { return []; }
    },
    get state() { return state; },
  };
}
