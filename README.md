# Smart Hand Gesture Recognition – IoT

Une caméra (PC ou téléphone) regarde votre main ; l'application web compte les doigts levés (0 à 5), dessine la main et publie le geste en MQTT. Un ESP32 simulé sous [Wokwi](https://wokwi.com/) valide le message, commande 3 LED et affiche la main sur un écran OLED.

```
Caméra → page web (MediaPipe) → broker MQTT public → ESP32 simulé (Wokwi) → 3 LED + écran OLED
          ▲                                                    │
          └──────────── état de l'ESP32 (en ligne, LED) ◄──────┘
```

![Écran OLED de l'ESP32 simulé : deux doigts levés](documentation/screenshots/wokwi-oled-2-doigts.png)

La vidéo reste dans le navigateur ; seul le nombre de doigts est envoyé. **Fiche de présentation :** [documentation/PRESENTATION.html](documentation/PRESENTATION.html) (page autonome, à ouvrir dans un navigateur ; régénérée par `node tools/build-presentation.mjs`). Documents : [plan de travail](documentation/PLAN-DE-TRAVAIL.md) · [contrat MQTT](documentation/CONTRAT-MQTT.md) · [tests et résultats](documentation/tests.md) · [notes techniques](documentation/NOTES-TECHNIQUES.md).

## 1. Lancer l'application web

Prérequis : Node 20 ou plus, un navigateur récent, Internet (MediaPipe et MQTT.js sont chargés depuis jsDelivr, le modèle depuis Google).

```powershell
cd SMART-HAND-IOT
npm start
```

Ouvrez `http://localhost:5173/` (localhost autorise la caméra). Cliquez sur « Démarrer la caméra », acceptez l'autorisation, montrez une main bien éclairée. MQTT se connecte au démarrage de la caméra ; sans caméra, utilisez le panneau « Test sans caméra ».

Tests automatiques : `npm test`.

## 2. Lancer la simulation Wokwi

1. Ouvrez <https://wokwi.com/projects/new/esp32>.
2. Remplacez le contenu des fichiers par ceux du dépôt : `esp32/sketch.ino` → `sketch.ino`, `wokwi/diagram.json` → `diagram.json`, `wokwi/libraries.txt` → `libraries.txt` (ou ajoutez ArduinoJson, PubSubClient, Adafruit SSD1306 et Adafruit GFX Library dans « Library Manager »).
3. Cliquez sur ▶ (la compilation gratuite peut attendre dans une file). **Gardez l'onglet visible** : masqué, la simulation tombe à 3 % de vitesse et la connexion MQTT saute.
4. La console affiche `[WIFI] connecte`, `[MQTT] connecte`. L'application web passe à « ESP32 : en ligne ».

Pour sauvegarder le projet sur votre compte Wokwi, connectez-vous vous-même puis « Save ».

### Câblage

| Composant | Broche ESP32 |
|---|---|
| LED 1 verte (+ 220 Ω) | GPIO 25 |
| LED 2 jaune (+ 220 Ω) | GPIO 26 |
| LED 3 rouge (+ 220 Ω) | GPIO 27 |
| OLED SSD1306 128×64 (I²C 0x3C) | SDA 21 · SCL 22 · 3V3 · GND |

### Geste → LED

| Doigts | Geste | LED allumées |
|---|---|---|
| 0 | `FIST` | aucune |
| 1 | `ONE_FINGER` | LED 1 |
| 2 | `TWO_FINGERS` | LED 2 |
| 3 | `THREE_FINGERS` | LED 3 |
| 4 | `FOUR_FINGERS` | LED 1 + LED 2 |
| 5 | `OPEN_HAND` | LED 1 + 2 + 3 |

(Lecture littérale du CDC §7.1 ; à confirmer.) Quand aucune main n'est visible, rien n'est envoyé : les LED gardent le dernier état.

## 3. Salle et sujets MQTT

Les messages passent par un broker **public** (`broker.hivemq.com`) : n'y envoyez rien de sensible. La salle `2f1bb9e723b02278` isole votre démonstration ; elle doit être **identique** dans `web-app/js/config.js`, `esp32/sketch.ino` et `tools/common.mjs` (un test le vérifie). Sujets : `smart-hand/<salle>/gesture` (page → ESP32) et `smart-hand/<salle>/status` (ESP32 → page). Détail : [contrat MQTT](documentation/CONTRAT-MQTT.md).

Nouvelle salle : `node -e "console.log(require('crypto').randomBytes(8).toString('hex'))"`, puis la reporter aux trois endroits ci-dessus (la page accepte aussi `?room=<salle>`).

### Broker privé (facultatif, recommandé hors démonstration)

Le broker public n'a ni mot de passe ni chiffrement de bout en bout. Pour un broker privé gratuit :
1. Créez vous-même un compte sur HiveMQ Cloud et un cluster gratuit ; notez l'hôte (…hivemq.cloud).
2. Dans le cluster, `Access Management` : créez deux identifiants avec le droit « Publish and Subscribe » : `web` (pour la page) et `esp32` (pour Wokwi).
3. Page : « Salle et sujets MQTT » → « Broker privé » : hôte, identifiant `web`, mot de passe, « Utiliser ce broker ». Hôte et identifiant restent dans votre navigateur, le mot de passe jusqu'à la fermeture de l'onglet.
4. Wokwi : dans `sketch.ino`, mettez `MQTT_HOST` = votre hôte, `MQTT_PORT` = 8883, `MQTT_USER` = `esp32`, `MQTT_PASSWORD` = son mot de passe. **N'enregistrez jamais ces valeurs dans le dépôt.**
5. Outil en ligne de commande : `$env:SMART_HAND_MQTT_PASS='...'; node tools/mqtt-cli.mjs gesture 3 --host <hôte> --tls --user web`.

Limite connue : l'ESP32 chiffre la liaison (TLS) mais ne vérifie pas le certificat du serveur (`setInsecure`) ; la page, elle, vérifie le certificat via le navigateur.

## 4. Outils de test sans caméra

```powershell
node tools/mqtt-cli.mjs gesture 3          # publie un geste valide
node tools/mqtt-cli.mjs bad fingers-6      # publie un message invalide (14 cas, voir contrat §6)
node tools/mqtt-cli.mjs status --count 5   # écoute l'état de l'ESP32
```

## 5. Téléphone

Le navigateur du téléphone n'autorise la caméra que sur une page **HTTPS**. Deux solutions : héberger le dossier `web-app/` sur un hébergeur statique HTTPS (à faire avec votre accord), ou utiliser le téléphone comme webcam du PC (application de webcam) : la page propose alors la caméra dans la liste « Caméra à utiliser ».

## 6. Conseils de détection

Bon éclairage, main entière dans l'image, fond uni. Ouvrez « Débogage » pour voir les images par seconde et, pour chaque doigt, le rapport de distance et l'angle ; les seuils se règlent dans `CONFIG.recognition` (`web-app/js/config.js`).

Calibrage : dans la page, ouvrez « Calibrage de la main », cliquez sur « Calibrer », montrez la main ouverte puis le poing (environ 3 s par pose). Les seuils sont enregistrés dans le navigateur ; « Revenir aux réglages par défaut » les efface. Prochaines améliorations : [documentation/PLAN-AMELIORATIONS.md](documentation/PLAN-AMELIORATIONS.md).

## 7. Démonstration (scénario)

1. `npm start`, Wokwi lancé et visible. 2. Démarrer la caméra. 3. Poing : LED éteintes, OLED « POING ». 4. Index levé : LED 1, OLED « 1 DOIGT ». 5. Deux, trois, quatre doigts puis main ouverte. 6. Retirer la main : « Aucune main détectée », LED inchangées. 7. « Couper MQTT » : état déconnecté, interface utilisable.

## Limites connues

Précision de comptage non validée sur de vraies mains (seuils de départ à calibrer) ; broker public ; compilation Wokwi gratuite parfois lente ; téléphone : HTTPS requis.

## Pierre-Feuille-Ciseaux
Page `web-app/rps.html` : jouez contre un robot avec la main (caméra) ou les boutons / touches P, F, C. Mode normal (robot équitable, empreinte SHA-256 vérifiable) et mode impossible (le robot joue après vous et gagne toujours). Plan et résultats : [documentation/PLAN-PIERRE-FEUILLE-CISEAUX.md](documentation/PLAN-PIERRE-FEUILLE-CISEAUX.md).
