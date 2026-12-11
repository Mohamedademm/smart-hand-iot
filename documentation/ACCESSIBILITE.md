# Accessibilité (lot D2, 2026-12-11)

## Mesuré
Contrastes calculés sur les jetons de `style.css` (formule WCAG), seuil 4,5:1 pour le texte et 3:1 pour les bordures de contrôles :

| Paire | Clair | Sombre |
|---|---|---|
| texte / fond | 15,39 | 16,01 |
| texte / panneau | 17,31 | 14,37 |
| texte secondaire / panneau | 7,93 | 8,33 |
| texte secondaire / zone en retrait | 6,50 | 9,57 |
| texte / accent | 5,94 | 7,11 |
| bandeaux ok, attention, erreur, neutre | 7,75 à 8,60 | 10,28 à 11,22 |
| bordure des contrôles / panneau | 4,56 | 5,16 |

Aucun échec dans les deux thèmes.

## Présent dans le code
Lien d'évitement, `lang="fr"`, zone principale ciblable, états annoncés (`role="status"`, `aria-live`) pour la manche, la caméra et le mode, groupes nommés (`fieldset`/`legend`, `role="group"`), raccourcis P, F, C déclarés (`aria-keyshortcuts`), cibles tactiles de 44 px, focus visible, `prefers-reduced-motion` respecté, images décoratives masquées aux lecteurs d'écran.

## Non prouvé
Parcours complet au lecteur d'écran (NVDA, VoiceOver) ; parcours 100 % clavier sur téléphone ; image d'aperçu de lien (aucune image Open Graph PNG fournie : seuls le titre et la description sont partagés).
