# Une identité par boutique

Le générateur fait varier structure et forme, pas seulement la couleur.

| Axe | Effet dans l'assemblage |
|---|---|
| `accueil` | variante de la bannière **et ordre des sections** |
| `carte` | variante de `product-card` |
| `navigation` | variante de `header-nav` |
| `formes` | rayon des images et boutons |
| `couleurs`, `titres` | variables CSS (la police choisie doit être fournie au projet, sinon repli système) |
| `matiere`, `mouvement` | intention à réaliser à la main : non automatisés |

Conserver le même `themes.json` d'une boutique à l'autre. Les 4 dernières diffèrent par l'accueil et au moins 5 axes ; la teinte s'écarte des 8 dernières autant que possible (le seuil se relâche quand le registre se remplit).
Une couleur refusée par le client est retirée. Comparer les captures côte à côte : le script ne juge pas le goût.