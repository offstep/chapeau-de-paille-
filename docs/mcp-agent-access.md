# Politique d'accès MCP des trois agents

## Principes
- Trois agents permanents : Directeur général, Business & Acquisition, Production & Technologie.
- Un connecteur est configuré dans le Centre des intégrations puis délégué par permission.
- Les agents ne reçoivent jamais les secrets d'authentification.
- Autorisation au niveau connexion + agent + outil + type d'opération.
- Refus par défaut ; aucun agent ne peut s'accorder de nouveaux accès.

## Matrice initiale
| Connecteur | Directeur général | Business & Acquisition | Production & Technologie |
|---|---|---|---|
| Canva | lecture des statuts | créer/modifier/exporter des brouillons | créer/modifier/exporter des supports |
| GitHub | lecture et pilotage approuvé | aucun par défaut | issues, code, PR ; écritures approuvées |
| Neon | lecture rapports | métriques commerciales agrégées | accès technique limité |
| Supabase | lecture état projet | aucun par défaut | accès technique limité |
| Vercel/Railway | lecture déploiements | aucun par défaut | logs et déploiements contrôlés |
| Figma | lecture autorisée | lecture supports | conception et édition |
| Slack/Discord | coordination | canaux commerciaux | canaux techniques |
| Notion/Drive/Docs | lecture autorisée | espaces commerciaux | espaces techniques |
| Gmail/Calendar | selon délégation | brouillons et suivi | aucun par défaut |
| Stripe | rapports lecture | rapports et préparation factures | aucun par défaut |
| HubSpot | rapports agrégés | CRM et pipeline | aucun par défaut |
| Meta/TikTok/Analytics/Search Console | rapports agrégés | analyse ; campagnes sous approbation | aucun par défaut |
| Cloudinary | état | lecture assets marketing | gestion média contrôlée |
| n8n | inventaire workflows | lecture workflows commerciaux | conception ; activation approuvée |
| Odoo | rapports consolidés | ventes et CRM | aucun par défaut |
| WhatsApp Business | supervision | conversations et brouillons | aucun par défaut |

Une autorisation de connexion n'autorise pas automatiquement une action. Messages sortants, publications, campagnes, dépenses, paiements, remboursements, changements de prix/stock, suppressions, déploiements production et changements de permissions sont protégés par des validations séparées. Le Président reste l'autorité finale.
