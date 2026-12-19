# Cité centrale 3D — Chapeau de paille

Application web 3D indépendante, conçue comme le siège virtuel de l'organisation.

## Lancer localement

```bash
cd city-3d
npm install
npm run dev
```

Créer une version de production :

```bash
npm run build
npm run preview
```

## Navigation

- Glisser / toucher : orbiter autour de la cité.
- Molette / pincement : zoom.
- Clic / toucher sur un bâtiment : afficher sa fiche.
- « Entrer dans les bureaux » : ouvrir l'espace institutionnel de démonstration.
- Barre latérale : cadrer les quartiers principaux.

## Institutions représentées

Palais présidentiel, État-major, Premier ministère, centre de recrutement, centre financier, centre technologique, centre des opérations et archives centrales.

## État d'intégration

La scène, les bâtiments, les interactions et les espaces de bureaux sont une première interface fonctionnelle. Les fiches et espaces intérieurs sont pour l'instant des structures de présentation : aucune donnée métier, authentification ou action financière n'est simulée. La prochaine intégration reliera chaque espace aux API et aux permissions existantes du noyau Chapeau de paille.
