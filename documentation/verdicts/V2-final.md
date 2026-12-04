# Verdict V2 (T6.2) : revue finale du MVP Smart Hand Gesture Recognition - IoT

Date : 2026-12-01 · Juge : Boss (relecteur indépendant) · Périmètre lu : `web-app/js/*.js`, `index.html`, `css/style.css`, `esp32/sketch.ino`, `wokwi/*`, `tools/*.mjs`, `tests/*.mjs`, `README.md`, `documentation/{PLAN-DE-TRAVAIL,CONTRAT-MQTT,tests}.md`, CDC (`pdftotext`).
Règle d'engagement respectée : projet lu seul ; mutations jouées sur une copie dans le dossier temporaire de session ; serveur local lancé sur 127.0.0.1:5199 puis arrêté ; aucun accès à Wokwi, au broker ni à la caméra. Le code JS a été écrit par l'orchestrateur (Dev coupé), `index.html`/`style.css` par Design : ce verdict est donc la seule relecture indépendante du JS.

## VERDICT : **FAIL (conditionnel)**

Le socle est sain (54/54 verts, mutation confirmée, validation JS/C++ cohérente, aucune faille de sécurité exploitable, CSP correcte, serveur local sain). Mais **3 défauts bloquants** de correction apparaissent à la lecture ; ils seront visibles dès le premier essai avec une vraie main, et leurs correctifs sont courts. Après correction de B1 à B3 et rejeu de `npm test`, le verdict peut passer à PASS (conditionné, comme toujours, à l'accord de l'humain et à l'essai devant une vraie caméra, qui reste non prouvé).

## 1. Constat

- Contenu : application web modulaire (camera, handDetection, gestureRecognition, stabilizer, mqtt, messages, ui, handGraphic, app), sketch ESP32 (validation ArduinoJson, 3 LED, OLED, statut retained + LWT), outils Node sans dépendance (`serve.mjs`, `mqtt-cli.mjs`), 54 tests `node:test`, documentation et captures.
- Honnêteté de `tests.md` : globalement bonne (T01/T03 non vérifiés, T04-T10 partiels, limite « mains synthétiques » déclarée). Écarts relevés en section 6.
- Aucune vraie main n'a été testée : la précision de comptage (critère MVP n°2) est **non prouvée**.

## 2. Preuves rejouées

| Vérification | Commande / fichier | Résultat |
|---|---|---|
| Suite complète | `npm test` | `tests 54, pass 54, fail 0` (174 ms) |
| Mutation `confirmFrames: 5 -> 1` (copie temporaire) | `sed` sur `config.js` copié, `node --test "tests/*.test.mjs"` | `pass 50, fail 4` : `confirme un geste après 5 images identiques`, `une image isolée ne change pas le geste confirmé`, `alternance 3/4 sur 20 images : aucun changement après la confirmation initiale`, `retour de la main : « found » puis nouvelle confirmation avant tout geste`. Restauré, `cmp` identique, retour à 54/54. **Citation de tests.md confirmée.** |
| Mutation `openRatio 1.05 -> 0.3` | idem | `pass 54, fail 0` : aucun rouge, **confirmé** (critère de rapport non prouvé utile) |
| Mutation `openAngleDeg 130 -> 10` (non testée par l'orchestrateur) | idem | `pass 54, fail 0` : le critère d'angle n'est pas protégé non plus ; chacun des deux critères masque l'autre sur les mains synthétiques |
| Mutation `thumbRatio 1.1 -> 0.2` | idem | `pass 45, fail 9` : le pouce, lui, est protégé |
| Serveur : traversée de chemin | `curl --path-as-is` sur 127.0.0.1:5199 | `/%2e%2e/package.json` 404 ; `/..%2f..%2fpackage.json` 403 ; `/..%5c..%5cpackage.json` 403 ; `/%00` 400 ; `/%ZZ` 400 ; `/css/` et `/js` 404 (pas de listage) ; POST 405. En-têtes : `nosniff`, `no-store`, `Referrer-Policy`, `Permissions-Policy: camera=(self)`. `/index.html::$DATA` répond 200 (flux de données Windows, reste dans `web-app/`, sans impact) |
| Secrets / sinks dangereux | grep `password\|secret\|token\|api[_-]?key\|bearer` ; grep `innerHTML\|eval\|new Function\|style=` | seul `WIFI_PASSWORD[] = ""` (réseau ouvert Wokwi-GUEST) ; **aucun** `innerHTML`, `eval`, `style=` dans `web-app/` |

## 3. Défauts BLOQUANTS (avec correctif attendu)

### B1. Double boucle de détection après arrêt puis redémarrage de la caméra (probable, non prouvé en navigateur)
- Où : `web-app/js/app.js:98-104` (`schedule`, `startLoop`, `stopLoop`) ; déclencheurs : `camera:stop` puis `camera:start`, `camera:switch` (`app.js:123`), piste `ended` (`camera.js:45`).
- Cause : `stopLoop` met `running = false` mais ne désarme pas le rappel `requestVideoFrameCallback` déjà posé. Sans image (`srcObject = null`) ce rappel reste en attente ; `startLoop` en pose un second. À la reprise des images, les deux rappels trouvent `running === true`, rappellent chacun `schedule()` : deux boucles permanentes, chaque image est analysée deux fois, le stabilisateur compte deux images par image (5 images de confirmation = 2,5 images réelles), le FPS affiché double. Le plan (T4.1) exigeait « un seul exemplaire de boucle » ; **aucun test ne le couvre** (`app.js` n'est pas importable sous Node).
- Correctif précis : jeton de génération.
  ```js
  let loopGen = 0;
  function frame(g) { if (!running || g !== loopGen) return; schedule(g); /* ... corps inchangé ... */ }
  function schedule(g) { const cb = () => frame(g); video.requestVideoFrameCallback ? video.requestVideoFrameCallback(cb) : requestAnimationFrame(cb); }
  function startLoop() { if (running) return; running = true; loopGen += 1; stab.reset(); startRefresh(); schedule(loopGen); }
  function stopLoop() { /* garde existante */ loopGen += 1; /* puis le reste inchangé */ }
  ```
  Test à ajouter (doit être rouge sans le correctif) : extraire la boucle dans un module injectable (`loop.js`, fabrique avec `video` factice contenant un registre de rappels) ; scénario start, stop, start, déclencher tous les rappels en attente : `detect` appelé **une** fois par image. Nom suggéré : `boucle : start/stop/start -> un seul exemplaire actif`.

### B2. Gestes périmés publiés quand la détection est suspendue (onglet masqué ou flux figé)
- Où : `web-app/js/app.js:62-63` (`publishCurrent`, minuterie `setInterval` toutes les 2 s) ; aucun traitement de `visibilitychange` (grep : absent).
- Cause : la minuterie continue quand l'onglet est masqué (les rappels vidéo/`requestAnimationFrame` s'arrêtent, `setInterval` seulement ralenti). Le stabilisateur reste « présent » avec le dernier geste, qui est republié indéfiniment alors que plus aucune image n'est analysée. Or le README exige de garder **l'onglet Wokwi visible** : avec deux onglets dans une même fenêtre, la page caméra est masquée et la démonstration échoue silencieusement. Cela contredit aussi CDC §4 (pas de commande sans main) et le point de vigilance n°5 du plan (« onglet masqué »).
- Correctif précis :
  1. `let lastFrameAt = 0;` mis à jour dans `frame()` juste après `detector.detect` (`app.js:70`) ;
  2. `publishCurrent` (`app.js:62`) : ajouter la condition `performance.now() - lastFrameAt < 500` ;
  3. `document.addEventListener('visibilitychange', () => { if (document.hidden && running) { stab.reset(); ui.setGesture(null); ui.setDetection({ handPresent: false }); hist('Onglet masqué : détection suspendue'); } });`
  4. README §2 et §7 : demander deux fenêtres côte à côte.
  Test (rouge sans correctif) : prédicat pur `isFresh(now, lastFrameAt, maxAge)` dans un module testé, plus scénario « plus d'image depuis 600 ms -> `publishCurrent` ne publie pas ».

### B3. Squelette de l'aperçu caméra à l'envers de la vidéo (miroir non appliqué à la couche de dessin)
- Où : `web-app/css/style.css:433` (`.video-frame.is-mirrored video { transform: scaleX(-1); }` : seule la balise `video` est inversée) ; `web-app/js/ui.js:173-182` (`drawOverlay` ignore le paramètre `mirrored` prévu au §5 du plan) ; `app.js:80` ne le transmet pas.
- Effet : la vidéo est affichée en miroir (usage « selfie ») mais le canvas reçoit des repères en coordonnées non inversées : les points et segments apparaissent du côté opposé à la main réelle. Retour visuel faux dès la première main (EF-03/EF-04, critère « la caméra fonctionne » ressenti comme cassé).
- Correctif précis : ajouter dans `style.css` `.video-frame.is-mirrored canvas { transform: scaleX(-1); }` (sélecteur à fusionner avec la ligne 433). Aucun changement JS. Vérification : essai visuel avec une vraie main (ou image fixe) ; le texte du CDC n'impose pas le miroir, donc l'alternative est de retirer `is-mirrored` de `index.html:66`.

## 4. Revue de correction (autres constats, non bloquants)

JS (par fichier) :
- `app.js:111-118` : `startCamera` poursuit après un `camera:stop` pendant le chargement du modèle (le bouton affiche « Arrêter » pendant ce temps) : `startLoop()` et `link.connect()` s'exécutent caméra arrêtée ; `init()` rappelé pendant `loading` retourne tout de suite et `setModel('ready')` s'affiche trop tôt (`handDetection.js:11`). Correctif : après `await detector.init()`, `if (camera.state !== 'active') return;` ; faire retourner à `init()` la promesse en cours.
- `app.js:53-54` : chaque confirmation `applied` est inscrite dans l'historique. Avec le rafraîchissement de 2 s (D7), l'historique (8 lignes) se remplit toutes les 16 s de « ESP32 : LED 100 pour ONE_FINGER » et chasse les vrais événements. Correctif : n'ajouter la ligne que si `leds`/`gesture` diffèrent du dernier état connu.
- `mqtt.js:35-36` : `open()` appelle `closeClient()` **avant** `++gen`. Si un faux client (ou une version de MQTT.js) émet `close` de façon synchrone, l'ancien gestionnaire (`mine === gen`) déclenche un `scheduleRetry` parasite. Correctif : `gen += 1` avant `closeClient()`. Test : faux client dont `end()` émet `close` immédiatement, vérifier qu'aucun minuteur n'est posé.
- `ui.js:99-103` / `app.js:89-92` : `setGesture` est rappelé à **chaque image** quand le geste est stable ; il réécrit `#gesture-live` (région `aria-live="polite"`, `index.html:114`) et rerend le SVG. Une réécriture de texte identique remplace le nœud texte et peut être réannoncée par certains lecteurs d'écran ; au minimum 30 mutations DOM/s inutiles. Correctif : mémoriser le dernier `{count, fingers}` et ne rien écrire s'il est inchangé.
- `stabilizer.js`, `gestureRecognition.js`, `camera.js`, `messages.js` : pas de bug de logique trouvé. `camera.js` gère bien `token` (arrêt pendant `requesting`), `ended`, double démarrage ; `stabilizer` : alternance et perte conformes aux tests. Réserve : `analyzeHand` préfère `worldLandmarks` (`app.js:74`) alors que les tests n'exercent que des points synthétiques en mètres : le chemin `toIsotropic` (repli) n'est jamais emprunté en pratique et la décision « world en priorité » n'est pas dans la liste D1-D12.
- Aucune fuite de minuterie constatée : `refreshTimer` est nettoyé (`app.js:63,102`), minuterie de reconnexion nettoyée dans `connect`/`disconnect` (`mqtt.js:61-62`) ; seul le `setInterval` de 5 s (`app.js:58`) est global, acceptable pour une page unique.

Cohérence JS ↔ C++ (lecture croisée `messages.js` / `sketch.ino:131-173`) :
- Codes de rejet et ordre : identiques (`too_big`, `bad_json`, `not_object`, `bad_fingers`, `bad_gesture`, `mismatch`, `bad_detected`, `bad_seq`). Table LED, noms de gestes, salle : identiques et vérifiés par test (constantes uniquement ; la **logique** C++ n'est pas testée automatiquement).
- Écart 1 : `rate` est contrôlé **en premier** côté C++ (`sketch.ino:133-134`) alors que le contrat §5 le liste en 9e. Documenter ou aligner.
- Écart 2 : `{"fingers":1.0,...}` est accepté par `validateGestureMessage` (`JSON.parse("1.0") === 1`, `Number.isInteger` vrai, `messages.js:32`) mais ArduinoJson stocke `1.0` en flottant et `is<int>()` est faux : rejet `bad_fingers` côté ESP32 (raisonnement, non rejoué sur Wokwi). Même cas pour `seq`. Contrat §3 dit « pas de flottant » : le validateur JS (oracle des tests) est donc plus permissif. Ajouter le cas `fingers-1.0` au catalogue et le déclarer dans le contrat.
- Écart 3 : imbrication profonde (> 10 niveaux) : `bad_json` côté ArduinoJson, `not_object` côté JS. Les deux rejettent ; code différent.
- Écart 4 : `seq` > 2147483647 est rejeté (JS `MAX_SEQ`, C++ `int32_t`) mais le contrat §3 ne donne pas de borne haute.
- Écart 5 : au-delà de ~460 octets, PubSubClient (tampon 512) ne livre même pas le message au rappel : ni `rejected` ni statut ; `too_big` n'est donc observable que de 257 à ~460 octets. Sans impact sur les sorties.

ESP32 (`sketch.ino`) :
- `sketch.ino:47` : `uint8_t rateWindowCount` : à l'inondation (>= 256 messages dans la seconde) le compteur déborde et laisse repasser 10 messages par cycle. Correctif : `if (rateWindowCount < 255) rateWindowCount++`.
- Chaque message rejeté (y compris `rate`) publie un statut retained de ~200 octets : une inondation sur le sujet public est amplifiée en inondation de statuts. Correctif : ne pas publier de statut pour `rate`, ou 1 statut de rejet par seconde.
- `sketch.ino:184-187` : commentaire « 2 s, 4 s, 8 s puis 10 s » inexact : le décalage est plafonné à 2, le maximum réel est 8 s.
- Pas de débordement : `snprintf` borné, sérialisation vers `buf[256]` bornée (troncature, jamais de dépassement), taille d'entrée contrôlée avant `deserializeJson`, tampon MQTT 512. Publier dans le rappel est sans risque ici (le `payload` n'est plus lu après `publishStatus`). OLED : le texte « MQTT OK » à y = 57 dépasse l'écran de 1 px (cosmétique).
- `wokwi/libraries.txt` : `ArduinoJson` non épinglé ; le sketch utilise l'API v7 (`JsonDocument`, `to<JsonArray>()`) : une résolution en v6 casserait la compilation.

## 5. Revue de sécurité

- Secrets : aucun. Réseau Wokwi-GUEST ouvert, broker sans identifiants (public, déclaré partout).
- CSP (`index.html:5`) : cohérente avec ce qui est chargé : `script-src` jsDelivr + `'wasm-unsafe-eval'` (MediaPipe WASM, import dynamique du bundle), `connect-src` jsDelivr + Google Storage (modèle) + `wss://broker.hivemq.com:8884` (MQTT.js), `worker-src blob:`, `style-src 'self'` (aucun style en ligne : confirmé par grep), `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`. Test navigateur : aucune violation (tests.md). Limites : `frame-ancestors` impossible en `<meta>` (pas d'en-tête CSP sur `serve.mjs` : clic-jacking possible en théorie, sans enjeu ici) ; **aucun SRI** sur `mqtt.min.js` ni sur le bundle MediaPipe (risque R7 connu, version épinglée seulement).
- Données reçues : statut MQTT validé (`parseStatusMessage`, 256 octets max, chaînes tronquées à 40) et affiché uniquement par `textContent` ; aucun `innerHTML`. `?room=` borné par `^[0-9a-f]{16}$` : pas d'injection de caractère générique de sujet. `window.__smartHand` seulement avec `?debug`.
- Broker public : la salle par défaut `2f1bb9e723b02278` est **écrite dans le dépôt et dans `tests.md`** ; elle ne protège donc rien dès que le dépôt est partagé (n'importe qui peut piloter les LED simulées ou usurper le statut). Acceptable pour une démonstration, à régénérer avant tout partage.
- Serveur `serve.mjs` : traversée refusée (voir tableau), GET/HEAD seulement, écoute 127.0.0.1 par défaut. Réserves mineures : pas de `realpath` (un lien symbolique dans `web-app/` sortirait du dossier), pas de contrôle de l'en-tête `Host` (DNS rebinding : sans impact, contenu statique non sensible).
- `mqtt-cli.mjs` : outil de test en clair sur 1883 vers le broker public : sans secret, acceptable.
- Pentest dynamique (Strix) : **non exécuté** et non nécessaire à ce stade (pas de service exposé, pas de secret) ; à rejouer en environnement isolé si un hébergement HTTPS est décidé.

## 6. Conformité au CDC

| Exigence | État | Remarque |
|---|---|---|
| EF-01 autorisation caméra | partiel | refus prouvé (T02) ; acceptation non vérifiée (T01) |
| EF-02 démarrer/arrêter | conforme au code, test unitaire des cycles caméra ; **boucle de détection défectueuse au redémarrage (B1)** |
| EF-03 présence d'une main | non prouvé sur vraie main ; retour visuel faux (B3) |
| EF-04 0 à 5 doigts | partiel : synthétique seulement ; seuils non calibrés |
| EF-05 nom en temps réel | conforme au code |
| EF-06 représentation graphique | conforme (SVG par doigt) ; captures prises hors détection réelle (la capture « un doigt » montre « Détection à l'arrêt » : geste injecté, à légender) |
| EF-07 publication | prouvé par segments ; trajet page vers ESP32 d'une seule traite non rejoué |
| EF-08 / EF-09 ESP32, LED | prouvé selon `tests.md` (non rejoué par Boss : Wokwi non accessible) ; lecture du code concordante |
| EF-10 états visibles | conforme (icône + texte + couleur) |
| EF-11 erreurs | conforme au code ; **B2** fausse l'état « aucune main » quand l'onglet est masqué |
| EF-12 mobile | partiel (émulation 375 px ; téléphone réel non vérifié) |
| NFR performance 15-30 i/s | **non vérifié et absent de `tests.md`** |
| NFR confidentialité (aucun envoi vidéo) | cohérent par lecture (aucun `fetch`/`WebSocket` hors MQTT, MediaPipe local) ; le « journal réseau » annoncé au plan (T4.2) n'est pas reporté dans `tests.md` |
| Critères MVP n°2 (six états reconnus) | **NON PROUVÉ** |
| Livrables §13 | code, Wokwi, sketch, contrat, README, `tests.md`, captures : présents. « Démonstration » = scénario écrit uniquement (pas d'enregistrement) |

Écarts non documentés : `PLAN-DE-TRAVAIL.md` §6/§12/§13 est périmé (cases non cochées, phases « à faire », T0.3 « en cours » alors que `V1-skills.md` existe) ; commentaires obsolètes renvoyant à `tests/consistency.test.mjs` (`config.js:2`, `common.mjs:1`) qui n'existe pas (fusionné dans `messages.test.mjs`) ; `package.json:13` annonce Node >= 20 mais `node --test "tests/*.test.mjs"` (motif entre guillemets) n'est géré par Node qu'à partir de 21 (à vérifier, non rejoué) ; décision « `worldLandmarks` prioritaire » non consignée.

## 7. Critique de l'interface (d'après le code, sans audit outillé)

Points forts : HTML sémantique (`header`, `main`, `h1`-`h2`, `label`/`for`, `fieldset`/`legend`, `details`), lien d'évitement, `lang="fr"`, état toujours doublé par icône et texte (forme des LED : plein/vide/pointillé), focus visible 3 px, cibles 44 px (`--tap`), `prefers-reduced-motion`, `forced-colors`, thèmes clair/sombre, jetons de contraste annoncés >= 4,5:1.
Défauts et réserves :
1. Réécriture de la région `aria-live` à chaque image (voir section 4).
2. `--video-ar` n'est jamais défini (grep) : le cadre reste 4:3 avec `object-fit: fill` ; si la caméra livre du 16:9 (cas fréquent, `ideal 640x480` n'est pas garanti), la vidéo est étirée.
3. Contrastes : les jetons sont commentés mais **aucun calcul rejoué** ; vérification avec un outil à faire (notamment `--hand-fold` hors palme, icônes d'état sur `--sunken`).
4. Deux régions `role="alert"` (`#error-banner`, `#camera-alert`) et `role="status"` d'en-tête : acceptable, mais un message caméra peut être annoncé deux fois (bandeau + zone caméra) lorsque `showError` et `setCamera` coïncident.
5. Responsive : captures 375 px sans débordement (non rejouées) ; mises en page 3 breakpoints lues, cohérentes.

## 8. Vérification de `tests.md` (surévaluation)

- Exact : 54/54, mutation `confirmFrames` (quatre noms confirmés), mutation `openRatio` sans rouge, limite « mains synthétiques ».
- À nuancer : « le critère d'angle suffit seul » : vrai, mais **le critère de rapport suffit tout autant** (`openAngleDeg 10` ne fait rien rougir non plus) ; aucun des deux n'est protégé séparément.
- À nuancer : T12/T13/T14 « PROUVÉ » reposent sur des essais Wokwi non rejouables ici ; la logique C++ n'a aucun test automatisé (le test de cohérence ne lit que trois constantes). T14 « 45 s » : minuterie de `app.js:58` sans test unitaire.
- Manques : aucun statut pour la performance 15-30 i/s, le journal réseau (confidentialité), l'accessibilité, ni correspondance explicite avec les six critères d'acceptation MVP.
- Absence de tests pour `app.js`, `ui.js`, `handGraphic.js` : les trois défauts bloquants se trouvent précisément dans ce code non testé.

## 9. Améliorations proposées (classées)

**Bloquantes** (conditions du PASS) :
1. B1 : jeton de génération de boucle + test `start/stop/start -> une seule boucle` (extraction de la boucle d'`app.js` dans un module injectable).
2. B2 : péremption des images (`lastFrameAt`) + gestion de `visibilitychange` + README « deux fenêtres côte à côte ».
3. B3 : `.video-frame.is-mirrored canvas { transform: scaleX(-1); }`.

**Recommandées** :
4. Protocole d'acceptation sur vraie main à fournir à l'utilisateur : 6 gestes x 3 orientations x main gauche/droite, 20 s chacun, taux de bonnes classifications et nombre de changements parasites, en lisant le panneau Débogage ; ajuster `CONFIG.recognition`. Ajouter alors des tests synthétiques de doigt à demi plié (angle 100-160 degres) pour protéger `openRatio` et `openAngleDeg` (aujourd'hui aucun test ne les distingue).
5. Dédupliquer l'historique des `applied` ; ne réécrire l'UI que sur changement (`ui.setGesture`, `hand.render`) ; garde `camera.state === 'active'` après `detector.init()`.
6. ESP32 : saturation de `rateWindowCount`, pas de statut pour `rate`, épingler `ArduinoJson@7.x` dans `libraries.txt`, corriger le commentaire de reconnexion.
7. Contrat : ajouter `fingers-1.0` au catalogue (et noter que le validateur JS l'accepte), ordre réel de `rate`, borne de `seq`, limite ~460 octets.
8. Mettre à jour `PLAN-DE-TRAVAIL.md` (cases, §13), `tests.md` (performance, confidentialité, accessibilité, matrice des six critères MVP), légender les captures injectées.
9. Régler `--video-ar` depuis `videoWidth/videoHeight` via `style.setProperty` (autorisé par la CSP, contrairement à l'attribut `style`).

**Optionnelles** :
10. SRI + `crossorigin="anonymous"` sur `mqtt.min.js` (calculer le hachage du fichier épinglé : téléchargement à faire valider par l'utilisateur) ; copie locale de MediaPipe (~23 Mo, accord requis).
11. Salle aléatoire propre à l'utilisateur avant tout partage du dépôt ; `realpath` et contrôle `Host` dans `serve.mjs` ; en-tête `Content-Security-Policy: frame-ancestors 'none'`.
12. Audit d'accessibilité outillé (axe ou Lighthouse) et mesure du FPS réel sur vraie caméra ; extinction de sécurité des LED après X secondes sans geste (déjà suggérée en D6).

## 10. Reste à faire et non prouvé

- **Non prouvé** : comptage sur de vraies mains (T03-T10), acceptation de la caméra (T01), FPS réel, téléphone réel (T15), B1 en navigateur (rappel vidéo en attente après `srcObject = null` : comportement lu dans la spécification, à confirmer avec une vraie caméra), contrastes calculés, comportement C++ sur `1.0`.
- **Non rejoué par Boss** : essais Wokwi (T11-T14), captures, journal réseau, essais de l'orchestrateur dans le navigateur.
- **Non exécuté** : Strix / pentest dynamique (aucune surface exposée, voir section 5) ; claude-security non lancé (projet sans service ni secret ; relecture manuelle).
- **Décisions en attente de l'humain** : table LED littérale (D5), accord pour toute copie locale ou SRI nécessitant un téléchargement, publication de la salle dans un dépôt partagé.
- **Mémoire** : ce verdict n'est pas encore enregistré dans claude-mem / `memory/` (mission limitée à ce fichier) : à faire en T6.4 par l'orchestrateur. Aucun verdict n'est appliqué sans l'accord du propriétaire ; après correction de B1-B3, demander un rejeu court (`npm test` + essai visuel) avant de lever le FAIL.
