# Essai réel du broker privé (L8)

> Statut au 2026-12-09 : non exécuté. Le broker public est conservé (HiveMQ Cloud est devenu payant, essai gratuit seulement). Ce protocole reste valable pour un broker privé.

Prérequis : cluster HiveMQ Cloud, identifiants `web` et `esp32` (Publish and Subscribe). Aucun mot de passe n'est écrit dans le dépôt.

## Étapes
1. Page : « Broker privé », adresse `*.hivemq.cloud`, utilisateur `web`, mot de passe, Connecter. Attendu : statut vert.
2. Wokwi : sketch avec `MQTT_USER`/`MQTT_PASSWORD` renseignés dans la copie collée seulement. Attendu : « MQTT OK » sur l'OLED.
3. Page : démarrer la caméra (ou boutons de test), montrer 0 à 5. Attendu : LED selon la table, OLED à jour.
4. Rejouer les 14 messages invalides (`tools/mqtt-cli.mjs --tls --user web`, mot de passe via `SMART_HAND_MQTT_PASS`). Attendu : compteur de rejets = 14, LED inchangées.
5. Contrôle négatif : mauvais mot de passe dans la page. Attendu : connexion refusée, message clair.

## Résultat
| Étape | Résultat | Date |
|---|---|---|
| 1 à 5 | non exécuté (mots de passe à saisir par l'utilisateur) | |
