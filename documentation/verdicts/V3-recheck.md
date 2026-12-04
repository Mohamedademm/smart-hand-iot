# Verdict V3 (re-contrôle de B1 à B3) : Smart Hand Gesture Recognition - IoT

Date : 2026-12-02 · Juge : Boss · Lecture seule (aucune mutation rejouée, aucun accès navigateur, Wokwi ni broker). Réf. : `V2-final.md`.

## VERDICT : **PASS conditionnel** (code corrigé, comportement navigateur NON prouvé)

Les trois défauts bloquants sont fermés **par lecture du code** ; aucun test automatique ne les couvre. Le PASS est conditionné à l'accord de l'humain et à un essai visuel court (voir section 4). Aucun nouveau défaut bloquant introduit.

## 1. Constat et preuves

| Point | Preuve | Résultat |
|---|---|---|
| Suite | `npm test` rejoué | `tests 54, pass 54, fail 0` |
| B1 | `app.js:62,69-70,102-103,107` : `loopGen` incrémenté dans `startLoop` et `stopLoop` ; `frame(gen)` sort si `gen !== loopGen` ; `schedule(gen)` capture le jeton | **Fermé** : un rappel vidéo laissé en attente par l'ancienne génération s'arrête sans se replanifier ; une seule boucle vit. Relance stop/start : gen 1, 2 (stop), 3 (start), l'ancien rappel (1) est inerte. Pas de minuterie orpheline : `refreshTimer` effacé dans `startRefresh` et `stopLoop`. |
| B2 | `app.js:63,65,73,104` : `lastFrameAt` mis à jour après le garde `readyState/ready`, `publishCurrent` exige `< 500 ms`, `visibilitychange` appelle `stab.reset()` | **Fermé** pour l'effet critique (plus de republication périmée, onglet masqué ou flux figé). |
| B3 | `style.css:433-434` : `.video-frame.is-mirrored video, ... canvas { transform: scaleX(-1) }` ; `index.html:66` porte `is-mirrored` ; `drawOverlay` ne mirroite pas lui-même | **Fermé** : pas de double inversion. |
| ESP32 | `sketch.ino:134` : `if (rateWindowCount < 255) rateWindowCount++;` avant la comparaison `> MAX_MSG_PER_SECOND` | **Fermé** (pas de débordement `uint8_t`). |

Intégration : `publishCurrent()` appelé à la connexion MQTT (`app.js:41`) avec `lastFrameAt` ancien ne publie rien (comportement sûr : le prochain événement `gesture` ou le rafraîchissement de 2 s publie) ; avec images fraîches et main stable, il publie, ce qui est voulu. `stab.stable` est remis à null par `reset()` : pas de publication d'un geste d'avant l'arrêt. Aucune fuite de minuterie nouvelle.

## 2. Couverture par test automatique : AUCUNE
`grep` de `loopGen|lastFrameAt|visibilitychange|app.js|is-mirrored` dans `tests/` : 0 occurrence. `app.js` n'est pas importable sous Node ; les 54 tests restent verts avec ou sans les correctifs. Tests à écrire (non écrits ici) :
1. B1 : extraire la boucle dans `web-app/js/loop.js` (fabrique avec `video` factice stockant les rappels). Test `boucle : start/stop/start -> un seul exemplaire actif` : start, stop, start, exécuter tous les rappels en attente puis ceux replanifiés ; `detect` appelé 1 fois par image. Rouge si on retire le test `gen !== loopGen`.
2. B2 : prédicat pur `isFresh(now, lastFrameAt, maxAge=500)` + test `publication : aucune image depuis 600 ms -> pas de publication` (et 400 ms -> publication). Rouge sans la condition.
3. B3 : test de lecture CSS (`readFileSync(style.css)` + regex `is-mirrored\s+canvas`) pour fixer le sélecteur ; la preuve visuelle reste manuelle.

## 3. Défauts restants (non bloquants)
- **N1 (nouveau, mineur)** : le gestionnaire `visibilitychange` (`app.js:104`) ne fait que `stab.reset()`. Au retour de l'onglet, sans main, aucun événement `lost` n'est émis (`present` déjà faux) : l'ancien geste reste affiché (`ui.setGesture`) et l'historique ne signale rien. Correctif : `if (document.hidden && running) { stab.reset(); ui.setGesture(null); ui.setDetection({ handPresent: false }); hist('Onglet masqué : détection suspendue'); }` (celui de V2).
- README : demande toujours « deux fenêtres côte à côte » (V2 B2 point 4) : à vérifier, non relu ici.
- Recommandés V2 non corrigés (déclarés) : historique `applied` répétitif (`app.js:54`), réécriture `aria-live` à chaque image, `ArduinoJson` non épinglé (`wokwi/libraries.txt:4`), `1.0` JS vs C++ ; garde `camera.state === 'active'` après `detector.init()` (`app.js:118-122`) ; `rate` publie encore un statut.

## 4. Améliorations proposées
1. Appliquer N1 (4 lignes).
2. Extraire `loop.js` + `isFresh` pour rendre B1/B2 testables (voir section 2).
3. Épingler `ArduinoJson@7.x` et dédupliquer les `applied`.
4. Essai visuel de 2 minutes avant levée définitive : main devant la caméra (squelette du bon côté), Arrêter/Démarrer deux fois (FPS affiché stable, pas doublé), masquer l'onglet 10 s (aucun message MQTT, `node tools/mqtt-cli.mjs` en écoute).

## 5. Non prouvé
Comportement navigateur de B1, B2 et B3 (rappel vidéo après `srcObject = null`, masquage réel, sens du miroir) ; comptage sur vraies mains ; FPS ; Wokwi ; C++ non recompilé (modification de `rateWindowCount` relue seulement) ; modification de README non vérifiée. Aucun verdict appliqué sans l'accord du propriétaire.
