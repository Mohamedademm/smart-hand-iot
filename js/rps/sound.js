// Sons du jeu générés par WebAudio (aucun fichier, aucun réseau). Désactivables, choix mémorisé.
const KEY = 'smart-hand.rps.sound';
const NOTES = {
  tick: [[440, 0.07]],
  go: [[880, 0.16]],
  win: [[523, 0.1], [659, 0.1], [784, 0.2]],
  lose: [[330, 0.14], [247, 0.26]],
  draw: [[392, 0.12], [392, 0.12]],
};

export function loadSound(store) { try { return store.getItem(KEY) !== 'off'; } catch { return true; } }
export function saveSound(store, on) { try { store.setItem(KEY, on ? 'on' : 'off'); } catch { /* stockage indisponible */ } }

export function createSound({ AudioContextCtor = globalThis.AudioContext ?? globalThis.webkitAudioContext, enabled = true, vibrate = (p) => { if (globalThis.navigator?.userActivation?.hasBeenActive !== false) globalThis.navigator?.vibrate?.(p); } } = {}) {
  let on = enabled; let ctx = null;
  const context = () => { if (!ctx && AudioContextCtor) { try { ctx = new AudioContextCtor(); } catch { ctx = null; } } return ctx; };
  return {
    get enabled() { return on; },
    set enabled(v) { on = Boolean(v); },
    play(name) {
      const seq = NOTES[name]; const c = on ? context() : null;
      if (!seq || !c) return false;
      try {
        if (c.state === 'suspended') c.resume();
        let t = c.currentTime;
        for (const [freq, dur] of seq) {
          const osc = c.createOscillator(); const gain = c.createGain();
          osc.type = 'triangle'; osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01); gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          osc.connect(gain).connect(c.destination); osc.start(t); osc.stop(t + dur + 0.02);
          t += dur;
        }
        return true;
      } catch { return false; }
    },
    buzz(pattern) { if (on) try { vibrate(pattern); } catch { /* non pris en charge */ } },
  };
}
