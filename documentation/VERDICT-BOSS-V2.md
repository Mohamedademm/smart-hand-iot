# Verdict de Boss : plan v2, page Pierre-Feuille-Ciseaux (lot E, revue finale)

Date : 2026-12-13 · Dépôt : `smart-hand-iot-publish`, HEAD `1e2d769`, arbre propre (0 fichier modifié avant la revue).
Relecteur : Boss (n'a écrit aucune ligne de la page). Aucun fichier du projet modifié ; ce document est le seul fichier créé.
Périmètre lu : `web-app/rps.html`, `js/rpsApp.js`, `js/rps/{game,esp32,share,settings,robot,sound}.js`, `sw.js`, `js/messages.js` (message de jeu), `js/mqtt.js`, `js/config.js`, plan v2.

## 1. Constat
Les lots A1, A2 (page jeu), B1, B2, B3, C1, D1, D2 sont en place, la suite est verte, aucune injection HTML ni secret trouvé. Deux défauts de correction empêchent pourtant de valider la promesse centrale de la page (« le robot a déjà choisi, voyez l'empreinte ») et un défaut d'état fausse les statistiques en mode impossible. Le plan est en retard sur le code et contient des écarts avec ce qui est livré.

## 2. Preuves

### Tests
- `npm test` lancé une fois : `tests 140 / pass 140 / fail 0` (3,0 s). Cohérent avec le plan (140).
- Non rejoué ici : la preuve « rouge sans le correctif » des lots (non demandée au lot E ; voir section 5).

### Sécurité : PASS
| Point | Résultat | Preuve |
|---|---|---|
| Injection HTML / eval | Aucune. Tout passe par `textContent` ; `href` des symboles construit seulement après `isMove()` | `grep innerHTML\|outerHTML\|eval(\|new Function\|document.write\|insertAdjacentHTML` sur `web-app/` : 0 occurrence ; `rpsApp.js:77-78`, `:232` ; test « page Pierre-Feuille-Ciseaux : CSP, aucun style en ligne… » interdit `innerHTML\|eval(` |
| CSP `rps.html:5` | Correcte : pas d'`unsafe-inline`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, `style-src 'self'`, `connect-src` limité à jsDelivr, storage.googleapis.com et un seul broker WSS | lecture ligne 5. Réserves : voir A3 et A4 |
| Envoi réseau non voulu | Aucun envoi tant que la case ESP32 est décochée : `<input id="chk-esp32" type="checkbox">` sans `checked` (`rps.html:224`), `createMqttLink` n'est appelé que dans `enable()` (`esp32.js:14`), `sendResult` renvoie `false` si `link` nul (`esp32.js:20`) ; test statique « envoi à l'ESP32 désactivé par défaut » | lecture + `static.test.mjs:70` |
| Salle MQTT | Paramètre `?room=` filtré par `^[0-9a-f]{16}$` (`rpsApp.js:55`) | lecture |
| Secrets | Aucun dans `web-app`, `esp32`, `tools`, `wokwi`, `vercel.json`, `package.json` (grep password/token/key/secret : seulement le champ de mot de passe du broker privé, saisi par l'utilisateur, stocké en `sessionStorage`) ; aucune dépendance npm (`package.json` sans `dependencies`) | grep |
| Stockage corrompu | `loadSettings` (sanitize + `Object.hasOwn`), `loadMode` (liste blanche), `loadBoard` (filtre et plafonne), `loadCalibration` (`validateThresholds`) : robustes. **`loadStats` : faible** (défaut D3 ci-dessous) | `settings.js:7-14`, `share.js:39-51`, `game.js:143-148`, `calibration.js:46` |
| Fuites | URL blob révoquée après 1 s (`rpsApp.js:249`) ; boucle de détection protégée par jeton `loopGen` ; caméra arrêtée à `pagehide` (`:407`) ; le lien MQTT n'est pas fermé à `pagehide` (mineur) | lecture |

Note : le dépôt est public et la salle par défaut `2f1bb9e723b02278` (`config.js:6`) est sur un broker public. N'importe qui peut lire les scores ou publier sur `…/game` et allumer les LED. C'est un risque déjà connu (lot C2 bloqué), correctement annoncé dans la page (`rps.html:227`). Non un défaut du lot.

### Défauts de correction (preuves)

**D1 (bloquant) : le commit-reveal n'est pas « avant vous » avec les boutons.**
`byButton(move)` (`rpsApp.js:266`) capture le coup au clic ; `playRound` appelle ensuite `prepareRobot()` (`:165`, engagement à `:152`) puis seulement `getPlayerMove()` (`:166`). Le robot s'engage donc après que le joueur a choisi. La page affirme le contraire : `rps.html:87` (« avant vous »), `rpsApp.js:112` (« Le robot a déjà choisi son coup »), `rps.html:251`. Le robot n'utilise pas votre coup (aucune triche réelle), mais l'empreinte ne prouve plus ce qui est annoncé. À la caméra l'ordre est bon (engagement avant le décompte). Aucun test ne couvre l'ordre (`rps.test.mjs:62` ne teste que la fonction `verifyCommit`). Preuve par lecture de code ; non rejoué dans un navigateur.
Complément : `verifyCommit(committed)` (`:182`) recalcule sur l'objet mémoire de la page, donc la « vérification » est tautologique ; seule la recomputation par l'utilisateur prouve quelque chose, or la page n'indique pas la chaîne hachée (`COUP:clé`, `game.js:70`).

**D2 (important) : manche sans main = défaite en mode impossible, même si la page n'est pas visible.**
`cameraMove` renvoie `null` si aucune image lue (`rpsApp.js:355-357`) ; `resolveRound` en mode impossible donne alors « forfait » au robot (`game.js:103`). Conséquences : (a) caméra arrêtée en plein décompte (`btn-camera` n'est jamais désactivé pendant `busy`) : manche perdue ; (b) onglet masqué : `requestVideoFrameCallback` ne tire plus, mais `autoLoop` continue (`:364-379`, aucun `visibilitychange` dans `rpsApp.js` ; seul `app.js:174` en a un) : des parties entières peuvent se perdre en arrière-plan et salir statistiques, série et ESP32. Analyse de code, non reproduit dans un navigateur.

**D3 (moyen) : `loadStats` accepte des champs de mauvais type.** Reproduit avec un script jetable (scratchpad, hors dépôt) important `game.js` : stockage `{"normal":{"played":"x","won":{}},"bestStreak":"9","streak":"a"}` donne, après une victoire, `played:"x1"`, `won:"[object Object]1"`, `streak:"a1"`, `bestStreak:null` ; ces valeurs sont ré-enregistrées (`saveStats`) et affichées. Pas d'exécution de code (`textContent`), mais état persistant corrompu. Le test « stockage : valeurs corrompues… » (`rps.test.mjs:104`) ne couvre que JSON illisible et non-objet. Un tableau `[1,2]` fuit aussi dans l'objet (`{"0":1,"1":2,…}`).

**D4 (mineur) : placeholder trompeur.** `cameraMove` affiche une icône pierre pour le robot pendant le décompte (`rpsApp.js:349`, `revealed=true`) dans tous les modes, y compris en mode normal où l'empreinte annonce parfois un autre coup.

**D5 (mineur) : séries mélangées.** `stats.streak` est commun aux trois modes : une défaite en mode impossible remet à zéro la série d'un joueur en mode normal ; l'entrée du classement porte le mode de la dernière partie mais la série cumulée de tous les modes (`rpsApp.js:223`, `game.js:138`).

### Points vérifiés et conformes
- **Mode adaptatif ne voit pas le coup en cours : PASS.** `adaptiveMove` reçoit `match.state.rounds` avant `match.record` (`rpsApp.js:152`) ; manches annulées (`null`) filtrées par `isMove` (`game.js:83`). Sans historique de 3 coups, tirage libre.
- **Efficacité réelle du mode adaptatif** (script jetable) : contre un joueur qui répète pierre, en parties à 3 avec historique remis à zéro à chaque partie (comme dans la page), le robot gagne 84,4 % des parties, 5,3 manches en moyenne. Le test existant (`rps-settings.test.mjs:35`) exige > 60 % et 45-55 % contre un joueur aléatoire : cohérent.
- **Mode impossible honnêtement étiqueté : PASS.** Carte (`rps.html:97`), note (`rpsApp.js:108-109`), preuve masquée (`:113-114`, `:186-187`), règles (`rps.html:253`), résumé de partage nommant le mode (`share.js:15-16`).
- **État occupé / boutons : PASS** hors D2. `setBusy` désactive boutons de coup, mode, vitesse, cible ; clavier bloqué par `busy` dans `playRound` ; boutons désactivés en fin de partie (`:126`) ; double lancement de `autoLoop` protégé par `autoRunning`.
- **Service worker : PASS.** Même origine et GET seulement (`sw.js:22`), jamais le broker ni le CDN, purge des anciens caches (`:18`), liste de fichiers vérifiée par `pwa.test.mjs:20`. Réserves : A5.

## 3. Verdict par lot

| Lot | Verdict | Raisons |
|---|---|---|
| A1 doigts sans pouce | **PASS** | Test « doigts sans le pouce : 16 combinaisons, le pouce ne change rien ». Non prouvé sur main réelle (A3) |
| A2 cadrage guide | **PASS partiel** | Page jeu seulement ; plan prévoit aussi `index.html`/`app.js` : non fait, à dire clairement |
| B1 réglages + adaptatif | **FAIL** | Moteur d'équité (D1) : promesse « avant vous » fausse aux boutons ; D3 `loadStats`. La logique adaptative elle-même est saine. Écarts au plan : section 4 |
| B2 robot vivant | **PASS** | `tests/robot.test.mjs` ; délai borné, yeux ramenés au centre sans main (`eyeOffset(NaN)`) ; mouvement réduit respecté (`rpsApp.js:71`, `:151`) |
| B3 partage + classement | **PASS** | `tests/share.test.mjs` (stockage trafiqué, plafond 10). Clic « Copier » / « Télécharger » non prouvés ; réserve D5 |
| C1 ESP32 | **PASS** | Prouvé Wokwi pour les LED et les rejets. OLED, envoi de bout en bout et retour au geste restent non prouvés (plan §C1) |
| D1 PWA | **PASS** | Réserves A5 ; hors ligne réel et installation non essayés |
| D2 accessibilité | **PASS** (mesuré) | Lecteur d'écran non prouvé |

**Verdict global du lot E : FAIL, corrigeable en un cycle court.** Le push est à ne pas faire tant que D1 et D2 ne sont pas corrigés et re-vérifiés ; D3 recommandé dans le même cycle. Sécurité : PASS, aucune vulnérabilité exploitable trouvée. Aucun verdict n'est appliqué sans l'accord de l'humain propriétaire.

## 4. Cohérence plan / documentation / tests
- `PLAN-V2-AMELIORATIONS.md:67` classe B2 et B3 « à faire » alors que la section « Vague 3 » (ligne 73) les déclare faits : la table d'avancement n'est pas à jour.
- B1 plan : « Adaptatif … reste ≤ 40 % contre un joueur aléatoire » ; le test exige 45-55 % (le critère du plan est impossible tel qu'écrit : contre un joueur aléatoire le robot gagne environ 50 % des parties décidées). Il faut corriger le plan, pas le test.
- B1 plan : décompte « 2/3/5 s » ; livré : 500/700/1000 ms par chiffre, soit 1,5 / 2,1 / 3 s (`settings.js:2`). Écart non documenté.
- B3 plan : classement « par mode » ; livré : un seul classement trié par série avec l'étiquette du mode.
- Commentaire `rpsApp.js:1` : « Aucun envoi réseau » est inexact : le script `mqtt.min.js` est chargé depuis jsDelivr à chaque ouverture, sans SRI (`rps.html:23`), même case décochée (fuite d'adresse IP vers un tiers + chaîne d'approvisionnement) ; MediaPipe l'est au démarrage de la caméra. Le plan note déjà « SRI et copie locale en amélioration » (`PLAN-DE-TRAVAIL.md` R7, `verdicts/V2-final.md:149`), toujours ouvert.
- Les tests statiques de la page jeu (`static.test.mjs:70`, `:98`) sont des expressions régulières sur le code : ils n'auraient pas détecté D1 ni D2.

## 5. Améliorations proposées (classées)
1. **Corriger D1 (priorité 1).** S'engager avant le clic : calculer et afficher l'empreinte à `newMatch()` et à la fin de chaque manche (`commitNext()`), n'activer les boutons qu'une fois l'empreinte affichée, et consommer cet engagement dans `playRound`. Afficher dans « Preuve d'équité » la chaîne exacte à hacher (`ROCK:<clé>`) et un lien/commande de vérification indépendante (par exemple `echo -n … | sha256sum`). Test qui doit échouer sans le correctif : extraire l'ordre dans une fonction testable (`createRound`) et vérifier « l'empreinte existe avant que le coup du joueur soit accepté » ; le test doit être rouge sur le code actuel.
2. **Corriger D2 (priorité 1).** Une manche où aucune main n'a été vue (ou la caméra s'est arrêtée, ou l'onglet est masqué) est annulée dans tous les modes, y compris impossible (pas de forfait automatique) ; `visibilitychange` met `auto=false` et annule la manche en cours ; `btn-camera` désactivé pendant `busy` ou arrêt = manche annulée. Tests : `resolveRound({mode:'impossible', playerMove:null, noHand:true})` donne `void` ; test du cycle `visibilitychange`.
3. **Durcir `loadStats` (D3).** Valider champ par champ (`Number.isSafeInteger`, ≥ 0, plafonds) comme `loadBoard`, ignorer les clés inconnues et les tableaux ; stats et série séparées par mode (D5). Test rouge sur les entrées reproduites ci-dessus (`played:"x"`, `won:{}`, `bestStreak:"9"`, tableau).
4. **SRI et CSP par chemin.** Ajouter `integrity` + `crossorigin="anonymous"` à `mqtt.min.js` (hachage à calculer sur le fichier épinglé ; nécessite un téléchargement, donc l'accord de l'utilisateur) ou charger le script seulement au premier cochage de la case ESP32 (aucune requête tierce sans action). Restreindre `script-src` au chemin `https://cdn.jsdelivr.net/npm/mqtt@5.16.1/` et `…/@mediapipe/tasks-vision@1.2.3/` au lieu de tout jsDelivr (qui héberge n'importe quel paquet npm).
5. **En-têtes HTTP dans `vercel.json`** : `frame-ancestors 'none'` (impossible en balise `meta`, donc clickjacking possible sur une page qui demande la caméra), `X-Content-Type-Options: nosniff`, `Permissions-Policy: camera=(self), microphone=()`, `Referrer-Policy`. À tester sur une prévisualisation, jamais en production directement.
6. **Placeholder du robot (D4)** : afficher « ? » ou une main neutre pendant le décompte plutôt qu'une pierre.
7. **Service worker (A5)** : ignorer la chaîne de requête avant `cache.put` (sinon une entrée par `?room=…`), ne pas renvoyer `index.html` pour un module JS manquant (erreur MIME), incrémenter `VERSION` à chaque lot.
8. **Plan** : mettre à jour la table d'avancement et les critères B1/B3 comme indiqué en section 4.

## 6. Reste à faire et non prouvé
- Rien n'a été essayé dans un navigateur par Boss pour ce lot : D1 et D2 sont établis par lecture du code (lignes citées) ; ils sont à reproduire avant correction pour disposer du « rouge ».
- Non prouvé : précision sur main réelle (A3), rendu téléphone, clics « Copier le résumé » / « Télécharger l'image » après une vraie fin de partie, regard des yeux avec une vraie main, OLED et envoi de bout en bout vers Wokwi, hors ligne réel et installation PWA, lecteur d'écran, image d'aperçu Open Graph.
- Non vérifié : la preuve « rouge sans le correctif » des lots A1 à D2 (non rejouée par Boss) ; le déploiement en ligne des deux sites (code 200 et corps) : non fait, le push n'est pas demandé et le verdict est FAIL.
- Pas de pentest dynamique (Strix) : non demandé ; si souhaité, uniquement sur une copie locale (`npm start`) avec accord explicite.
- Décisions attendues de l'humain : accord de téléchargement pour le hachage SRI (source jsDelivr, fichier `mqtt.min.js` 5.16.1) ; accord pour appliquer les correctifs D1 à D3 ; push seulement après nouveau verdict.
