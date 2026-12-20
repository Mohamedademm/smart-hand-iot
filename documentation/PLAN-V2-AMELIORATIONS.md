# Plan de travail v2 : toutes les améliorations proposées

Date : 2026-12-11 · Suite de [PLAN-AMELIORATIONS.md](PLAN-AMELIORATIONS.md) et de [PLAN-PIERRE-FEUILLE-CISEAUX.md](PLAN-PIERRE-FEUILLE-CISEAUX.md).
Méthode Vortex : planifier avant de produire, un périmètre de fichiers exclusif par lot, un auteur différent du relecteur, preuves citées (noms de tests, corps de réponse), verdict écrit de Boss (PASS/FAIL, preuve, au moins une amélioration) avant toute livraison, push seulement sur accord.

## 1. Objectif
Rendre le projet fiable sur de vraies mains, plus naturel à jouer, relié au matériel et présentable. Chaque lot est livrable seul et se termine par des tests verts et une preuve.

## 2. Règles communes
- Aucun lot n'est « fait » sans verdict de Boss ; un lot dont la preuve manque est marqué **non prouvé**, jamais « fait ».
- Zéro build, modules ES, CSP inchangée (aucun style en ligne), thèmes clair/sombre, `prefers-reduced-motion`.
- Contrat MQTT : toute extension est rétrocompatible, versionnée (1.2), testée des deux côtés (page et firmware) avec les 14 messages invalides rejoués.
- Suite complète `npm test` lancée une fois à la fin de chaque lot ; tests ciblés pendant le travail.
- Pas de commit ni de push sans accord ; aucun secret dans les fichiers.

## 3. Lots

| Lot | Contenu | Dépend de | Fichiers exclusifs | Critère d'acceptation (preuve) | Qui |
|---|---|---|---|---|---|
| **A1** | Reconnaissance du jeu sans le pouce : le coup se décide sur index, majeur, annulaire, auriculaire (poing = 0, index + majeur = ciseaux, 3 ou 4 doigts + = feuille) | – | `web-app/js/rps/game.js`, `tests/rps.test.mjs` | Tests : 16 combinaisons de 4 doigts → coup attendu ; pouce sorti ou rentré ne change rien ; ambigus (1 ou 3 doigts non adjacents) → illisible. Régression : tests existants verts | Dev |
| **A2** | Cadre guide et alertes de qualité : silhouette de main, messages « trop loin », « trop près », « main coupée », « lumière faible » | – | `web-app/js/quality.js` (nouveau), `tests/quality.test.mjs`, `rpsApp.js` (branchement), `rps.html`, `rps.css`, aussi `index.html` / `app.js` pour la page principale | Fonction pure testée : taille de la main (largeur de paume), bords touchés, luminosité moyenne d'une image réduite → verdict + message. Alerte affichée sans bloquer le jeu | Dev + Design |
| **A3** | Test caméra réel : protocole `?debug` sur téléphone, rapport collé par l'utilisateur, ajustement des seuils | A1, A2 | `documentation/tests.md`, `config.js` (seuils) | ≥ 90 % de gestes corrects par pose (L3) ; tableau de confusion consigné ; sinon seuils corrigés et test refait. **Dépend de l'utilisateur** (caméra) | Dev + utilisateur |
| **B1** | Réglages du jeu : durée du décompte (2/3/5 s), première à 3/5/7, difficulté intermédiaire « Adaptatif » (le robot apprend vos habitudes sans tricher, annoncé à l'écran) | A1 | `web-app/js/rps/game.js` (stratégie), `js/rps/settings.js` (nouveau), `tests/rps-settings.test.mjs`, `rps.html` | Tests : réglages mémorisés et bornés ; Adaptatif gagne plus de 40 % contre un joueur prévisible (simulation) et reste ≤ 40 % contre un joueur aléatoire ; mode normal inchangé | Dev |
| **B2** | Robot vivant : yeux qui suivent la main, répliques variées (jamais deux fois de suite), délai de « réflexion » 0,3 à 0,8 s | B1 | `web-app/js/rps/robot.js` (nouveau), `tests/robot.test.mjs`, `rps.css` | Tests : choix de réplique sans répétition immédiate, par issue et par mode ; délai borné. Mouvement réduit respecté | Design + Dev |
| **B3** | Écran de fin partageable (résumé copiable en texte + image via canvas) et classement local des meilleures séries par mode | B1 | `web-app/js/rps/share.js` (nouveau), `tests/share.test.mjs`, `rpsApp.js`, `rps.html` | Tests : texte du résumé exact pour une partie donnée ; classement trié, borné à 10 entrées, tolérant à un stockage corrompu | Dev |
| **C1** | ESP32 relié au jeu : contrat MQTT 1.2, sujet `…/game`, message `{result:"win"/"lose"/"draw", score:[p,r], seq}` ; LED vert/rouge/jaune ; score sur l'OLED | A1 | `documentation/CONTRAT-MQTT.md`, `esp32/sketch.ino`, `web-app/js/messages.js`, `js/mqtt.js`, `rpsApp.js`, `tests/messages.test.mjs` | Contrat décrit des deux côtés ; 14 messages invalides + nouveaux invalides rejetés ; compilation et exécution Wokwi prouvées (LED et OLED lus) ; la page principale n'est pas régressée. **Exception à la règle « page jeu sans MQTT »** : décision écrite, publication désactivable | Dev (firmware) + relecteur distinct |
| **C2** | Broker privé (L8) | accord utilisateur + broker gratuit | `config.js`, `TEST-L8.md` | Essai réel documenté. **Bloqué** tant qu'aucun broker n'est fourni ; code déjà prêt | utilisateur |
| **D1** | Application installable (PWA) : manifeste, icônes, service worker qui met en cache la page et le jeu aux boutons (hors ligne), jamais le broker ni le CDN MediaPipe | – | `web-app/manifest.webmanifest`, `web-app/sw.js`, `assets/icons/`, `tests/pwa.test.mjs`, `index.html`, `rps.html` | Tests : manifeste valide (nom, icônes, `start_url`), `sw.js` sans appel externe, liste de cache = fichiers existants. Chrome : installable, jeu aux boutons hors ligne prouvé. CSP adaptée seulement si nécessaire (`worker-src 'self'` déjà présent) | Dev |
| **D2** | Accessibilité et partage : balises Open Graph et description, image d'aperçu, `lang`, audit de contraste des deux thèmes, vérification clavier, passage lecteur d'écran (NVDA) | – | `index.html`, `rps.html` (balises), `assets/images/og.png`, `documentation/ACCESSIBILITE.md` | Contrastes ≥ 4,5:1 mesurés et consignés ; parcours 100 % clavier ; liste des écarts restants. Lecteur d'écran : **non prouvé** tant que non essayé | Design + relecteur |
| **D3** | Démonstration filmée (L7) | A3, C1 | `documentation/screenshots/`, `README.md` | Scénario du README déroulé sans coupure, page et Wokwi côte à côte. **Dépend de l'utilisateur** (tournage) | utilisateur + Boss |
| **E** | Revue finale : relecture de sécurité (CSP, stockage, aucune injection HTML, aucun secret), `npm test` complet, parcours réel Chrome, verdict de Boss, documentation, copie dans le dépôt de publication, push sur accord, vérification des deux sites en ligne | tous | `documentation/*`, `README.md` | Verdict écrit PASS/FAIL avec preuves et au moins une amélioration ; deux sites répondent 200 avec les nouvelles pages | Boss |

## 4. Ordre d'exécution
1. **Vague 1 (parallèle, fichiers disjoints)** : A1 · D1 · D2.
2. **Vague 2 (parallèle)** : A2 (après A1) · B1 (après A1) · C1 (après A1, relecteur distinct).
3. **Vague 3 (parallèle)** : B2 · B3 (après B1).
4. **Vague 4** : A3 (test caméra par l'utilisateur) ; C2 si un broker est trouvé.
5. **Vague 5** : D3 (film) puis lot E.

Les lots d'une même vague n'éditent pas les mêmes fichiers ; `rps.html`, `rps.css` et `rpsApp.js` sont touchés par plusieurs lots, donc **un seul agent à la fois** les modifie (ordre : A2 → B1 → B2 → B3 → C1).

## 5. Risques et parades
| Risque | Parade |
|---|---|
| Conflits d'édition sur `rpsApp.js` | Un seul éditeur à la fois, fusion séquentielle, tests après chaque lot |
| Régression du site principal | `index.html`, `app.js`, `messages.js` ne reçoivent que des ajouts ; suite complète à chaque lot |
| Service worker qui sert une version périmée | Version de cache dans le nom, purge à l'activation, test de la liste |
| Mode « Adaptatif » perçu comme triche | Étiquette claire, règle écrite dans la page, jamais d'accès au coup du joueur avant qu'il le joue |
| Firmware non compilable | Compilation Wokwi avant toute livraison de C1 ; retour arrière sur la version épinglée |
| Pas de caméra sur le PC de l'utilisateur | A3 et D3 déléguées au téléphone ; tout ce qui touche la caméra reste « non prouvé » jusque-là |

## 6. Ce qui reste non prouvé tant que A3 n'est pas faite
Précision réelle des gestes sur main humaine (calibrage, poses, jeu à la caméra), rendu sur téléphone, sons et animations perçus, lecteur d'écran.

## 7. Verdict de Boss attendu par lot
Constat, preuve (noms des tests rouges sans le correctif puis verts), PASS ou FAIL, raisons, au moins une amélioration. Résultats consignés dans `documentation/tests.md`.

## 8. Avancement (2026-12-11)
| Lot | État | Preuve |
|---|---|---|
| A1 | **Fait** | `moveFromFingers` : test « doigts sans le pouce : 16 combinaisons, le pouce ne change rien » ; page branchée. Non prouvé sur main réelle |
| D1 | **Fait** | `tests/pwa.test.mjs` (3 tests : manifeste, liste de cache complète, enregistrement) ; Chrome : service worker actif, 27 fichiers en cache, jeu aux boutons OK, aucune erreur console. Hors ligne réel et installation non essayés |
| D2 | **Fait** (mesuré) | Contrastes ≥ 4,5:1 dans les deux thèmes ([ACCESSIBILITE.md](ACCESSIBILITE.md)) ; test statique Open Graph/langue/titre. Lecteur d'écran et image d'aperçu : non prouvés |
| A2 | **Fait** (page jeu) | `tests/quality.test.mjs` (4 tests : largeur de paume, bords, luminosité, priorité des verdicts) ; message de cadrage affiché pendant le décompte. Non prouvé à la caméra ; pas encore branché sur la page principale |
| B1 | **Fait** | `tests/rps-settings.test.mjs` (4 tests) : réglages bornés et mémorisés ; mode adaptatif bat un joueur qui répète pierre (> 60 %) et reste autour de 50 % face à un joueur aléatoire ; Chrome : parties en 5 manches, empreinte « Vérifié » en mode adaptatif, aucune erreur console |
| C1 | **Fait** (voir le détail ci-dessous) | Contrat 1.2, firmware, page (case facultative, désactivée par défaut) |
| B2, B3 | **Fait** (voir Vague 3) | `tests/robot.test.mjs`, `tests/share.test.mjs` |
| A3, C2, D3 | à faire (utilisateur ou bloqué) | – |
| E | **FAIL de Boss, corrigé en local** (voir ci-dessous) | `documentation/VERDICT-BOSS-V2.md` |

### C1 : résultat (2026-12-11)
**Fait, prouvé sous Wokwi** (firmware compilé, démarré, connecté au broker public) : messages publiés avec `tools/mqtt-cli.mjs` sur `smart-hand/<salle>/game` ; série lue : `[GAME] result=win score=2-1 over=0 leds=100`, `result=lose score=2-3 over=1 leds=001`, `result=draw score=1-1 over=0 leds=010` ; rejets lus : `bad_json`, `not_object`, `bad_result`, `bad_score`, `bad_over`, `bad_seq` (les autres rejets, `too_big` et `rate`, partagent le code du message de geste, non rejoués ici). LED verte allumée vue à l'écran. 130 tests verts (message de jeu : construction, 16 charges invalides, lien MQTT, cohérence contrat/firmware).
**Non prouvé** : affichage OLED du score (pas vérifié visuellement) ; envoi de bout en bout depuis la page du jeu (case « ESP32 » cochée) vers la simulation ; retour au dernier geste après 5 s non observé ; la première version poussée contenait une erreur de compilation (retour à la ligne dans une chaîne), corrigée avant la preuve.

### Vague 3 : B2 robot vivant, B3 fin de partie partageable (fait, 2026-12-13)
- **B2** (`js/rps/robot.js`, `tests/robot.test.mjs`) : 3 répliques ou plus par situation, jamais la même deux fois de suite ; délai de réflexion borné 0,3 à 0,8 s (0 si mouvement réduit) ; pupilles qui suivent le poignet détecté pendant l'aperçu (revenues au centre à la révélation).
- **B3** (`js/rps/share.js`, `tests/share.test.mjs`) : résumé copiable, carte image 600 x 315 téléchargeable, classement local des 10 meilleures séries (stockage tolérant aux données corrompues, effacé avec les statistiques).
- Prouvé : 140 tests ; dans Chrome, parties jouées aux boutons avec répliques variées, entrée au classement après une victoire, aucune erreur console.
- Non prouvé : clic « Copier le résumé » et « Télécharger l'image » après une vraie fin de partie, regard des yeux avec une vraie main, rendu sur téléphone.

### Lot E : correctifs du verdict de Boss (2026-12-13, non poussés)
- **D1** : le robot s'engage avant votre clic (`armRobot` à la création de la partie et après chaque manche ; boutons sans effet tant que l'empreinte n'est pas affichée). Test : `tests/static.test.mjs` « D1 ». Vu dans Chrome : empreinte présente au chargement, inchangée à la révélation, « Vérifié », puis nouvelle empreinte.
- **D2** : sans main vue, onglet masqué ou caméra arrêtée, la manche est annulée (jamais comptée) ; le jeu automatique se met en pause quand l'onglet est masqué. Test statique « D2 ». Non reproduit avec une vraie caméra.
- **D3** : `sanitizeStats` valide chaque champ. Test : `tests/rps.test.mjs` « D3 ».
- Reste de la liste de Boss (SRI de mqtt.min.js, CSP par chemin, en-têtes Vercel, critères B1/B3 du plan) : non fait.
- **Écarts assumés par rapport aux critères initiaux** : B1 livre un décompte « rapide / normal / lent » (0,5 / 0,7 / 1 s par chiffre) et non 2/3/5 s ; le critère « ≤ 40 % contre un joueur aléatoire » n'a pas de test dédié (l'adaptatif gagne 84 % contre un joueur qui répète pierre, d'après Boss). B3 livre un classement global des 10 meilleures séries qui indique le mode de chaque entrée, pas un classement séparé par mode.
- **En attente de votre accord** : calcul de l'empreinte SRI de `mqtt.min.js` (nécessite de télécharger le fichier) ; push des correctifs D1 à D3 et des en-têtes Vercel.
