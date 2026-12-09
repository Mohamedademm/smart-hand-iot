# Plan de travail des améliorations (v1.1)

Date : 2026-12-04 · Suite du [plan de travail](PLAN-DE-TRAVAIL.md) · Règle Vortex : aucune tâche n'est terminée sans verdict écrit de Boss (PASS/FAIL, preuve, une amélioration).

## 1. Objectif
Passer de « fonctionne en simulation » à « fiable sur de vraies mains, utilisable sur téléphone, démontrable ». Chaque lot est livrable seul.

## 2. Lots

| Lot | Contenu | Dépendances | Fichiers exclusifs | Critère d'acceptation | État |
|---|---|---|---|---|---|
| L1 | Poser la note CSP sur GitHub | – | `NOTES-TECHNIQUES.md` | Commit visible sur `main` | **Fait** |
| L2 | **Calibrage guidé** (main ouverte, puis poing ; seuils au milieu ; stockage navigateur ; réinitialisation) | – | `web-app/js/calibration.js`, `app.js`, `ui.js`, `index.html`, `tests/calibration.test.mjs` | 10 tests unitaires verts ; pas de publication MQTT pendant le calibrage ; poses trop proches refusées avec message | **Fait**, non essayé sur vraie main |
| L3 | Validation sur vraies mains (PC puis téléphone) : 6 gestes × 3 éclairages, tableau de confusion dans `tests.md` | L2 | `documentation/tests.md` | ≥ 90 % de gestes corrects par pose après calibrage | **Outil prêt** : panneau « Test de précision » dans la page (18 essais guidés, rapport à copier, 7 tests) ; mesure sur vraies mains à faire par l'utilisateur |
| L4 | Publication automatique de la page (GitHub Actions → Pages) | – | `.github/workflows/pages.yml` | Un push sur `main` touchant `web-app/` rejoue les tests puis remplace `gh-pages` | **Fait** : 1re exécution réussie (tests puis publication, 10 s) |
| L5 | Épinglage des bibliothèques Wokwi (ArduinoJson, PubSubClient, Adafruit) et recompilation du firmware | – | `wokwi/libraries.txt`, `esp32/sketch.ino` | Compilation OK, 6 gestes + 14 messages invalides rejoués | **Fait** (2026-12-04) : versions épinglées ; compilation, démarrage et connexion MQTT prouvés ; rejeu sur l’ESP32 simulé à 100 % : 6 gestes appliqués (LED 0,0,1 pour 3 ; 1,1,1 pour 5 ; acquittements 103 et 105 lus), 14 messages invalides rejetés, compteur « rejected » = 14, LED inchangées. Motifs lus : bad_json, bad_fingers, not_object, bad_seq, bad_gesture, mismatch, too_big ; les 7 autres non relus un par un |
| L6 | Aller-retour complet page → ESP32 → page dans une seule session (Wokwi visible) | L5 | `documentation/tests.md` | LED et OLED suivent chaque geste ; page affiche « ESP32 : en ligne » | **Partiel** : ESP32 → sujet d’état vérifié avec l’outil en ligne de commande ; la page web n’a pas été jouée contre la simulation dans la même session (simulation redescendue à 18-38 % quand la fenêtre n’était plus au premier plan, reconnexion MQTT observée) |
| L7 | Démonstration filmée (GIF ou vidéo) page + Wokwi côte à côte | L3, L6 | `documentation/screenshots/`, `README.md` | Scénario du README §7 déroulé sans coupure | Script de tournage prêt, guide de test manuel ([TEST-MANUEL.md](TEST-MANUEL.md)) ([SCRIPT-TOURNAGE.md](SCRIPT-TOURNAGE.md)) ; film en attente de L3/L6 |
| L8 | Broker privé avec authentification et TLS (ESP32 port 8883) | accord de l'utilisateur (compte broker) | `config.js`, `sketch.ino`, `CONTRAT-MQTT.md` | Plus de broker public ; aucun secret dans le dépôt | **Code prêt, non éprouvé** ; décision du 2026-12-09 : **broker public conservé**. HiveMQ Cloud est désormais payant (Starter, essai gratuit seulement) ; le code reste utilisable avec n'importe quel broker MQTT à identifiants (hôte `*.hivemq.cloud` seulement côté page). Essai réel à faire si un broker privé gratuit est trouvé (protocole : `TEST-L8.md`) |
| L9 | Gestes supplémentaires (pouce levé, victoire) et courbe d'historique | L3 | `gestureRecognition.js`, contrat, firmware | Contrat mis à jour des deux côtés ; tests de cohérence verts | **Fait côté page** : courbe d’historique et poses « Pouce levé » / « Victoire » (affichage seulement ; le nombre envoyé reste 1 ou 2, contrat MQTT et ESP32 inchangés). Pose envoyée à l’ESP32 (contrat 1.1, champ facultatif `pose`, rejet `bad_pose`, affichage OLED ; 97 tests verts) mais firmware **non recompilé ni rejoué sur Wokwi** ; non prouvé sur vraie main |

## 3. Ordre
L2 → (L3 ‖ L4 ‖ L5) → L6 → L7 ; L8 et L9 après décision. L3 est la plus utile : tant qu'elle n'est pas faite, la précision réelle est inconnue.

## 4. Risques
| Risque | Parade |
|---|---|
| Calibrage faussé par une mauvaise pose | Poses trop proches refusées ; médiane (robuste aux images aberrantes) ; réinitialisation en un clic |
| Seuils enregistrés d'une autre caméra | Bouton de réinitialisation ; valeurs hors bornes ignorées au chargement |
| Wokwi lent quand l'onglet est masqué | Garder l'onglet visible (documenté) |
| Broker public indisponible | Alternative `broker.emqx.io` documentée ; L8 |

## 5. Verdict de Boss attendu
Pour L2 : relire `calibration.js` et le branchement dans `app.js`, rejouer `npm test`, puis rendre PASS/FAIL. Tant que L3 n'est pas faite, le verdict reste « non prouvé sur vraie main ».
