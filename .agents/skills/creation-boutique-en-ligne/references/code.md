# Intégration et sécurité

## S'adapter à la pile
| Existant | Faire |
|---|---|
| Rien | pile vanilla assemblée par `composer.py` |
| React, Vue, Svelte | composants du projet ; importer les fonctions pures de `lib/features/` |
| Backend en place | un adaptateur convertit ses données au format de `exemples/donnees-fictives.json` |
| CMS ou plateforme e-commerce | ses extensions ; la bibliothèque sert de liste de contrôle |

## innerHTML
`lib/sections.js` rend des chaînes. Règles pour toute modification :
- tout texte venant de la base, de l'URL ou d'un champ passe par `esc()`, y compris dans les attributs, toujours entre guillemets ;
- toute adresse (`src`, `href`, `poster`) passe par `safeUrl()` ;
- ne jamais placer de donnée dans `<script>`, `<style>`, un attribut `on…` ou un nom de balise ;
- actions par `data-action` et délégation d'événements ;
- pour du HTML saisi par le vendeur : bibliothèque d'assainissement, sinon texte brut.
En React ou Vue, utiliser l'échappement natif et éviter `dangerouslySetInnerHTML` / `v-html`.

## Commande
Le navigateur envoie identifiants, quantités, choix et zone. Le serveur relit les prix, calcule, crée la commande avec une clé d'idempotence et renvoie les instructions de paiement. La validation côté navigateur aide l'utilisateur, elle ne protège rien.

## Médias
Cadre à ratio fixe + `object-fit: cover`. Vidéo : `muted loop playsinline preload="metadata"`, avec `poster`. Respecter `prefers-reduced-motion` pour tout mouvement ajouté.

## Accessibilité tactile
Cibles de 44 px (le minimum WCAG 2.2 AA est 24 px). Champs avec libellé, images avec `alt`, erreurs avec `role="alert"`.

## Limites de l'assembleur
État en mémoire (perdu au rechargement), une page sans URL par écran, pas de référencement, `adapter.js` à écrire. Ces points sont à traiter avant une mise en production.