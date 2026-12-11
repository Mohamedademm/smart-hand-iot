// Détection de la main avec MediaPipe Hand Landmarker (chargé à l'exécution depuis le CDN épinglé).
import { CONFIG } from './config.js';

export function createHandDetector({ importModule = (u) => import(u), config = CONFIG.mediapipe } = {}) {
  let state = 'idle';
  let landmarker = null;
  let lastTs = -1;

  return {
    async init() {
      if (state === 'ready' || state === 'loading') return;
      state = 'loading';
      try {
        const { FilesetResolver, HandLandmarker } = await importModule(config.bundleUrl);
        const fileset = await FilesetResolver.forVisionTasks(config.wasmBase);
        const make = (delegate) => HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: config.modelUrl, delegate },
          runningMode: 'VIDEO',
          numHands: config.numHands,
          minHandDetectionConfidence: config.minConfidence,
          minHandPresenceConfidence: config.minConfidence,
          minTrackingConfidence: config.minConfidence,
        });
        try { landmarker = await make('GPU'); } catch { landmarker = await make('CPU'); }
        state = 'ready';
      } catch (e) {
        state = 'error';
        throw e;
      }
    },
    detect(videoEl, timestampMs) {
      const none = { detected: false, landmarks: null, worldLandmarks: null, handedness: null, score: null };
      if (state !== 'ready') return none;
      const ts = timestampMs > lastTs ? timestampMs : lastTs + 1;
      lastTs = ts;
      const res = landmarker.detectForVideo(videoEl, ts);
      if (!res?.landmarks?.length) return none;
      const h = (res.handedness ?? res.handednesses)?.[0]?.[0];
      return {
        detected: true,
        landmarks: res.landmarks[0],
        worldLandmarks: res.worldLandmarks?.[0] ?? null,
        handedness: h?.categoryName ?? null,
        score: h?.score ?? null,
      };
    },
    close() { try { landmarker?.close(); } catch { /* déjà fermé */ } landmarker = null; state = 'idle'; lastTs = -1; },
    get state() { return state; },
  };
}
