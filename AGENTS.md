# Plume — règles de travail

- Lire `AGENT_MAP.md` puis uniquement le diff et les fichiers concernés.
- Ponytail : correction minimale, réutilisation, aucune abstraction spéculative.
- Vérifier les dépendances avant modification ; tests ciblés puis CI. Ne jamais déclarer un test non exécuté réussi.
- Préserver les parcours en trois clics, la dictée et les formats existants.
- Mettre à jour README/changelog pour les changements utilisateur ; actualiser la carte uniquement si nécessaire.
- Ne pas reconstruire les installateurs hors demande explicite ou publication.
- Ne pas modifier la visibilité du dépôt ni le service public avant validation de la migration.

## Publication : séparation stricte des contenus publics et internes

- Aucun contenu de développement, architecture interne, compilation, CI, tests, agents, missions, tickets, chemins internes, traces de diagnostic ou données confidentielles dans les écrans, aides, onglets, infobulles, messages, documents et pages destinés aux utilisateurs.
- Contrôler récursivement les liens cliquables et leurs destinations, y compris À propos, aide, nouveautés, téléchargements, README public et documents embarqués. Ne pas exposer les notes de conception.
- Préférer une explication utilisateur claire et une action de résolution aux traces techniques. Conserver les diagnostics nécessaires séparément, sans données personnelles ni secrets.
- Préserver les mentions légales, licences, attributions obligatoires, versions, compatibilités et informations de sécurité nécessaires au public. Ne pas masquer les limitations réelles.
- Utiliser une liste explicite de contenus publics autorisés pour les distributions et le site ; exclure les documents internes même lorsqu'ils figurent dans un manifeste de développement. Vérifier les liens et la disponibilité hors ligne des aides avant publication.
- Toute publication exige une recette éditoriale FR/NL/EN/DE, en modes clair et sombre, sur les écrans principaux et leurs destinations. Aucun résultat de recette ne doit être déclaré sans exécution.
