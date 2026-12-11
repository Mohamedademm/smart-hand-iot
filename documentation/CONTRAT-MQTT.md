# Contrat de communication — Smart Hand Gesture Recognition – IoT

Version 1.2 (sujet facultatif `game`, résultat de manche du jeu Pierre-Feuille-Ciseaux ; 1.1 : champ facultatif `pose`) · 2026-12-11 · **Source de vérité commune** à l'application web (JavaScript) et à l'ESP32 (C++). Toute modification passe par Boss et met à jour ce fichier, `web-app/js/{config,messages}.js`, `esp32/sketch.ino` et `tools/`.

## 1. Transport

| Côté | Protocole | Hôte | Port | Chemin |
|---|---|---|---|---|
| Navigateur (MQTT.js 5.16.1) | MQTT 3.1.1 sur WebSocket TLS (`wss`) | `broker.hivemq.com` | 8884 | `/mqtt` |
| ESP32 simulé (PubSubClient) | MQTT 3.1.1 sur TCP | `broker.hivemq.com` | 1883 | – |

- Broker **public** HiveMQ : gratuit, sans compte ni mot de passe. Il ne convient qu'à une démonstration : aucune donnée sensible n'y transite (seulement un nombre de doigts), la vidéo ne quitte jamais le navigateur.
- Alternative documentée (à changer **des deux côtés**) : `broker.emqx.io` (WSS 8084 `/mqtt`, TCP 1883).
- Wokwi : Wi-Fi `Wokwi-GUEST` (ouvert, canal 6), passerelle publique (connexions sortantes seulement).
- Broker privé facultatif (HiveMQ Cloud) : WSS 8884 côté page, TLS 8883 côté ESP32, identifiant et mot de passe saisis hors dépôt (README, « Broker privé »). Le contrat des sujets et des messages ne change pas. Certificat serveur non vérifié côté ESP32 (`setInsecure`).

## 2. Salle et sujets

La **salle** (`ROOM`) est un identifiant aléatoire de 16 caractères hexadécimaux (64 bits), partagé par l'application et l'ESP32. Valeur par défaut du projet : `2f1bb9e723b02278`. Générer une nouvelle salle : `node -e "console.log(require('crypto').randomBytes(8).toString('hex'))"`.

| Sujet | Sens | QoS | Retain | Contenu |
|---|---|---|---|---|
| `smart-hand/<ROOM>/gesture` | web → ESP32 | 0 | non | commande de geste (§3) |
| `smart-hand/<ROOM>/game` | web → ESP32 | 0 | non | résultat d'une manche du jeu (§3b), **facultatif**, désactivé par défaut côté page |
| `smart-hand/<ROOM>/status` | ESP32 → web | 0 (limite PubSubClient) ; testament en QoS 1 | **oui** | état de l'ESP32 (§4) |

> Écart assumé au CDC §7.2 (`smart-hand/gesture`, « par exemple ») : le CDC §8 exige des sujets difficiles à deviner sur un broker public, d'où le segment `<ROOM>`. Les noms de fin (`gesture`, `status`) sont ceux du CDC.

## 3. Message de geste (web → ESP32)

```json
{"fingers":1,"gesture":"ONE_FINGER","detected":true,"seq":42,"ts":1764412345678,"session":"k3j9x2"}
```

| Champ | Type | Obligatoire | Règle |
|---|---|---|---|
| `fingers` | entier | oui | 0 ≤ n ≤ 5 (pas de flottant, pas de chaîne) |
| `gesture` | chaîne | oui | une valeur de la table ci-dessous **et cohérente avec `fingers`** |
| `detected` | booléen | oui | doit valoir `true` (l'application n'envoie jamais de commande sans main) |
| `pose` | chaîne | non | `THUMBS_UP` (seulement avec `fingers`=1) ou `VICTORY` (seulement avec `fingers`=2) ; sinon rejet `bad_pose`. N'influence **pas** les LED ; affichée sur l'OLED et renvoyée dans l'état |
| `seq` | entier ≥ 0 | non | compteur d'envoi ; l'ESP32 le renvoie dans `ack` |
| `ts` | entier | non | horodatage ms (informatif) |
| `session` | chaîne ≤ 16 | non | identifiant de page (informatif) |

Les champs inconnus sont ignorés. Taille maximale d'une charge utile : **256 octets**.

| `fingers` | `gesture` | Nom affiché | LED1 | LED2 | LED3 |
|---|---|---|---|---|---|
| 0 | `FIST` | Main fermée | 0 | 0 | 0 |
| 1 | `ONE_FINGER` | Un doigt levé | 1 | 0 | 0 |
| 2 | `TWO_FINGERS` | Deux doigts levés | 0 | 1 | 0 |
| 3 | `THREE_FINGERS` | Trois doigts levés | 0 | 0 | 1 |
| 4 | `FOUR_FINGERS` | Quatre doigts levés | 1 | 1 | 0 |
| 5 | `OPEN_HAND` | Main ouverte | 1 | 1 | 1 |

Table LED = lecture **littérale** du CDC §7.1 (chaque geste définit l'état complet des 3 LED ; ex. « 2 doigts : LED 2 allumée » = LED 2 seule). À confirmer par l'utilisateur ; un changement ne touche qu'une ligne (`LED_MAP` côté JS, `LED_MAP[]` côté C++).

### Cadence (côté web)
- Publier dès qu'un **nouveau geste est confirmé** (filtre temporel) et dès la connexion MQTT si un geste est déjà confirmé.
- **Rafraîchir** le geste courant toutes les 2 s tant que la main est présente (répare une perte QoS 0, permet à un ESP32 démarré plus tard de se synchroniser). Ce n'est pas une « nouvelle commande ».
- **Ne rien publier** quand aucune main n'est détectée (CDC §3 et §4). Les LED conservent donc le dernier état commandé.

## 3b. Message de jeu (web → ESP32), v1.2

```json
{"result":"win","score":[2,1],"over":false,"seq":7,"ts":1764412345678}
```

| Champ | Type | Obligatoire | Règle |
|---|---|---|---|
| `result` | chaîne | oui | `win` (le joueur gagne la manche), `lose` (le robot gagne), `draw` (égalité ou geste illisible) ; sinon rejet `bad_result` |
| `score` | tableau de 2 entiers 0..99 | oui | [points du joueur, points du robot] ; sinon rejet `bad_score` |
| `over` | booléen | non | `true` : la partie est terminée ; autre type : rejet `bad_over` |
| `seq` | entier ≥ 0 | non | compteur d'envoi ; autre valeur : rejet `bad_seq` |
| `ts` | entier | non | informatif |

Effet sur l'ESP32 pendant 5 s : **LED 1 (verte) = victoire du joueur, LED 2 = égalité, LED 3 (rouge) = victoire du robot** ; l'OLED affiche « GAGNE ! », « PERDU » ou « EGALITE », le score, et « PARTIE TERMINEE » si `over`. Au bout de 5 s, les LED et l'écran reviennent au dernier geste reçu (ou s'éteignent s'il n'y en a pas). L'ESP32 publie `event:"game"` puis `event:"game_end"` sur le sujet d'état (`leds` reflète l'état courant). Mêmes limites que le message de geste : 256 octets, 10 messages par seconde (`rate`), codes de rejet `too_big`, `bad_json`, `not_object` en plus de ceux du tableau.

## 4. Message d'état (ESP32 → web)

```json
{"state":"online","event":"applied","fingers":1,"gesture":"ONE_FINGER","leds":[1,0,0],"ack":42,"rejected":0,"rssi":-45,"uptime":123}
```

| Champ | Type | Règle |
|---|---|---|
| `state` | `"online"` \| `"offline"` | `offline` = testament (LWT) publié par le broker |
| `event` | chaîne | `boot` \| `applied` \| `rejected` \| `heartbeat` |
| `fingers`, `gesture` | entier / chaîne ou `null` | dernier geste appliqué (`null` avant la première commande valide) |
| `leds` | `[0\|1, 0\|1, 0\|1]` | état réel des LED1, LED2, LED3 |
| `pose` | chaîne | présente seulement si la dernière commande valide portait une pose |
| `ack` | entier ou `null` | dernier `seq` appliqué |
| `rejected` | entier | messages rejetés depuis le démarrage |
| `reason` | chaîne (si `event="rejected"`) | code du §5 |
| `rssi`, `uptime` | entiers | dBm, secondes |

Publication : à la connexion (`boot`, retained), après chaque commande appliquée, après chaque rejet, puis **toutes les 15 s** (`heartbeat`). Testament : sujet `status`, charge `{"state":"offline"}`, QoS 1, retain. Côté web : ESP32 « inconnu » avant le premier état, « hors ligne » après un testament **ou** 45 s sans état.

## 5. Validation (identique JS et C++)

Ordre des contrôles et code de rejet :

1. taille > 256 octets → `too_big`
2. JSON illisible → `bad_json`
3. racine non objet (tableau, nombre, `null`…) → `not_object`
4. `fingers` absent, non entier ou hors 0..5 → `bad_fingers`
5. `gesture` absent, non texte ou hors table → `bad_gesture`
6. `gesture` ≠ nom attendu pour `fingers` → `mismatch`
7. `detected` absent ou ≠ `true` → `bad_detected`
8. `pose` présent mais ni `THUMBS_UP` avec `fingers`=1 ni `VICTORY` avec `fingers`=2 (y compris `null`, nombre, chaîne vide) → `bad_pose`
9. `seq` présent mais pas un entier ≥ 0 → `bad_seq`
10. plus de 10 messages traités dans la même seconde (côté ESP32) → `rate`

Écart connu : un nombre écrit `1.0` est un entier pour JavaScript (accepté) mais un décimal pour ArduinoJson (rejeté `bad_fingers`). L'application n'envoie jamais ce format.

Un message rejeté ne change **aucune** sortie ; l'ESP32 l'écrit sur la console série, incrémente `rejected` et publie `event:"rejected"`.

## 6. Catalogue partagé de messages invalides (tests T12)

`tools/mqtt-cli.mjs bad <nom>` publie : `not-json`, `empty-object`, `fingers-6`, `fingers-neg`, `fingers-float`, `fingers-string`, `gesture-unknown`, `gesture-mismatch`, `detected-false`, `detected-missing`, `array`, `null`, `seq-negative`, `too-big`. Les tests unitaires de `messages.js` et les essais sur l'ESP32 utilisent la même liste.

## 7. Sécurité

- Aucun secret : pas d'identifiant ni de mot de passe de broker dans le code distribué.
- La salle aléatoire rend le sujet difficile à deviner, **sans** en faire un secret : traiter le broker comme public.
- Les messages d'état reçus par le navigateur sont affichés en texte (jamais en HTML).
- Passer à un broker privé avec authentification avant tout usage réel.
