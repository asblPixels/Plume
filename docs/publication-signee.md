# Publication signée — Plume
Statut : procédure candidate, activation non effectuée.

1. Générer une paire Ed25519 sur un poste de confiance, hors du dépôt (OpenSSL genpkey -algorithm ED25519).
2. Protéger la clé privée par les permissions du système et une sauvegarde chiffrée hors ligne. Ne jamais la transmettre par chat, commit ou journal CI.
3. Exporter la clé publique SPKI PEM et la placer dans desktop/update-trust-key.js. Vérifier son empreinte par un canal indépendant.
4. Générer le manifeste final et vérifier que chaque fichier publié correspond à sa taille et son SHA-256.
5. Définir PLUME_SIGNING_KEY_FILE vers la clé privée externe au dépôt, puis lancer node desktop/sign-manifest.js chemin/version.json.
6. Publier ensemble les fichiers, version.json et version.json.sig sans modifier les octets signés.
7. Tester signature valide, absente, altérée, mauvaise clé, et retour vers la version embarquée.
8. En cas de compromission, suspendre les publications et distribuer un nouvel installateur de confiance avec une nouvelle clé publique.

Le mode transitoire sans clé reste non authentifié. La signature du manifeste web ne signe pas les exécutables Windows et ne remplace pas Authenticode. La protection persistante contre les rétrogradations reste à qualifier. Aucun secret de production ne doit être créé par une PR.
