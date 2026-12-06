# Notes techniques vérifiées (2026-11-29)

Faits contrôlés le jour même (registre npm, jsDelivr, documentation officielle, essais réels). À relire avant toute mise à jour de version.

## 1. Bibliothèques du navigateur (CDN, versions épinglées)

| Élément | Version | URL | Taille | Remarque |
|---|---|---|---|---|
| MQTT.js | **5.16.1** (14 oct. 2026) | `https://cdn.jsdelivr.net/npm/mqtt@5.16.1/dist/mqtt.min.js` | 340 797 o | script classique, expose `window.mqtt`. Ne pas descendre sous 5.16.x : 6 avis de sécurité corrigés en 5.16.0. |
| MediaPipe Tasks Vision | **1.2.3** (11 nov. 2026) | `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/vision_bundle.mjs` | 155 990 o | module ES, import dynamique. Licence Apache-2.0. |
| WASM MediaPipe | 1.2.3 | `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm` | 2 × 14,7 Mo | `FilesetResolver` choisit le fichier. |
| Modèle Hand Landmarker | float16 v1 | `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task` | 7 819 105 o | CORS ouvert. |

Les quatre URL répondent `200` avec `access-control-allow-origin: *` (HEAD vérifié). Repli si la 1.x pose problème : `@mediapipe/tasks-vision@0.10.35` (27 avr. 2026, même API). Rien n'est téléchargé dans le dépôt : le navigateur charge ces fichiers à l'exécution (copie locale hors ligne = amélioration, ~23 Mo, sur autorisation).

## 2. API MediaPipe (documentation officielle)

```js
const { FilesetResolver, HandLandmarker } = await import(BUNDLE_URL);
const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
const landmarker = await HandLandmarker.createFromOptions(fileset, {
  baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },   // repli "CPU" si l'init échoue
  runningMode: "VIDEO", numHands: 1,
  minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
});
const res = landmarker.detectForVideo(videoEl, timestampMs);     // timestamp strictement croissant
// res.landmarks[h][i]      {x,y,z} normalisés (x,y ∈ [0,1], non isotropes : x/largeur, y/hauteur)
// res.worldLandmarks[h][i] {x,y,z} en mètres, isotropes, origine = centre de la main
// res.handedness[h][0].categoryName "Left"|"Right" (le Web expose aussi `handednesses`) — inversé si l'image est en miroir
landmarker.close();
```
Il n'y a pas de mode LIVE_STREAM sur le Web : appeler `detectForVideo` une fois par image (`requestVideoFrameCallback` si disponible, sinon `requestAnimationFrame`) et ignorer les images au même timestamp.

Points de repère (21) : `WRIST 0` · pouce `CMC 1, MCP 2, IP 3, TIP 4` · index `MCP 5, PIP 6, DIP 7, TIP 8` · majeur `9, 10, 11, 12` · annulaire `13, 14, 15, 16` · auriculaire `17, 18, 19, 20`.

## 3. API MQTT.js 5.x (navigateur)

`mqtt.connect(url, opts)` → client. Options retenues : `clientId`, `keepalive: 30`, `connectTimeout: 8000`, `clean: true`, `queueQoSZero: false` (pas de commande périmée), `resubscribe: true`, **`reconnectPeriod: 0`** (la reconnexion contrôlée est gérée par l'application : attentes 1 s, 2 s, 4 s, 8 s puis 15 s, 8 tentatives maximum, bouton « Réessayer »). Événements : `connect`, `close`, `offline`, `error`, `message(topic, payload, packet)` ; `payload` est un `Uint8Array` (décoder avec `TextDecoder`). `publish(topic, msg, {qos, retain}, cb)`, `subscribe(topic, {qos}, cb)`, `end(force, cb)`.

## 4. Valeurs de départ de la reconnaissance (à calibrer sur mains réelles)

Aucune de ces valeurs n'est validée sur de vraies mains : elles viennent de proportions anatomiques usuelles et sont isolées dans `CONFIG.recognition`. Travailler en coordonnées **isotropes** (`worldLandmarks`, sinon `x·largeur, y·hauteur, z·largeur`) et n'utiliser que des distances et des angles (aucune comparaison de `y` absolue : il faut fonctionner main inclinée ou à l'envers).

| Doigt | Règle de départ |
|---|---|
| index, majeur, annulaire, auriculaire | ouvert si `dist(TIP, WRIST) / dist(PIP, WRIST) ≥ 1,05` **et** angle `MCP–PIP–TIP ≥ 130°` |
| pouce | ouvert si `dist(TIP, PINKY_MCP) / dist(INDEX_MCP, PINKY_MCP) ≥ 1,1` **et** angle `MCP–IP–TIP ≥ 140°` (rotation du pouce : on mesure l'écartement par rapport à la paume, pas sa hauteur) |
| filtre temporel | geste confirmé après 5 images identiques ; main perdue après 10 images sans détection |

Le nombre de doigts = nombre de doigts ouverts (le pouce compte) ; le geste est déterminé par ce nombre seul (`GESTURES[count]`).

## 5. Wokwi (vérifié par essais réels)

- Carte : `board-esp32-devkit-c-v4` (id `esp`). Wi-Fi : SSID `Wokwi-GUEST`, mot de passe vide, canal 6 (`WiFi.begin("Wokwi-GUEST", "", 6)`).
- Essai du 29/11/2026, compte gratuit, sans connexion : compilation ≈ 35 s dans la file gratuite ; Wi-Fi OK ; MQTT OK vers `broker.hivemq.com:1883` ; un message publié depuis le PC (`mqtt-cli`) est arrivé dans la console série.
- La passerelle privée (`host.wokwi.internal`) est réservée aux comptes payants : inutile ici.
- Bibliothèques : gestionnaire de bibliothèques du simulateur (bouton « + »), qui écrit `libraries.txt` (un nom par ligne, `nom@version` pour épingler). `PubSubClient` disponible.
- Simulation à ≈ 3 % de vitesse quand le panneau navigateur est masqué ; garder l'onglet visible pour accélérer.
- Édition scriptée possible via Monaco : `monaco.editor.getModels()` expose `vfs:sketch.ino`, `vfs:diagram.json`, `vfs:libraries.txt` ; la sortie série se lit dans le texte de la page.
- Sauvegarder un projet sur wokwi.com demande un compte (l'utilisateur doit se connecter lui-même).

## 6. Politique de sécurité du contenu (point de départ de `index.html`, à valider en navigateur)

```
default-src 'self'; script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval';
connect-src 'self' https://cdn.jsdelivr.net https://storage.googleapis.com wss://broker.hivemq.com:8884 wss://broker.emqx.io:8084;
img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self'; worker-src 'self' blob:;
object-src 'none'; base-uri 'none'; form-action 'none'
```
Conséquence : **aucun style en ligne** (`style="…"` ou `setAttribute('style')`) ; utiliser des classes et `element.style.setProperty(...)` (autorisé). Si MediaPipe exige une ouverture supplémentaire, l'orchestrateur ajuste la politique après essai en navigateur.

## 7. Contraintes de la machine

Pas de Python (raccourci du Microsoft Store seulement) ; Node 24 disponible ; certains binaires natifs sont bloqués par App Control : projet **sans build** et sans dépendance npm.

## Erreurs rouges attendues dans la console (MediaPipe)

`Connecting to 'https://odml.pa.googleapis.com/v1/log' violates the following Content Security Policy directive` : MediaPipe tente d'envoyer des journaux d'usage à Google. Depuis le 2026-12-06, `web-app/js/noTelemetry.js` court-circuite cette requête (réponse vide 204) avant le réseau : plus d'erreur rouge, et rien ne part chez Google. La CSP (`connect-src`) reste le filet de sécurité et bloque : la détection fonctionne (« Graph successfully started running ») et rien ne part chez Google. Ne pas ajouter ce domaine à la CSP. Les avertissements `OpenGL error checking is disabled` et `NORM_RECT without IMAGE_DIMENSIONS` viennent de la bibliothèque et sont sans effet.

## Bibliothèques Wokwi épinglées (2026-12-04)

ArduinoJson 7.4.3, PubSubClient 2.8.0, Adafruit SSD1306 2.5.18, Adafruit GFX Library 1.12.6 (la 2.0.0, sortie récemment, n'est pas utilisée : changement de version majeure non testé). Le croquis complet compile et démarre avec ces versions sur wokwi.com (compilation gratuite, ~35 s). Wokwi ne fixe pas les dépendances indirectes (Adafruit BusIO).
