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
| Slack | coordination, messages et notifications | lecture ; envoi soumis à approbation | à implémenter |
| Discord | coordination via bot et notifications | lecture ; envoi soumis à approbation | à implémenter |
| Notion | pages, bases et wiki de référence | lecture + brouillons | à implémenter |
| Stripe | paiements, soldes et factures | lecture seule ; remboursements et captures approuvés | à implémenter |
| HubSpot | contacts, entreprises, deals et pipeline | lecture seule au départ | à implémenter |
| Meta Business | pages Facebook, Instagram Insights et statistiques publicitaires | lecture seule ; publication et dépenses approuvées | à implémenter |
| TikTok for Business | campagnes, annonces et rapports | lecture seule ; campagnes et budgets approuvés | à implémenter |
| Google Analytics 4 | rapports d'audience, acquisition et conversion | lecture seule | à implémenter |
| Google Search Console | performances SEO, requêtes et sitemaps | lecture seule ; soumission approuvée | à implémenter |
| Cloudinary | bibliothèque média, recherche et transformations | lecture ; upload et suppression approuvés | à implémenter |
| Canva | rechercher les designs et dossiers, créer et modifier des designs, gérer les assets et exporter (PDF, PNG, JPG, PPTX, MP4) | OAuth par utilisateur ; créations en brouillon ; partage/publication soumis à approbation | à implémenter |
| n8n | workflows et exécutions inter-services | lecture ; création, activation et déclenchement approuvés | à implémenter |
| Odoo | ERP, ventes, achats, factures et inventaire | lecture seule ; écritures métier approuvées | à implémenter |
| WhatsApp Business | modèles, statuts et messages client | lecture ; envoi approuvé et conforme aux modèles/politiques | à implémenter |

## Connecteurs complémentaires recommandés

### Priorité haute
1. **Slack ou Discord** : coordination et notifications. Les deux connecteurs sont prévus, mais un seul sera activé au premier déploiement.
2. **Notion** : documentation et wiki, en complément du journal canonique Neon.
3. **Stripe** : paiements, factures et remboursements ; toute opération financière est soumise à approbation.
4. **HubSpot** : CRM, prospects, pipeline et historique client.
5. **Cloudinary** : bibliothèque média et transformations contrôlées.
6. **n8n** : automatisations inter-services ; aucun workflow ne peut être activé sans approbation.
7. **Canva** : création et adaptation de visuels, présentations et supports de campagne ; export contrôlé et revue humaine avant diffusion.

### Priorité moyenne
7. **Meta Business** : Instagram, Facebook et statistiques ; publication et dépenses publicitaires soumises à validation.
8. **TikTok for Business** : analyse et campagnes, avec budget verrouillé.
9. **Google Analytics 4** : trafic, acquisition et conversion.
10. **Google Search Console** : référencement, requêtes et sitemaps.
11. **Odoo** : ERP, achats, ventes, facturation et stocks si plusieurs activités le justifient.
12. **WhatsApp Business Platform** : relation client et notifications via l'API officielle, avec consentement et règles de modèles applicables.

Google Forms, Airtable, Brevo/Mailchimp et les analytics produit restent des extensions possibles, non prioritaires.

## Règles de sécurité obligatoires

- OAuth et secrets conservés côté serveur dans un gestionnaire de secrets ; jamais dans le navigateur, les prompts, les journaux ou Git.
- Un compte de service ou une connexion par organisation, avec scopes minimaux et révocables.
- Pour le serveur Canva MCP distant, prévoir une autorisation OAuth par utilisateur ; ne pas supposer qu'une connexion de service ou un compte partagé est pris en charge. Les secrets OAuth restent côté serveur.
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
7. Notifications Slack ou Discord, puis Notion.
8. Canva : création, recherche, modification et export de designs ; OAuth utilisateur et validation avant toute diffusion.
8. HubSpot, Stripe, Cloudinary et Google Analytics / Search Console.
9. Meta, TikTok et WhatsApp Business avec autorisations et garde-fous spécifiques.
10. n8n et Odoo après audit des workflows et opérations métier.
11. Tests de sécurité, audit et activation progressive par décision présidentielle.

## Limites explicites

- « Chrome » désigne un navigateur automatisé isolé côté serveur. Cela ne donne pas accès automatiquement au Chrome personnel du téléphone ou de l'ordinateur de l'utilisateur.
- YouTube est une API distincte ; l'accès aux données privées d'une chaîne nécessite une autorisation OAuth appropriée.
- Shopify nécessite un accès Admin API autorisé sur une boutique ; le connecteur ne doit pas recevoir des droits de paiement ou de gestion plus larges que nécessaire.
- Le fait qu'un fournisseur propose un serveur MCP ne signifie pas qu'il est officiellement maintenu, sûr ou compatible. Chaque serveur doit être évalué, épinglé à une version et testé avant connexion.
- Aucune connexion externe n'est déclarée active dans ce document.
