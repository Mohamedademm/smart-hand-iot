# Protocole du test L3 : précision du comptage sur vraies mains

But : mesurer combien de fois chaque geste est correctement compté, après calibrage. Critère du plan : au moins 90 % de gestes corrects par pose. Durée : environ 10 minutes.

## Préparation
1. `npm start`, ouvrir `http://localhost:5173/?debug` dans Chrome (le mode `?debug` affiche rapport et angle de chaque doigt).
2. « Démarrer la caméra », accepter l'autorisation.
3. Ouvrir « Calibrage de la main », cliquer « Calibrer », montrer la main ouverte puis le poing. Attendre « Calibrage terminé ».
4. Ouvrir « Débogage » (images par seconde, mesures par doigt). Visé : au moins 15 images par seconde.

## Mesure automatique (recommandée)
Ouvrez « Test de précision » puis « Lancer le test ». La page vous demande 18 gestes à tour de rôle (chaque geste de 0 à 5, trois fois, ordre alterné), laisse 2,5 s pour prendre la pose puis mesure 1,5 s, sans rien envoyer à l'ESP32. À la fin, « Copier le résultat » et collez-le dans la conversation : le texte contient le score global, le score par geste, les confusions (ce qui a été compté à la place) et les images par seconde. Refaites le test sous un autre éclairage pour comparer (critère : au moins 90 % par geste).

## Mesure manuelle (variante)
Pour chaque éclairage (A : lumière du jour de face, B : lumière artificielle, C : contre-jour léger), montrez **chaque geste 10 fois**, en le gardant 2 secondes, en retirant la main entre deux essais. Le geste compte comme **correct** si le chiffre affiché (« Geste reconnu ») est le bon au bout de 2 secondes.

Gestes : 0 (poing), 1 (index), 2 (index + majeur), 3, 4 (sans pouce), 5 (main ouverte).

| Geste montré | A : corrects / 10 | B : corrects / 10 | C : corrects / 10 | Compté à la place (si erreur) |
|---|---|---|---|---|
| 0 |  |  |  |  |
| 1 |  |  |  |  |
| 2 |  |  |  |  |
| 3 |  |  |  |  |
| 4 |  |  |  |  |
| 5 |  |  |  |  |

Variante (facultative) : refaire le geste 1 avec le pouce seul levé, puis la main gauche si vous avez fait la droite.

## Ce qu'il faut me renvoyer
- Le tableau rempli (une photo ou le texte suffit).
- Pour chaque geste mal compté : ce que vous avez montré, ce qui s'est affiché, et si possible les lignes « rapport · angle » du panneau Débogage à cet instant.
- La caméra utilisée (PC ou téléphone) et la valeur des images par seconde.

## Après
Je dépouille les résultats, je règle `CONFIG.recognition` si un geste est systématiquement confondu (en vérifiant que les 83 tests restent verts), je consigne le tableau dans `tests.md` et je marque L3 « Fait » ou « Partiel » selon le critère de 90 %.
