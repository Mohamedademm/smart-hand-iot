# Script de tournage de la démonstration (lot L7)

Durée visée : 60 à 75 s, sans coupure. Livrable : un fichier vidéo (MP4) ou GIF, qui sera intégré au README et à la fiche de présentation.

## 1. Avant de filmer (liste de vérifications)

| # | Vérification | Comment |
|---|---|---|
| 1 | Tests verts | `npm test` : 70 tests passent |
| 2 | Page locale lancée | `npm start`, ouvrir `http://localhost:5173/` dans Chrome |
| 3 | Simulation Wokwi lancée et **visible** | Importer `esp32/sketch.ino`, `wokwi/diagram.json`, `wokwi/libraries.txt`, cliquer ▶ ; attendre `[MQTT] connecte` dans la console. Le chronomètre doit afficher une vitesse proche de 100 % (à 3 % : fenêtre masquée) |
| 4 | Page : « ESP32 : en ligne » | Visible en haut à droite de la page après la caméra |
| 5 | Calibrage fait | Panneau « Calibrage de la main » : main ouverte, puis poing. Message « Calibrage terminé » |
| 6 | Éclairage | Lumière de face, fond uni, main entière dans l'image |
| 7 | Fenêtres | Page à gauche, Wokwi à droite, côte à côte (chacune environ la moitié de l'écran 1920 px). Fermer les autres onglets et notifications |
| 8 | Répétition | Dérouler une fois le scénario sans enregistrer : chaque geste doit être reconnu du premier coup |

## 2. Enregistrer

Windows + Alt + R (Xbox Game Bar) enregistre la fenêtre active ; pour voir les deux fenêtres, utiliser Windows + G puis « Capturer » en plein écran. Le fichier est dans `Vidéos\Captures`. Arrêter avec le même raccourci.

## 3. Déroulé chronométré

| Temps | Action à l'écran | Ce que le spectateur doit voir |
|---|---|---|
| 0 – 5 s | Plan fixe page + Wokwi, caméra démarrée, main hors champ | « Aucune main détectée », « ESP32 : en ligne », OLED « En attente d'un geste » |
| 5 – 12 s | Poing | Page : 0 doigt, main fermée dessinée ; LED toutes éteintes ; OLED « POING » |
| 12 – 19 s | Index levé | 1 doigt ; LED 1 ; OLED « 1 DOIGT » |
| 19 – 26 s | Deux doigts | 2 doigts ; LED 2 ; OLED « 2 DOIGTS » |
| 26 – 33 s | Trois doigts | 3 doigts ; LED 3 |
| 33 – 40 s | Quatre doigts | 4 doigts ; LED 1 + 2 |
| 40 – 47 s | Main ouverte | 5 doigts ; LED 1 + 2 + 3 ; OLED « OUVERTE » |
| 47 – 53 s | Retirer la main | « Aucune main détectée » ; LED inchangées (rien n'est envoyé sans main) |
| 53 – 60 s | Cliquer « Couper MQTT » | État déconnecté, page toujours utilisable |

Garder chaque geste immobile environ 2 s : le filtre temporel demande 5 images identiques pour confirmer.

## 4. Après le tournage

1. Mettre le fichier dans `documentation/screenshots/` sous le nom `demo.mp4` (ou me donner son chemin).
2. Je le convertis en GIF de moins de 5 Mo si `ffmpeg` est disponible, l'ajoute au README (§ Démonstration) et à `PRESENTATION.html`, régénère la fiche, relance les tests puis pousse.
3. Noter dans `tests.md` : gestes mal reconnus pendant la répétition (geste montré → geste compté). C'est la base du lot L3.

## 5. Critères d'acceptation du lot L7

- Les 6 gestes sont reconnus du premier coup, sans coupure.
- Page et OLED/LED visibles en même temps à chaque geste.
- Aucune information personnelle à l'écran (onglets, favoris, e-mails, noms de dossiers).
- Fichier de moins de 15 Mo.
