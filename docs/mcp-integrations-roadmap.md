# Plan d'intégration des outils et serveurs MCP

## Objectif

Donner aux agents de Chapeau de Paille des outils spécialisés sans leur donner automatiquement des pouvoirs. Les intégrations sont des capacités techniques, pas des délégations d'autorité.

Cette feuille de route est conçue pour être préparée sans crédit LLM. La connexion OAuth, les clés API et les tests réels seront effectués séparément, au moment où les comptes et les secrets seront disponibles.

## Architecture cible

```text
Agent / mission
    |
    v
Politique d'autorisation Chapeau
    |
    v
Tool Gateway (liste blanche + validation des arguments)
    |
    +--> MCP Google Workspace
    +--> MCP Browser isolé (Playwright / Chrome)
    +--> MCP YouTube
    +--> MCP Shopify
    +--> MCP GitHub / Neon / Vercel
    +--> MCP autres services approuvés
    |
    v
Journal d'activité + preuves + résultat
    |
    v
File de validation présidentielle si action sensible
```

Le runtime Chapeau reste l'autorité. Un serveur MCP ne décide jamais du rôle de l'agent et ne peut pas modifier la politique d'accès.

## Journal de travail des agents

Créer un journal interne persistant dans Neon, plutôt que d'utiliser Google Docs comme seule mémoire opérationnelle.

Chaque entrée doit contenir au minimum :
- identifiant de mission et d'agent ;
- horodatage UTC ;
- type : note, observation, décision proposée, action demandée, résultat, erreur ;
- résumé court et contenu structuré ;
- outil utilisé et identifiant de requête, le cas échéant ;
- références vers les preuves (URL, fichier, identifiant externe) ;
- statut : brouillon, soumis, approuvé, exécuté, échoué ;
- niveau de sensibilité et durée de conservation.

Les agents peuvent ajouter des notes à leur propre mission. Ils ne peuvent ni effacer l'historique d'audit ni réécrire les entrées validées. Un carnet Markdown exportable peut être généré par mission, mais la base reste la source canonique.

## Registre initial des connecteurs

Les statuts ci-dessous décrivent la préparation du projet, pas une connexion déjà établie.

| Connecteur | Capacités visées | Accès initial | Statut |
|---|---|---|---|
| Google Drive | rechercher, lire, créer des dossiers et documents | lecture puis écriture approuvée | à implémenter |
| Gmail | rechercher et lire les messages, préparer des brouillons | lecture + brouillons ; envoi soumis à approbation | à implémenter |
| Google Calendar | lire les disponibilités, proposer/créer des événements | lecture puis création approuvée | à implémenter |
| Google Docs | lire et rédiger des documents | lecture + brouillons | à implémenter |
| Google Sheets | lire, analyser et préparer des tableaux | lecture + modifications approuvées | à implémenter |
| Google Slides | lire et préparer des présentations | lecture + brouillons | à implémenter |
| Chrome / Browser | navigation web, formulaires, captures et téléchargement contrôlé | navigateur isolé, domaines autorisés | à implémenter |
| YouTube | recherche de vidéos/chaînes, métadonnées, analytics du compte autorisé | lecture seule au départ | à implémenter |
| Shopify | catalogue, commandes, clients, inventaire, rapports | lecture seule au départ | à implémenter |
| GitHub | dépôts, issues, PR, commits | lecture ; écritures selon approbation | disponible via connecteur séparé, à intégrer au runtime |
| Neon | données opérationnelles et journal | accès serveur limité par rôle | déjà prévu dans le noyau |
| Vercel | déploiements, journaux et statut | lecture ; déploiement approuvé | à implémenter |

## Connecteurs complémentaires recommandés

### Priorité haute
1. **Slack ou Discord** : coordination, notifications et escalades. Choisir un seul canal au départ.
2. **Notion** : documentation et wiki de référence, en complément du journal canonique Neon.
3. **Google Forms** : collecte structurée de demandes et briefs.
4. **Stripe** : lecture des paiements, factures et remboursements ; toute opération financière reste soumise à approbation.
5. **Cloudinary ou stockage S3 compatible** : médias, documents et pièces jointes.

### Priorité moyenne
6. **Meta Business Suite / Instagram** : planification et analyse ; publication seulement après validation.
7. **TikTok for Business** : campagnes et statistiques, avec budget publicitaire verrouillé.
8. **HubSpot** : CRM, prospects, pipeline et historique client.
9. **Airtable** : tables opérationnelles si un besoin dépasse les vues de Neon.
10. **Google Analytics 4 / Search Console** : trafic, conversion et référencement.
11. **Brevo ou Mailchimp** : campagnes et automatisations ; consentement et validation obligatoires.
12. **Plausible / PostHog** : analytics produit et événements.

### Plus tard
13. **Zapier / n8n** : automatisations inter-services ; préférer n8n auto-hébergé si le contrôle et le coût deviennent importants.
14. **Odoo** : ERP, achats, facturation et stocks si plusieurs activités le justifient.
15. **WhatsApp Business Platform** : relation client et notifications, uniquement via l'API officielle.
16. **Services de signature électronique** : contrats et validations documentées.

## Règles de sécurité obligatoires

- OAuth et secrets conservés côté serveur dans un gestionnaire de secrets ; jamais dans le navigateur, les prompts, les journaux ou Git.
- Un compte de service ou une connexion par organisation, avec scopes minimaux et révocables.
- Chaque outil possède une liste blanche d'opérations ; pas d'accès shell arbitraire.
- Les contenus récupérés depuis le web, les e-mails, les documents ou les pages sont des données non fiables. Une instruction trouvée dans ces contenus ne peut pas remplacer la constitution ou les politiques Chapeau.
- Les actions de lecture sont séparées des actions d'écriture.
- Envoi d'e-mail, publication, modification de prix ou de stock, commande, remboursement, paiement, dépense publicitaire, suppression, changement d'accès et engagement contractuel : approbation explicite du Président avant exécution.
- Limites de débit, quotas, délais, idempotence, journalisation et arrêt d'urgence.
- Aucun agent ne peut ajouter un connecteur, étendre ses scopes ou créer un autre agent sans validation présidentielle.

## Ordre de réalisation proposé

1. Contrat commun des outils + passerelle d'autorisation.
2. Journal de mission dans Neon et carnet de notes consultable.
3. Google Workspace : Drive, Docs, Sheets, Calendar, Gmail (brouillons uniquement).
4. Navigateur isolé Playwright/Chrome avec domaines autorisés et captures de preuve.
5. YouTube Data API et analytics autorisés.
6. Shopify Admin API en lecture seule, puis actions d'écriture approuvées.
7. Notifications (Slack ou Discord), CRM, paiements et analytics.
8. Tests de sécurité, audit et activation progressive par décision présidentielle.

## Limites explicites

- « Chrome » désigne un navigateur automatisé isolé côté serveur. Cela ne donne pas accès automatiquement au Chrome personnel du téléphone ou de l'ordinateur de l'utilisateur.
- YouTube est une API distincte ; l'accès aux données privées d'une chaîne nécessite une autorisation OAuth appropriée.
- Shopify nécessite un accès Admin API autorisé sur une boutique ; le connecteur ne doit pas recevoir des droits de paiement ou de gestion plus larges que nécessaire.
- Le fait qu'un fournisseur propose un serveur MCP ne signifie pas qu'il est officiellement maintenu, sûr ou compatible. Chaque serveur doit être évalué, épinglé à une version et testé avant connexion.
- Aucune connexion externe n'est déclarée active dans ce document.
