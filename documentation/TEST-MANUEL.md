# Tester le projet soi-même (Wokwi + page web)

Même méthode que celle utilisée pendant les lots L5 et L6. Durée : environ 5 minutes. Projet Wokwi : https://wokwi.com/projects/482475257399163905

## 1. Préparer (fenêtres côte à côte)
1. Ouvrez le projet Wokwi, cliquez ▶ et **gardez cette fenêtre au premier plan et visible** : en arrière-plan, la simulation ralentit (18 à 40 %) et l'ESP32 perd sa connexion MQTT.
2. Attendez dans la console `[WIFI] connecte` puis `[MQTT] connecte`. L'écran OLED affiche « En attente d'un geste » et « MQTT OK ». Le compteur en haut doit être proche de 100 %.
3. Ouvrez la page dans une autre fenêtre, à côté : https://mohamedademm.github.io/smart-hand-iot/ (ou `npm start` puis http://localhost:5173/).

## 2. Test sans caméra, par la page
1. Dans « État IoT », cliquez « Se connecter » : « MQTT : connecté », puis « ESP32 : en ligne » après quelques secondes.
2. Ouvrez « Test sans caméra » : cliquez les boutons 0 à 5.
3. Attendu pour chaque bouton :

| Bouton | LED allumées (Wokwi) | OLED | Page « État IoT » |
|---|---|---|---|
| 0 | aucune | POING | LED 0,0,0 |
| 1 | LED 1 (verte) | 1 DOIGT | LED 1,0,0 |
| 2 | LED 2 (jaune) | 2 DOIGTS | LED 0,1,0 |
| 3 | LED 3 (rouge) | 3 DOIGTS | LED 0,0,1 |
| 4 | LED 1 + 2 | 4 DOIGTS | LED 1,1,0 |
| 5 | LED 1 + 2 + 3 | OUVERTE | LED 1,1,1 |

4. Messages invalides : choisissez un message dans la liste (par exemple « fingers-6 »), cliquez « Publier ce message invalide ». Attendu : la console Wokwi affiche `[REJECT] bad_fingers`, les LED ne changent pas, la page affiche « L'ESP32 a refusé un message » et le compteur de messages refusés monte. La liste de 14 cas et leurs motifs : [CONTRAT-MQTT.md](CONTRAT-MQTT.md) §6.

## 3. Test sans page, par la ligne de commande
```powershell
node tools/mqtt-cli.mjs gesture 3          # LED 3 allumée
node tools/mqtt-cli.mjs bad fingers-6      # rejeté : bad_fingers
node tools/mqtt-cli.mjs status --count 5   # écoute l'état de l'ESP32
```

## 4. Test avec la caméra
Sur la page : « Démarrer la caméra », puis calibrage (panneau « Calibrage de la main »), puis vos gestes. Protocole complet : [PROTOCOLE-L3.md](PROTOCOLE-L3.md).

## 5. Si quelque chose ne marche pas
| Symptôme | Cause probable | Que faire |
|---|---|---|
| Console Wokwi : `[MQTT] echec` ou connexions répétées | Fenêtre Wokwi en arrière-plan ou réseau lent | Mettre Wokwi au premier plan ; vérifier la vitesse (≈ 100 %) |
| Page : « ESP32 : hors ligne » | Simulation arrêtée ou ralentie | Relancer ▶, attendre `[MQTT] connecte` |
| Rien ne change sur l'ESP32 | Salle différente | La salle doit être `2f1bb9e723b02278` dans la page, le croquis et l'outil |
| Boutons de test grisés | MQTT non connecté | Cliquer « Se connecter » |
