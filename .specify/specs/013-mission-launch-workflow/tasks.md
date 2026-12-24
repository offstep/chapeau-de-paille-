# Tâches — Première conversation directe

## Contrat et découverte
- [x] T001 Auditer adaptateurs, coffre-fort et routes d'intégration.
- [x] T002 Confirmer le support generate_text de l'adaptateur Anthropic.
- [x] T003 Définir le catalogue des connexions éligibles et modèles disponibles.
- [x] T004 Définir conversation, message, envoi, historique et idempotence.
- [x] T005 Vérifier budget et tarification applicables aux appels directs.

## Backend
- [x] T006 Ajouter le stockage persistant des conversations et messages.
- [x] T007 Ajouter un endpoint de catalogue des fournisseurs connectés et modèles vérifiés.
- [x] T008 Ajouter un endpoint d'envoi direct réservé au Président actif.
- [x] T009 Vérifier secret, connexion testée, modèle, plafonds, budget et idempotence avant appel.
- [x] T010 Persister messages, réponses, statuts, modèle, usage et erreurs.
- [ ] T011 Tester succès, modèle invalide, secret absent, connexion inactive, doublon, timeout, erreur fournisseur et budget refusé avec mocks.

## Frontend
- [x] T012 Remplacer la page Missions par l'espace de conversation directe.
- [x] T013 Ajouter création, sélection fournisseur/modèle et composer.
- [x] T014 Afficher historique, réponses et états réels.
- [x] T015 Ajouter reprise/erreur sans double envoi et réouverture.
- [ ] T016 Ajouter tests UI responsive et accessibilité.

## Vérification et livraison
- [ ] T017 Exécuter CI backend + dashboard et revue sécurité.
- [ ] T018 Vérifier le flux complet avec fournisseur mocké, sans appel réel.
- [ ] T019 Demander l'autorisation avant migration/déploiement/activation production.
- [ ] T020 Demander l'autorisation avant le premier appel Anthropic/OpenAI facturable.