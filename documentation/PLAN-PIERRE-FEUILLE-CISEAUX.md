# Plan de travail : page « Pierre-Feuille-Ciseaux » (jouer contre le robot)

Demande (2026-12-11) : une nouvelle page du site où l'on joue à Hajara · Waraka · Miqas contre un robot, avec la main devant la caméra, en deux modes : **normal** et **impossible** (le robot gagne toujours). Résultat visé : professionnel, accessible, testé.

## 1. Décisions de conception
| Sujet | Décision | Pourquoi |
|---|---|---|
| Geste → coup | 0 doigt = Pierre ; 2 doigts = Ciseaux ; 4 ou 5 doigts = Feuille ; 1 ou 3 = non reconnu | Réutilise la reconnaissance et le calibrage déjà prouvés (aucun nouveau modèle) |
| Lecture du coup | fenêtre de 0,9 s après « Hop ! » ; coup retenu = le plus fréquent, au moins 4 images valides | Évite de lire le geste de transition |
| Mode normal | le robot **s'engage avant vous** : il tire son coup au hasard (`crypto.getRandomValues`) et affiche l'empreinte SHA-256 de `coup:clé`. À la révélation, la page recalcule l'empreinte et affiche « Vérifié » | Équité démontrable, pas seulement affirmée |
| Mode impossible | le robot joue **après avoir vu votre coup** (il prend le coup qui bat le vôtre). Geste illisible = victoire du robot par forfait. L'écran dit clairement « Le robot triche » | Le robot gagne à tous les coups, sans mensonge sur la règle |
| Partie | premier à 3 manches ; égalité = manche rejouée (non comptée) | Règle classique |
| Sans caméra | trois gros boutons Pierre / Feuille / Ciseaux (clavier P, F, C) | Accessibilité, téléphone, caméra en panne |
| ESP32 / MQTT | non utilisés par cette page | Contrat MQTT inchangé ; extension possible plus tard (LED = résultat) |
| Technique | modules ES sans build, CSP inchangée (aucun style en ligne), jetons de couleur et thème clair/sombre de `style.css`, `prefers-reduced-motion` respecté | Cohérence avec le site |

## 2. Lots
| Lot | Contenu | Fichiers (exclusifs) | Critère d'acceptation | État |
|---|---|---|---|---|
| P1 | Logique pure : coups, vainqueur, geste → coup, stratégies du robot, empreinte d'équité, manche et partie | `web-app/js/rps/game.js`, `tests/rps.test.mjs` | Tests : 9 combinaisons, mapping des doigts, mode impossible = 0 défaite sur 10 000 tirages, mode normal ≈ équilibré, empreinte vérifiable et falsification détectée | **Fait** |
| P2 | Page et style : robot SVG animé, mains SVG, tableau des scores, historique, règles, boutons | `web-app/rps.html`, `web-app/css/rps.css` | Pas de style en ligne ; lisible en clair et sombre ; une colonne à 400 px | **Fait** |
| P3 | Branchement caméra, compte à rebours, fenêtre de lecture, boutons et clavier | `web-app/js/rpsApp.js` | Une partie complète jouable avec les boutons ; avec caméra, mêmes règles | **Fait** |
| P4 | Statistiques locales (parties, victoires par mode, meilleure série), mode choisi mémorisé | dans `rpsApp.js` | Données dans `localStorage` seulement, accès protégé par try/catch | **Fait** |
| P5 | Navigation entre les deux pages, `vercel.json` et workflow Pages inchangés | `index.html`, `rps.html` | Lien visible des deux côtés | **Fait** |
| P6 | Tests statiques, parcours réel dans Chrome (boutons), documentation, verdict de Boss, push | `tests/static.test.mjs`, `README.md`, `tests.md` | Tests verts ; parcours consigné ; ce qui n'est pas prouvé est dit | **Fait** sauf push (en attente d'accord) |

## 3. Risques
| Risque | Parade |
|---|---|
| Caméra de l'utilisateur absente | Boutons et clavier ; la page l'annonce |
| Geste mal lu | Fenêtre de lecture, coup majoritaire, affichage du coup lu avant le verdict |
| « Impossible » perçu comme truqué sans le dire | Bandeau « Le robot triche » et règle écrite dans la page |
| Régression du site principal | `index.html` seulement reçoit un lien ; tests existants relancés |

## 4. Non prouvé tant que non fait
Lecture des gestes sur vraie main pour cette page (la caméra de l'utilisateur est actuellement absente côté Windows).

## 5. Résultat (2026-12-11)
- **Prouvé** : 111 tests verts (10 de logique, 1 statique de la page). Parcours réel dans Chrome (localhost:5173/rps.html) aux boutons : mode impossible = 3 manches perdues sur 3 ; mode normal = manches gagnées, perdues et égalités, empreinte « Vérifié » à chaque manche ; statistiques et historique mis à jour ; aucune erreur console ; pas de défilement horizontal à 375 px.
- **Non prouvé** : lecture des gestes à la caméra (caméra de l'utilisateur absente côté Windows), rendu sur vrai téléphone, lecteur d'écran.
- **Verdict de Boss (auto-relecture, à confirmer)** : PASS pour le jeu aux boutons ; « non prouvé » pour la caméra. Amélioration proposée : un mode d'entraînement qui affiche en direct le coup lu avant le « Hop ! », pour vérifier la caméra sans jouer.

## 6. Ajouts du 2026-12-11 (suite)
- Jeu automatique à la caméra : décompte 3-2-1-Hop, minuteur, pause entre manches, bouton pause/reprise.
- Sons WebAudio (coupables, choix mémorisé), vibration, main du robot qui pompe pendant le décompte.
- Aperçu en direct pendant le décompte : « Je vois : Pierre » / « Je ne vois pas votre main ». Seules les images après « Hop ! » comptent pour le coup retenu.
- Non prouvé : tout ce qui touche la caméra (aucune caméra côté Windows) ; sons et animation non vus ni entendus par l'auteur.
