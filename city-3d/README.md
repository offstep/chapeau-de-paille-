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

## Gouvernance IA

Le tableau de bord de gouvernance IA est réservé aux comptes Président actifs. Depuis l'entrée « Gouvernance IA », le Président peut consulter le plafond global, activer ou suspendre les appels, configurer les plafonds et les modèles autorisés de chaque agent, puis associer un compte Neon Auth ayant le rôle Agent. Les données sont chargées depuis l'API sécurisée et les changements sont journalisés côté serveur.

Les modèles proposés dans l'interface proviennent de `OPENAI_MODEL_PRICING_JSON`. Sans cette configuration serveur, aucun budget d'agent ne peut être activé. La migration `006_ai_usage_accounting.sql` doit être appliquée à la base Neon avant d'utiliser ces écrans.

## État d'intégration

La scène 3D, les bâtiments et les espaces de bureaux restent une interface de présentation. La connexion Neon Auth est déjà intégrée. Le nouveau panneau de gouvernance IA lit et modifie les budgets via l'API sécurisée, sous réserve du déploiement du backend et de l'application de la migration 006. Les autres espaces de la cité ne sont pas encore reliés aux données métier.
