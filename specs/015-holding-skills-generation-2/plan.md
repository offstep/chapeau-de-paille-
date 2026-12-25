# Plan d'implémentation

1. Créer six skills originaux à partir des besoins identifiés lors de l'audit AAS.
2. Maintenir chaque skill indépendant du fournisseur et sans dépendance implicite à un MCP.
3. Ajouter les six entrées au registre avec statut documented, risque et mode d'automatisation adaptés.
4. Ajouter des scénarios déclaratifs couvrant les cas de refus, les données manquantes, les effets externes et les erreurs critiques.
5. Mettre à jour le README et le catalogue.
6. Exécuter le validateur structurel et examiner les diffs.
7. Ne pas fusionner vers main, ne pas activer de runtime et ne pas déclarer les scénarios passés sans exécution réelle.
