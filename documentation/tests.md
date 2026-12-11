# Plan de tests et résultats observés

Date des essais : 29 novembre – 1er décembre 2026 · Navigateur : panneau intégré (Chromium) · Simulation : wokwi.com (compte gratuit, sans connexion) · Node 24.

Légende : **PROUVÉ** = observé par l'orchestrateur (commande ou capture) · **PARTIEL** = une partie observée · **NON VÉRIFIÉ** = impossible dans cet environnement, à faire par l'utilisateur.

## 1. Tests automatiques (`npm test`)

54 tests, 54 réussis (`node --test "tests/*.test.mjs"`).

| Fichier | Ce qui est vérifié |
|---|---|
| `messages.test.mjs` | 6 messages valides construits et revalidés ; **14 messages invalides** rejetés avec le code exact du contrat ; état ESP32 ; table LED ; cohérence `ROOM` / gestes / `LED_MAP` entre `config.js`, `tools/common.mjs` et `esp32/sketch.ino` |
| `recognition.test.mjs` | 6 gestes ; **32 combinaisons de doigts** ; rotation 0/90/180/270° ; inclinaison ±40° et échelle ; main gauche = main droite ; points invalides ; `toIsotropic` 16:9 |
| `stabilizer.test.mjs` | confirmation après 5 images ; image isolée ignorée ; **alternance 3/4** sans événement ; main perdue après 10 images ; retour de la main ; `reset()` |
| `mqtt.test.mjs` | connexion, abonnement, publication QoS 0 sans retain, **aucune file hors ligne**, attentes 1/2/4/8/15 s puis `failed`, `retry()`, `disconnect()`, état malformé ignoré ; erreurs caméra ; cycles start/stop ; repli GPU→CPU |
| `payloads.test.mjs` | le panneau de test de l'interface et l'outil `mqtt-cli` partagent le même catalogue ; la raison annoncée = la raison réelle |

**Preuves de mutation (règle Vortex).**
- `confirmFrames` ramené à 1 image → 4 tests rouges : `confirme un geste après 5 images identiques`, `une image isolée ne change pas le geste confirmé`, `alternance 3/4 sur 20 images : aucun changement après la confirmation initiale`, `retour de la main : « found » puis nouvelle confirmation avant tout geste` ; restauré, `cmp` identique.
- `openRatio` ramené de 1,05 à 0,3 → **aucun test rouge** : sur les mains synthétiques, le critère d'angle suffit seul. Le critère de rapport de distance n'est donc **pas prouvé** utile ; il reste une sécurité non démontrée.

**Limite majeure :** la main synthétique suit mes propres hypothèses anatomiques. Les tests prouvent la cohérence de l'algorithme et son invariance géométrique, **pas** la précision sur de vraies mains.

## 2. Tests du CDC (T01 à T15)

| ID | Test | Résultat | Preuve / remarque |
|---|---|---|---|
| T01 | Autoriser la caméra | **NON VÉRIFIÉ** | caméra bloquée dans le panneau intégré ; cycles start/stop et états testés en unitaire |
| T02 | Refuser la caméra → message explicatif | **PROUVÉ** | navigateur : « Accès à la caméra refusé. Autorisez la caméra dans les réglages… », bouton « Démarrer la caméra » conservé, indicateur « Problème de caméra » |
| T03 | Main présentée → détectée | **NON VÉRIFIÉ** | MediaPipe 1.2.3 se charge (WASM + modèle) et `detect` fonctionne sur image vide ; pas de vraie main |
| T04–T09 | 0, 1, 2, 3, 4, 5 doigts | **PARTIEL** | prouvé sur mains synthétiques (32 combinaisons, rotations, miroir) ; **non vérifié sur vraie main** |
| T10 | Main retirée → « Aucune main détectée » | **PARTIEL** | filtre testé (perte après 10 images) ; texte de l'interface conforme au code, non vu en direct |
| T11 | Message MQTT valide → l'ESP32 reçoit les valeurs | **PROUVÉ** (par segments) | `mqtt-cli gesture 0…5` → ESP32 simulé : états `applied` avec `fingers`, `gesture`, `ack` corrects ; la page web publie sur le broker (écouteur indépendant : JSON valide + message invalide reçus). Le trajet page → ESP32 en une seule séance n'a pas pu être rejoué (simulation gelée, voir §3) |
| T12 | Message invalide → ESP32 ignore | **PROUVÉ** | 14/14 cas rejetés avec la raison exacte (`bad_json`, 5 × `bad_fingers`, `bad_gesture`, `mismatch`, 2 × `bad_detected`, 2 × `not_object`, `bad_seq`, `too_big`) ; LED inchangées ; compteur `rejected` incrémenté |
| T13 | LED pour chaque geste | **PROUVÉ** | statut `leds` : 0→[0,0,0], 1→[1,0,0], 2→[0,1,0], 3→[0,0,1], 4→[1,1,0], 5→[1,1,1] ; console série `[APPLY]` ; capture OLED |
| T14 | Couper MQTT → état déconnecté, interface utilisable | **PROUVÉ** | bouton « Couper MQTT » : « MQTT : déconnecté », boutons de test désactivés, bouton caméra actif ; ESP32 « hors ligne » sur testament et après 45 s sans nouvelles ; reconnexion (1/2/4/8/15 s, 8 essais) prouvée en unitaire |
| T15 | Ouvrir sur téléphone | **PARTIEL** | émulation 375 × 812 : aucun débordement horizontal ; téléphone réel **non vérifié** (HTTPS requis pour la caméra) |

Autres constats : testament `{"state":"offline"}` publié par le broker à l'arrêt de la simulation (prouvé) ; état `boot` retained reçu à l'abonnement (prouvé) ; aucune erreur de CSP dans la console.

## 3. Limites observées

- **Simulation lente si le panneau est masqué** (3 à 5 % de vitesse) : le Wi-Fi/MQTT de l'ESP32 saute (keepalive du broker en temps réel) et l'état passe « hors ligne ». Garder l'onglet Wokwi visible.
- **Réseau lent** : plusieurs connexions de `mqtt-cli` ont expiré ; l'outil a été relancé avec nouvelles tentatives.
- **File de compilation gratuite** de Wokwi : de 35 s à plusieurs minutes (position 57 observée).
- **Caméra** : aucun essai devant une vraie main n'a été possible.

## 4. À faire par l'utilisateur (acceptation finale)

1. `npm start` puis ouvrir `http://localhost:5173/` dans Chrome ; démarrer la caméra (T01) ; présenter 0 à 5 doigts dans plusieurs orientations (T03–T10). Ouvrir « Débogage » pour lire les rapports et angles par doigt ; ajuster `CONFIG.recognition` si besoin.
2. Ouvrir le projet Wokwi (onglet visible), le lancer, puis démarrer la caméra : vérifier que les LED suivent (T11, T13) et couper MQTT (T14).
3. Téléphone : servir `web-app/` en HTTPS (hébergement statique, sur votre accord) puis tester (T15).


## 2026-12-04 : rejeu sur l’ESP32 simulé (L5/L6)

Bibliothèques épinglées (ArduinoJson 7.4.3, PubSubClient 2.8.0, Adafruit SSD1306 2.5.18, Adafruit GFX 1.12.6). Chrome au premier plan : simulation à 100 %, `[MQTT] connecte`, OLED « En attente d’un geste / MQTT OK ». Six gestes publiés par `tools/mqtt-cli.mjs` : six événements `applied`, LED [0,0,1] pour 3 doigts et [1,1,1] pour 5, `ack` 103 et 105. Quatorze messages invalides publiés : compteur `rejected` = 14, LED inchangées. Motifs vus dans la console série ou le sujet d’état : bad_json, bad_fingers, not_object, bad_seq, bad_gesture, mismatch, too_big. **Non prouvé** : les motifs des 7 autres messages un par un ; l’aller-retour avec la page web ; le comportement de la simulation quand la fenêtre n’est pas au premier plan (18-38 %, déconnexions MQTT).

## Pose envoyée à l'ESP32 (contrat 1.1), essai Wokwi du 2026-12-07
Firmware compilé sur wokwi.com (bibliothèques épinglées) et démarré (broker public, simulation à 99 %). Messages publiés avec `tools/mqtt-cli.mjs pub` :
| Message | Résultat sur la console série |
|---|---|
| 1 doigt + `THUMBS_UP` (seq 9001) | `[APPLY] fingers=1 ... leds=100 seq=9001` |
| 3 doigts + `VICTORY` (seq 9002) | `[REJECT] bad_pose (83 octets)` |
| 2 doigts + `VICTORY` (seq 9003) | `[APPLY] fingers=2 ... leds=010 seq=9003`, OLED « VICTOIRE » |
Prouvé : compilation, application des poses valides sans changer les LED, rejet `bad_pose`. Non prouvé : poses reconnues sur une vraie main, échange complet page → ESP32 → page avec pose, broker privé (L8).

## Parcours visiteur sur la page publiée, 2026-12-11 (Chrome, sans caméra)
Page https://mohamedademm.github.io/smart-hand-iot/ + ESP32 simulé Wokwi (firmware avec pose, broker public).
| Fonction | Résultat |
|---|---|
| Chargement, titre, langue `fr`, un seul `h1`, CSP, labels, zones `aria-live` | OK, aucune erreur en console |
| « Se connecter » MQTT | « MQTT : connecté », ESP32 « en ligne » |
| Boutons de test 1, 3, 5, 0 (page → broker → ESP32 → état renvoyé) | LED 100, 001, 111, 000 affichées dans la page |
| 14 messages invalides | 14 refus, motifs exacts, compteur « Messages refusés » = 14, LED inchangées |
| Formulaire « Broker privé » | hôte hors `.hivemq.cloud` et identifiant vide refusés, rien enregistré |
| Changement de salle | 4 valeurs invalides refusées avec message ; salle valide recharge la page avec `?room=` |
| Caméra, calibrage, test de précision, poses | NON testés (autorisation caméra à accorder par l'utilisateur) |
| Disposition téléphone | NON vérifiée (redimensionnement de fenêtre sans effet) |

## Page Pierre-Feuille-Ciseaux (2026-12-11)
Boutons : mode impossible 0-3 (robot gagne tout) ; mode normal parties à égalités et victoires des deux côtés, empreinte vérifiée à chaque manche. Caméra : non essayée (aucune caméra côté Windows). Voir PLAN-PIERRE-FEUILLE-CISEAUX.md §5.
