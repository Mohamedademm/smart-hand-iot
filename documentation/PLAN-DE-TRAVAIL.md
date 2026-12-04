# Smart Hand Gesture Recognition – IoT — Plan de travail

> **Pour les agents d'exécution :** appliquer ce plan tâche par tâche (méthode Vortex : Boss planifie et juge, Dev et Design produisent, personne ne note son propre travail ; équivalent de `superpowers:subagent-driven-development`). Les cases `- [ ]` servent au suivi. **Pas de commit, de push ni de déploiement sans demande explicite de l'utilisateur.**

**Objectif :** livrer le MVP du cahier des charges v1.0 : une application web (caméra → MediaPipe → 0 à 5 doigts → dessin de la main) qui publie le geste en MQTT vers un ESP32 simulé sous Wokwi, lequel commande 3 LED (et un écran OLED facultatif).

**Architecture :** la reconnaissance tourne dans le navigateur (Wokwi n'a pas accès à la caméra). Le navigateur publie un JSON sur un broker MQTT public en WebSocket TLS ; l'ESP32 simulé s'y abonne en MQTT/TCP, valide chaque message, commande les LED et publie son état (retained + testament).

**Stack :** HTML5/CSS3/JavaScript (modules ES natifs, zéro build) · MediaPipe Tasks Vision 1.2.3 · MQTT.js 5.16.1 · Arduino C++ (ESP32, PubSubClient, ArduinoJson, Adafruit SSD1306 + GFX) · Wokwi · Node 24 (`node:test`).

**Spec :** `cahier-des-charges.pdf` (v1.0, novembre 2026) · **Contrat :** `CONTRAT-MQTT.md` · **Faits vérifiés :** `NOTES-TECHNIQUES.md`

## Contraintes globales (valeurs reprises du cahier des charges)

- Une seule main ; 0 à 5 doigts ; six gestes `FIST`, `ONE_FINGER`, `TWO_FINGERS`, `THREE_FINGERS`, `FOUR_FINGERS`, `OPEN_HAND`.
- Message JSON `{"fingers":1,"gesture":"ONE_FINGER","detected":true}` ; sujets `…/gesture` et `…/status` ; QoS 0 pour les gestes.
- Aucune main → l'interface affiche « Aucune main détectée » et **n'envoie pas de nouvelle commande de geste**.
- La vidéo n'est ni enregistrée ni envoyée ; traitement local ; consentement caméra ; HTTPS ou localhost ; TLS quand disponible.
- Aucun secret dans le code client ; broker public = données non sensibles et sujets difficiles à deviner.
- ESP32 : valider JSON, `0 ≤ fingers ≤ 5`, nom du geste autorisé ; ignorer les commandes inconnues ou mal formées.
- 15 à 30 images/s visées ; filtrage temporel ; reconnexion MQTT contrôlée ; erreurs caméra et MQTT affichées.
- Modules séparés : caméra, reconnaissance, MQTT, interface, ESP32. Interface responsive ; l'état n'est jamais porté par la couleur seule ; boutons tactiles larges.

## Points de vigilance (non listés par le CDC) et test qui les épingle

1. **Main tournée, inclinée ou en miroir** (main gauche/droite, vidéo « selfie ») : le comptage ne doit pas dépendre de l'orientation → T2.2 (`invariance rotation`, `inclinaison`, `miroir`).
2. **Doigt à moitié plié, image qui oscille entre deux comptes** → aucun va-et-vient d'état → T2.3 (`alternance 3/4`).
3. **Messages malformés ou hostiles sur un broker public** (JSON cassé, `fingers: 6`, nom incohérent, charge énorme) → rejetés, sorties inchangées → T2.1 (catalogue de 14 cas) et T1.2.
4. **Coupure du broker pendant l'usage ; publication hors ligne** → état « déconnecté », interface utilisable, aucune commande périmée mise en file → T2.4 (`publishGesture` renvoie `false`, pas de file).
5. **Caméra arrêtée puis relancée, périphérique débranché, onglet masqué** → pas de boucle en double, pas de flux orphelin → T4.1 (`cycles start/stop`, `track ended`).

## 1. Fiche projet

| | |
|---|---|
| Projet | Smart Hand Gesture Recognition – IoT (MVP v1.0) |
| Commanditaire | l'utilisateur (projet IoT personnel, sans autorisation de déploiement pour l'instant) |
| Orchestration | Claude (session principale) ; juge : agent `boss` |
| Dossier | `C:\Users\azizb\Desktop\poly\CS4\IOT\SMART-HAND-IOT` |
| Date du plan | 2026-11-29 |
| Statut | voir §13 |

## 2. Décisions de cadrage et écarts au CDC

| # | Décision | Justification | Statut |
|---|---|---|---|
| D1 | Racine `SMART-HAND-IOT/` identique au CDC §10, plus `tools/`, `tests/`, `package.json`, `README.md`. `esp32/` contient le sketch, `wokwi/` le diagramme **et** `libraries.txt` | le simulateur web compile avec ces trois fichiers | assumé |
| D2 | Zéro build : modules ES natifs, aucune dépendance npm | App Control bloque certains binaires, pas de Python ; moins de surface d'attaque | assumé |
| D3 | MediaPipe et MQTT.js chargés depuis jsDelivr (versions épinglées) ; modèle depuis Google Storage | rien à télécharger dans le dépôt ; copie locale hors ligne ≈ 23 Mo en amélioration | assumé |
| D4 | Sujets `smart-hand/<ROOM>/gesture` et `/status` (salle aléatoire de 64 bits) | CDC §7.2 donne `smart-hand/gesture` « par exemple » ; CDC §8 impose des sujets difficiles à deviner sur broker public | **écart assumé** |
| D5 | Table LED lue littéralement (2 doigts = LED 2 seule, 3 doigts = LED 3 seule, 4 = LED 1+2) | CDC §7.1 | **à confirmer** par l'utilisateur |
| D6 | Pas de main → aucune commande ; les LED gardent le dernier état | CDC §3/§4 ; amélioration proposée : extinction de sécurité après X s sans geste | assumé |
| D7 | Rafraîchissement du geste courant toutes les 2 s | QoS 0 peut perdre un message ; un ESP32 démarré tard se synchronise ; pas une « nouvelle commande » | assumé |
| D8 | L'écran OLED est réalisé **après** le MVP LED (T1.3) ; son échec ne bloque pas le MVP | CDC : composant facultatif ; demandé à l'origine par l'utilisateur (« afficher graphiquement la main ») | assumé |
| D9 | Statut ESP32 retained + testament + battement de 15 s ; l'interface passe « hors ligne » après 45 s | CDC §7.2 (sujet `status`) ; fiabilité | assumé |
| D10 | Panneau de test repliable (publier valide/invalide, sans caméra) | T11 et T12 doivent être jouables sans main ni outil externe | assumé |
| D11 | L'interface est en français | CDC en français | assumé |
| D12 | Tests : `node:test` (suites automatiques) + essais navigateur + simulation Wokwi ; les chiffres de précision sur mains réelles restent **non prouvés** tant qu'aucune vraie main n'est testée | honnêteté des preuves | assumé |

## 3. Architecture

```
 Caméra (PC / téléphone)
        │ flux vidéo — reste dans le navigateur
        ▼
 ┌────────────── Application web (HTML · CSS · JS) ───────────────┐
 │ camera.js → handDetection.js (MediaPipe) → gestureRecognition.js │
 │        → stabilizer.js → app.js → ui.js (compteur · nom · main)  │
 │                              └──► mqtt.js (MQTT.js, WSS 8884)   │
 └──────────────────────────────┬──────────────────────────────────┘
                                │ smart-hand/<ROOM>/gesture  (JSON · QoS 0)
                                ▼
                  Broker MQTT public (HiveMQ)  ──► smart-hand/<ROOM>/status (retained · LWT)
                                │ MQTT/TCP 1883
                                ▼
 ┌──────────── ESP32 DevKit simulé (Wokwi · Arduino C++) ─────────────┐
 │ valide le JSON → LED1 · LED2 · LED3 (GPIO 25 · 26 · 27) → OLED (option) │
 └────────────────────────────────────────────────────────────────────┘
```

Câblage Wokwi : LED1 verte GPIO 25, LED2 jaune GPIO 26, LED3 rouge GPIO 27, chacune avec une résistance de 220 Ω vers GND ; OLED SSD1306 I²C (SDA GPIO 21, SCL GPIO 22, adresse 0x3C).

## 4. Équipe, périmètres exclusifs, règles de fer

| Rôle | Agent | Écrit uniquement dans | N'édite jamais |
|---|---|---|---|
| Orchestrateur | Claude (session principale) | `esp32/**`, `wokwi/**`, `tools/**`, `documentation/**` (sauf `verdicts/`), `README.md`, `package.json`, `.claude/launch.json` | le code des agents Dev et Design (il demande la correction) |
| Dev | `dev` | `web-app/js/{config,messages,gestureRecognition,stabilizer,mqtt,camera,handDetection,app}.js`, `tests/**` | `index.html`, `css/`, `js/ui.js`, `js/handGraphic.js`, `assets/`, `esp32/`, `wokwi/`, `tools/`, `documentation/` |
| Design | `design` | `web-app/index.html`, `web-app/css/**`, `web-app/js/{ui,handGraphic}.js`, `web-app/assets/**` | les autres `js/`, `tests/`, `esp32/`, `wokwi/`, `tools/`, `documentation/` |
| Boss | `boss` | `documentation/verdicts/**` | tout le reste (lecture seule) |

Règles : un fichier = un seul propriétaire ; aucun secret dans les fichiers ni les messages ; tout test d'un correctif doit **échouer sans lui** (citer les noms des tests rouges, restaurer, vérifier par `cmp`) ; « prouvé / non prouvé / non vérifié » dit honnêtement ; aucun commit, push, `git checkout/stash/reset` ; aucun téléchargement sans l'accord de l'utilisateur (source, nom, taille).

## 5. Interfaces des modules (signatures figées)

```js
// js/config.js (Dev)
export const CONFIG;     // { room, roomPattern, topicPrefix, broker:{name,wsUrl},
                         //   mqtt:{keepaliveS,connectTimeoutMs,backoffMs:[1000,2000,4000,8000,15000],maxAttempts:8,refreshMs:2000,statusTimeoutMs:45000},
                         //   recognition:{openRatio,openAngleDeg,thumbRatio,thumbAngleDeg,confirmFrames:5,lostFrames:10},
                         //   mediapipe:{bundleUrl,wasmBase,modelUrl,numHands:1,minConfidence:0.5}, camera:{width:640,height:480,frameRate:30} }
export const GESTURES;   // [{count:0,id:"FIST",label:"Main fermée"}, …, {count:5,id:"OPEN_HAND",label:"Main ouverte"}] (figé)
export const LED_MAP;    // [[0,0,0],[1,0,0],[0,1,0],[0,0,1],[1,1,0],[1,1,1]]
export function topicsFor(room: string): { gesture: string, status: string };

// js/messages.js (Dev) — codes de rejet = CONTRAT-MQTT.md §5
export const MAX_PAYLOAD_BYTES = 256;
export function buildGestureMessage({ count, seq, session, now }): string;
export function validateGestureMessage(input: string | object): { ok: true, value } | { ok: false, reason: string };
export function parseStatusMessage(input: string | object): { ok: true, value: { state, event, fingers, gesture, leds, ack, rejected, reason, rssi, uptime } } | { ok: false, reason: string };

// js/gestureRecognition.js (Dev) — points isotropes {x,y,z} ; aucune comparaison de y absolue
export const LM;         // indices MediaPipe : WRIST, THUMB_CMC … PINKY_TIP
export function toIsotropic(imageLandmarks, width, height): Array<{x,y,z}>;
export function analyzeHand(landmarks, options?): { fingers: {thumb,index,middle,ring,pinky}, count: 0..5, gesture: string, metrics: object };
export function gestureFromCount(count): { count, id, label } | null;

// js/stabilizer.js (Dev)
export class GestureStabilizer {
  constructor({ confirmFrames = 5, lostFrames = 10 } = {});
  update(frame: { detected: boolean, count?: number }): { event: "found"|"lost"|"gesture"|null, handPresent: boolean, stableCount: number|null, candidate: number|null };
  reset(): void;
}

// js/mqtt.js (Dev) — `mqtt` = window.mqtt injecté (faux client en test)
export function createMqttLink({ mqtt, url, room, clientId, config, onState, onStatus, onLog, setTimer, clearTimer }): {
  connect(): void; disconnect(): void; retry(): void;
  publishGesture(count: number, opts?: { seq?: number }): boolean;   // false si non connecté ; QoS 0 ; jamais de file d'attente
  publishRaw(payload: string): boolean;                              // panneau de test
  readonly state: "idle"|"connecting"|"connected"|"reconnecting"|"failed"|"disconnected";
  readonly topics: { gesture: string, status: string };
};  // onState({ state, attempt, maxAttempts, message }) ; onStatus({ ok, value|reason })

// js/camera.js (Dev)
export function mapCameraError(err): { state: "denied"|"no-device"|"in-use"|"insecure"|"error", message: string };   // pur, testé
export function createCamera({ videoEl, mediaDevices, isSecureContext, onState }): {
  start({ deviceId?, facingMode? }): Promise<boolean>; stop(): void; listDevices(): Promise<Array<{deviceId,label}>>;
  readonly state: "idle"|"requesting"|"active"|"denied"|"no-device"|"in-use"|"insecure"|"error";
};

// js/handDetection.js (Dev)
export function createHandDetector({ importModule, config }): {
  init(): Promise<void>;                                             // GPU puis repli CPU
  detect(videoEl, timestampMs): { detected: boolean, landmarks: Array|null, worldLandmarks: Array|null, handedness: "Left"|"Right"|null, score: number|null };
  close(): void; readonly state: "idle"|"loading"|"ready"|"error";
};

// js/ui.js (Design) — createUi(document) ; chaque méthode est idempotente et ne lève jamais d'exception
export function createUi(doc = document): {
  setCamera({ state, message? }); setCameraDevices(devices, selectedId?);
  setModel({ state: "idle"|"loading"|"ready"|"error", message? });
  setDetection({ handPresent: boolean });
  setGesture(null | { count, id, label, fingers: {thumb,index,middle,ring,pinky} });
  setMqtt({ state, message?, attempt?, maxAttempts? });
  setDevice({ state: "unknown"|"online"|"offline", leds?: [0|1,0|1,0|1]|null, fingers?, gesture?, ack?, rejected?, rssi?, reason? });
  setConfig({ room, broker, topicGesture, topicStatus });
  addHistory({ time: Date, count?, label, kind: "gesture"|"hand-found"|"hand-lost"|"info"|"error" });
  setFps(n|null); setDebugMetrics(null|object); drawOverlay(null | { landmarks, mirrored });
  showError(message); clearError();
  getVideoElement(): HTMLVideoElement; getOverlayCanvas(): HTMLCanvasElement;
  on(event, handler): () => void;   // "camera:start"{deviceId?} "camera:stop" "camera:switch" "mqtt:toggle" "mqtt:retry"
};                                   // "room:change"{room} "test:publish"{count} "test:invalid"{name} "debug:toggle"{open}
// js/handGraphic.js (Design) : export function createHandGraphic(containerEl): { render(fingers|null, { label }) }
```

Constantes C++ lues par le test de cohérence (format exact imposé) :
`const char ROOM[] = "2f1bb9e723b02278";` · `const char* const GESTURE_NAMES[6] = {"FIST","ONE_FINGER","TWO_FINGERS","THREE_FINGERS","FOUR_FINGERS","OPEN_HAND"};` · `const uint8_t LED_MAP[6][3] = {{0,0,0},{1,0,0},{0,1,0},{0,0,1},{1,1,0},{1,1,1}};`

## 6. Plan de réalisation

Correspondance avec le CDC §11 : phase 1 → P0+P1 · phase 2 → P3+T4.1 · phase 3 → T2.2+T4.1 · phase 4 → T3.2 · phase 5 → T2.4+P1 · phase 6 → P1+P5 · phase 7 → P5+P6.

### Phase P0 — Préparation

- [x] **T0.1 Plan, contrat, notes techniques** (Orchestrateur, S) : `PLAN-DE-TRAVAIL.md`, `CONTRAT-MQTT.md`, `NOTES-TECHNIQUES.md`.
- [x] **T0.2 Squelette et outils** (Orchestrateur, S) : arborescence, `package.json`, `tools/serve.mjs`, `tools/mqtt-cli.mjs`, `tools/common.mjs`, `.claude/launch.json`. Preuve : aller-retour MQTT réel réussi avec `mqtt-cli`.
- [ ] **T0.3 Veille et audit des skills** (Boss, S) : candidats Wokwi/ESP32/MQTT ; verdict `verdicts/V1-skills.md` (licence, scripts, appels réseau, fichiers à copier, tailles, SHA). Aucun téléchargement sans l'accord de l'utilisateur.

### Phase P1 — Simulation Wokwi (Orchestrateur)

- [ ] **T1.1 Circuit** (S) : `wokwi/diagram.json` + `wokwi/libraries.txt` (PubSubClient, ArduinoJson, Adafruit SSD1306, Adafruit GFX Library). Critère : la simulation démarre sans erreur de câblage, 3 LED reconnaissables.
- [ ] **T1.2 Firmware MVP** (L) : `esp32/sketch.ino` — Wi-Fi `Wokwi-GUEST`, MQTT (tampon 512, keepalive 15, testament QoS 1 retained), reconnexion non bloquante, validation §5 du contrat (ArduinoJson), `LED_MAP`, limite de 10 messages/s, statut (`boot`, `applied`, `rejected`, `heartbeat`), journal série. Critères : 6 gestes valides → états LED attendus dans le statut et la console ; les 14 messages invalides du catalogue → rejetés avec la bonne raison, LED inchangées, `rejected` incrémenté ; arrêt de la simulation → `offline` publié par le broker. Preuve : `mqtt-cli` + console série.
- [ ] **T1.3 OLED (facultatif)** (M) : affichage graphique du geste reçu (main dessinée doigt par doigt, chiffre, nom, état MQTT). Critère : le MVP LED reste inchangé si l'écran est retiré.
- [ ] **T1.4 Preuves de simulation** (S) : captures et journaux dans `documentation/screenshots/`.

### Phase P2 — Logique web (agent Dev, en séquence T2.1 → T2.4)

- [ ] **T2.1 `config.js` + `messages.js`** (M). Tests (`tests/messages.test.mjs`, `tests/ledMapping.test.mjs`, `tests/consistency.test.mjs`) : 6 messages valides construits et revalidés ; les 14 cas du catalogue (`tools/mqtt-cli.mjs` → `BAD_PAYLOADS`) rejetés avec le **code exact** du contrat ; `parseStatusMessage` accepte un état valide, rejette JSON cassé / `leds` invalide ; `LED_MAP` conforme à la table ; **cohérence** : `ROOM`, `GESTURES` et `LED_MAP` identiques dans `config.js`, `tools/common.mjs` et `esp32/sketch.ino` (lu par expressions régulières, format du §5).
- [ ] **T2.2 `gestureRecognition.js`** (L). D'abord un assistant de test `tests/helpers/syntheticHand.mjs` : main anatomiquement plausible (21 points, mètres) paramétrée par état de chaque doigt, rotation 3D, miroir gauche/droite, échelle. Tests rouges puis vert : 32 combinaisons de doigts relues exactement ; 6 gestes du CDC ; rotation 0/90/180/270° dans le plan image ; inclinaison ±40° ; main gauche = main droite en miroir ; `toIsotropic` corrige un format 16:9 ; points invalides (moins de 21, `NaN`, `null`) → erreur explicite sans plantage ; `gestureFromCount` hors 0..5 → `null`. **Preuve de mutation** : changer un seuil (`openRatio`) → citer les noms des tests rouges → restaurer → `cmp`.
- [ ] **T2.3 `stabilizer.js`** (M). Tests : confirmation après 5 images identiques ; image isolée ignorée ; **alternance 3/4 sur 20 images** sans événement ; perte de main après 10 images (`lost`, plus de geste courant) ; retour de la main → nouvelle confirmation avant événement ; `reset()`. Mutation : `confirmFrames = 1` → tests rouges nommés.
- [ ] **T2.4 `mqtt.js`** (L). Tests avec faux client et minuteries injectées : connexion → `connected` ; abonnement au sujet d'état (QoS 1) ; réception d'un état valide → `onStatus` ; état malformé ignoré sans exception ; hors ligne → `publishGesture` = `false` et **aucune file** ; attentes de reconnexion 1/2/4/8/15 s, `failed` après 8 tentatives, `retry()` repart de zéro, `disconnect()` arrête les reconnexions ; aucun abonnement en double ; `publishRaw` limité au sujet `gesture`.

### Phase P3 — Interface (agent Design, parallèle à P2)

- [ ] **T3.1 `index.html` + `css/style.css`** (M) : zones du CDC §9 (en-tête avec indicateur général, aperçu caméra Démarrer/Arrêter + état d'autorisation, détection, compteur 0–5, nom du geste, main graphique, état IoT : MQTT/ESP32/LED, historique, panneau de test et panneau de débogage repliables) ; responsive 360–1440 px ; boutons ≥ 44 px ; états portés par texte **et** icône/forme ; focus visibles ; `aria-live` pour le geste ; `prefers-reduced-motion` respecté ; thème clair/sombre cohérent ; **aucun style en ligne** (CSP) ; charge `https://cdn.jsdelivr.net/npm/mqtt@5.16.1/dist/mqtt.min.js` (script classique) puis `js/app.js` (module) ; politique CSP du `NOTES-TECHNIQUES.md` §6 en `<meta>`.
- [ ] **T3.2 `js/handGraphic.js` + `js/ui.js`** (M) : main SVG dont chaque doigt est dessiné levé ou plié d'après `fingers` (poing = 5 doigts repliés, index seul, main ouverte…) ; implémentation complète de l'interface `Ui` du §5 ; textes en français : `Aucune main détectée`, `Main détectée`, `MQTT : connecté`, `ESP32 : en ligne`… ; messages d'erreur caméra explicites (refus avec marche à suivre, aucune caméra, caméra occupée, HTTPS requis) ; texte inséré uniquement par `textContent`.

### Phase P4 — Intégration web

- [ ] **T4.1 `camera.js`, `handDetection.js`, `app.js`** (Dev, L, après T2.x ; stub de `ui` en test). Tests : `mapCameraError` (`NotAllowedError`→`denied`, `NotFoundError`/`OverconstrainedError`→`no-device`, `NotReadableError`→`in-use`, contexte non sécurisé → `insecure`) ; **cycles start/stop/start** sans flux orphelin ; événement `ended` de la piste → état d'erreur ; `handDetection.init()` : échec GPU → repli CPU, échec réseau → état `error`. `app.js` : orchestre caméra → détecteur → `toIsotropic`/`analyzeHand` → stabilisateur → `ui` + `mqtt` ; publie sur changement confirmé, à la connexion et toutes les `refreshMs` si la main est présente ; **rien** sans main ; `?room=` (16 hex valides, sinon salle par défaut) ; `window.__smartHand` exposé **seulement** avec `?debug` ; boucle `requestVideoFrameCallback` avec repli `requestAnimationFrame`, un seul exemplaire de boucle ; FPS affiché ; timestamps strictement croissants.
- [ ] **T4.2 Revue d'intégration en navigateur** (Orchestrateur, M) : modules chargés sans erreur, politique CSP sans violation, `MediaPipe` initialisé (modèle + WASM), états caméra (refus), connexion WSS au broker, **journal réseau : aucune requête vidéo/image sortante**, rendu 375 × 812 ; corrections demandées au propriétaire du fichier.

### Phase P5 — Bout en bout

- [ ] **T5.1 Chaîne complète** (Orchestrateur, L) : page ↔ broker ↔ Wokwi : T11, T12, T13, T14 avec le panneau de test et `mqtt-cli`.
- [ ] **T5.2 Reconnaissance sur images réelles** (Orchestrateur, M, **sous autorisation de téléchargement**) : flux caméra simulé à partir de photos de mains (0 à 5 doigts) → détecteur MediaPipe réel → T03–T10 partiels. Sans autorisation : marqué « non vérifié ».
- [ ] **T5.3 T15 mobile** (Orchestrateur, S) : émulation 375 × 812 ; essai sur téléphone réel = utilisateur (page servie en HTTPS, hébergement sur accord).

### Phase P6 — Validation et livraison

- [ ] **T6.1 Documentation** (Orchestrateur, M) : `README.md` (installation, lancement, Wokwi pas à pas, salle, téléphone), `documentation/tests.md` (plan T01–T15 + résultats observés), captures.
- [ ] **T6.2 Verdict de Boss** (Boss, L) : relecture du code, revue de sécurité, critique de design, preuves « rouge sans correctif » rejouées, `verdicts/V2-final.md` (constat, preuve, PASS/FAIL, au moins une amélioration, reste à faire).
- [ ] **T6.3 Corrections** (propriétaires) puis suites relancées par l'orchestrateur.
- [ ] **T6.4 Mémoire et résumé** : décisions et verdicts enregistrés dans `memory/`, résumé final (fait, reste, suggestions).

## 7. Planning, chemin critique, jalons

Vagues : **V1 (parallèle)** T0.3 · T1.1–T1.2 · T2.1→T2.4 · T3.1–T3.2 → **V2** T4.1 · T1.3 · T1.4 → **V3** T4.2 · T5.1 · T5.2 · T5.3 → **V4** T6.1 · T6.2 → **V5** T6.3 · T6.4.

Chemin critique : T2.2 → T4.1 → T4.2 → T5.1 → T6.2 → T6.3.

| Jalon | Critère de sortie |
|---|---|
| M0 Plan validé | documents §0 présents, contrat figé |
| M1 Simulation | T1.2 : gestes valides appliqués, invalides rejetés (preuve série + statut) |
| M2 Logique | `npm test` vert ; preuves de mutation citées |
| M3 Interface | écran conforme au CDC §9 à 375 et 1280 px (captures) |
| M4 Intégration | chaîne web → broker → Wokwi sans intervention manuelle |
| M5 MVP validé | critères d'acceptation du CDC §12 : chacun « prouvé », « non prouvé » ou « non vérifié » ; verdict Boss PASS |

## 8. Stratégie de test et traçabilité

Pyramide : tests unitaires `node:test` (logique pure, sans réseau) → essais navigateur (interface, CSP, MediaPipe, MQTT WSS) → simulation Wokwi (firmware) → essais sur images réelles → essai de l'utilisateur devant sa caméra (acceptation finale T03–T10 et T15).

| Exigence | Tâches | Tests CDC | Preuve visée |
|---|---|---|---|
| EF-01 autorisation caméra | T3.2, T4.1 | T01, T02 | essai navigateur (refus) + `mapCameraError` |
| EF-02 démarrer/arrêter | T4.1 | T01 | cycles start/stop |
| EF-03 présence d'une main | T2.3, T4.1 | T03, T10 | stabilisateur + images réelles |
| EF-04 0 à 5 doigts | T2.2 | T04–T09 | 32 combinaisons synthétiques ; images réelles (T5.2) |
| EF-05 nom en temps réel | T3.2, T4.1 | T04–T09 | captures |
| EF-06 représentation graphique | T3.2 | T04–T09 | captures (6 états) |
| EF-07 publication MQTT | T2.1, T2.4, T4.1 | T11 | test unitaire + chaîne complète |
| EF-08 ESP32 reçoit et valide | T1.2 | T11, T12 | console série + statut |
| EF-09 LED | T1.2 | T13 | statut `leds` + capture Wokwi |
| EF-10 état caméra/MQTT/ESP32 | T3.2, T4.1 | T14 | captures |
| EF-11 erreurs main/connexion | T4.1 | T10, T14 | essai navigateur |
| EF-12 mobile | T3.1 | T15 | émulation 375 px ; téléphone réel = utilisateur |
| Performance 15–30 i/s | T4.1 | — | FPS affiché ; mesure sur flux simulé, sinon « non vérifié » |
| Précision / filtrage | T2.2, T2.3 | T04–T09 | suites synthétiques + mutation ; réel = T5.2 / utilisateur |
| Confidentialité | T4.2 | — | journal réseau sans vidéo ; aucun enregistrement |
| Sécurité | T1.2, T3.1, T4.2 | T12 | CSP, validation, `grep` de secrets, versions épinglées |
| Maintenabilité | T2.x, T4.1 | — | modules séparés conformes au §4 |

**Définition de « terminé »** pour une tâche : critères d'acceptation remplis, tests écrits avant le code, suites rejouées par l'orchestrateur, aucun fichier hors périmètre modifié, verdict de Boss (T6.2).

## 9. Registre des risques

| # | Risque | P | I | Mesure | Responsable |
|---|---|---|---|---|---|
| R1 | Seuils non calibrés sur de vraies mains → faux comptes | haute | haute | essais multi-orientations, stabilisateur, panneau de débogage des métriques, seuils dans `CONFIG`, images réelles (T5.2), essai utilisateur | Dev |
| R2 | MediaPipe 1.x (version majeure récente) : API ou chargement CDN | moy. | haute | version épinglée, repli 0.10.35, états d'erreur, test de chargement T4.2 | Orchestrateur |
| R3 | Broker public instable ou passerelle Wokwi lente | moy. | moy. | état affiché, reconnexion contrôlée, broker alternatif configurable des deux côtés, `mqtt-cli` pour tester le broker seul | Dev / Orch. |
| R4 | Simulation lente (≈ 3 % onglet masqué), file de compilation ≈ 35 s | haute | faible | onglet visible, `delay` court, essais groupés | Orchestrateur |
| R5 | Caméra du téléphone exige HTTPS | haute | moy. | message explicite, documentation d'hébergement statique (sur accord), téléphone-webcam en alternative | Design / Orch. |
| R6 | Salle devinée ou spam sur le broker public | faible | moy. | salle 64 bits, validation stricte, limite de débit, aucune donnée sensible, broker privé en évolution | Orchestrateur |
| R7 | CDN indisponible ou compromis | faible | haute | versions épinglées, CSP ; SRI et copie locale en amélioration | Boss |
| R8 | Dérive du contrat JS ↔ C++ | moy. | haute | contrat unique, test de cohérence, catalogue de messages invalides partagé | Orchestrateur |
| R9 | Ambiguïté de la table LED (CDC §7.1) | moy. | faible | lecture littérale, une seule table à changer, confirmation demandée | Orchestrateur |
| R10 | Éclairage insuffisant, main hors champ | moy. | moy. | seuil de confiance 0.5, message d'aide, conseils dans le README | Design |
| R11 | Machine sans Python, binaires bloqués | haute | faible | Node seul, zéro build | Orchestrateur |
| R12 | Statut « en ligne » périmé sur le broker | moy. | faible | testament + battement 15 s + délai 45 s côté interface | Dev / Orch. |

## 10. Sécurité et confidentialité (liste de contrôle pour Boss)

- [ ] Aucun secret ni identifiant dans le dépôt (`grep` des motifs usuels).
- [ ] CSP active ; aucun `eval`, aucun `innerHTML` sur des données reçues ; messages d'état affichés par `textContent`.
- [ ] Validation stricte des messages des deux côtés ; limite de taille et de débit ; champs inconnus ignorés.
- [ ] Aucune image ni vidéo stockée ou envoyée (journal réseau) ; la caméra s'arrête à l'arrêt demandé.
- [ ] Bibliothèques épinglées (MQTT.js ≥ 5.16.1) ; versions et dates vérifiées.
- [ ] Serveur local limité à 127.0.0.1, sans listage de dossier, protégé contre la traversée de chemin.
- [ ] Broker public signalé comme tel dans l'interface et le README.

## 11. Skills, outils et téléchargements

- **Déjà installés et utilisés :** frontend-design, design-skills (accessibility-audit, design-critique, ux-writing), improve-ui, `/web-interface-guidelines`, performance et core-web-vitals, superpowers (TDD, vérification, plans), claude-security / code-review et les skills OWASP (revue de Boss), Context7 (documentation MediaPipe et MQTT.js, déjà consultée).
- **Candidats audités par Boss (T0.3) :** `wokwi/skills` (officiel, exige le CLI Wokwi et un jeton : peu utile pour le simulateur web), skills ESP32/MQTT communautaires (qualité à vérifier). Règle : copie manuelle de fichiers `.md` depuis un commit épinglé, aucun script exécuté, accord de l'utilisateur avec source, nom et taille.
- **Installé le 2026-12-02, sur autorisation de l'utilisateur :** `esp32-mqtt-and-cloud` (4 399 o, MIT, SHA épinglé `bcf3fe0d…`, empreintes vérifiées, relu en entier) dans `.claude/skills/` du dossier IOT. Rien d'autre n'est téléchargé (les CDN sont chargés par le navigateur à l'exécution).

## 12. Livrables (CDC §13)

- [ ] Code source complet de l'application web — `web-app/`
- [ ] Projet Wokwi avec diagramme — `wokwi/diagram.json`, `wokwi/libraries.txt`
- [ ] Programme Arduino C++ — `esp32/sketch.ino`
- [ ] Configuration et description des sujets MQTT — `documentation/CONTRAT-MQTT.md`
- [ ] Documentation d'installation et de lancement — `README.md`
- [ ] Rapport des tests avec résultats observés — `documentation/tests.md`
- [ ] Captures d'écran de l'interface et de la simulation — `documentation/screenshots/`
- [ ] Démonstration du fonctionnement complet — scénario pas à pas dans le README + essai de l'utilisateur

## 13. Suivi d'avancement

| Phase | État |
|---|---|
| P0 Préparation | fait ; audit des skills : `verdicts/V1-skills.md` (un seul candidat retenu, en attente d'autorisation) |
| P1 Wokwi | fait et prouvé en simulation (T1.1–T1.4) |
| P2 Logique web | fait, 54 tests verts (code écrit par l'orchestrateur : agent Dev coupé par la limite d'usage) |
| P3 Interface | fait (HTML/CSS par Design, ui.js et handGraphic.js par l'orchestrateur) |
| P4 Intégration | fait ; MediaPipe chargé, MQTT WSS prouvé |
| P5 Bout en bout | partiel : trajets prouvés séparément ; images réelles et téléphone non vérifiés |
| P6 Validation | verdict Boss `verdicts/V2-final.md` : FAIL conditionnel ; défauts B1 à B3 corrigés le 2026-12-01 (rejeu de `npm test` : 54/54) ; **nouveau verdict à demander** |
