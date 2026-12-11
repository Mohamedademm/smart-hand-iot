// Envoi facultatif du résultat des manches à l'ESP32 (sujet .../game). Désactivé par défaut : rien ne part sans que l'utilisateur coche la case.
import { CONFIG } from '../config.js';
import { createMqttLink } from '../mqtt.js';

const outcomeToResult = { player: 'win', robot: 'lose', draw: 'draw', void: 'draw' };
export const resultFor = (outcome) => outcomeToResult[outcome] ?? 'draw';

export function createEsp32Link({ room = CONFIG.room, mqtt = globalThis.mqtt, onState = () => {}, onStatus = () => {} } = {}) {
  let link = null;
  return {
    get available() { return Boolean(mqtt); },
    enable() {
      if (!mqtt) { onState({ state: 'failed', message: 'MQTT.js n’a pas pu être chargé.' }); return false; }
      if (!link) link = createMqttLink({ mqtt, room, onState, onStatus });
      link.connect();
      return true;
    },
    disable() { link?.disconnect(); },
    /** @returns {boolean} true si le message est parti */
    sendResult(outcome, score, over = false) { return link ? link.publishGame(resultFor(outcome), score, over) : false; },
    get topics() { return link?.topics ?? null; },
  };
}
