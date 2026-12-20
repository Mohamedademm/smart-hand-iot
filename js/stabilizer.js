// Filtre temporel : un geste n'est confirmé qu'après N images identiques ; la main n'est
// déclarée perdue qu'après M images sans détection (CDC §4 : limiter les changements intempestifs).
import { CONFIG } from './config.js';

export class GestureStabilizer {
  constructor({ confirmFrames = CONFIG.recognition.confirmFrames, lostFrames = CONFIG.recognition.lostFrames } = {}) {
    this.confirmFrames = confirmFrames;
    this.lostFrames = lostFrames;
    this.reset();
  }

  reset() {
    this.present = false;
    this.stable = null;
    this.candidate = null;
    this.candidateFrames = 0;
    this.missing = 0;
  }

  update({ detected, count } = {}) {
    let event = null;
    if (!detected || !Number.isInteger(count)) {
      this.candidate = null;
      this.candidateFrames = 0;
      this.missing += 1;
      if (this.present && this.missing >= this.lostFrames) {
        this.present = false;
        this.stable = null;
        event = 'lost';
      }
    } else {
      this.missing = 0;
      if (!this.present) { this.present = true; event = 'found'; }
      if (count === this.candidate) this.candidateFrames += 1;
      else { this.candidate = count; this.candidateFrames = 1; }
      if (this.candidateFrames >= this.confirmFrames && count !== this.stable) {
        this.stable = count;
        event = 'gesture';
      }
    }
    return { event, handPresent: this.present, stableCount: this.stable, candidate: this.candidate };
  }
}
