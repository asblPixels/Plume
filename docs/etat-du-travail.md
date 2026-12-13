# État du travail (sauvegarde du 13/12/2026)

Branche de travail : `claude/fin-v8-v9` (rien de publié ; ne pas fusionner sans accord).

## En ligne (main)
- Plume Online **7.6.0** : Ctrl+S avec tous les formats, anciens formats lus par Plume (`js/anciens.js`), nouvel écran d’ouverture, Rendre lisible, Explique-moi, mode école, aide intégrée, scanner (lots, reprise), OCR guidé.
- Windows bloqué en **7.5.1** par `canal-bureau.json`. Pour publier Windows : supprimer ce fichier, `node outils/set-version.js 8.0.0`, `node outils/version.js`, fusionner, puis créer l’étiquette `V8.0.0` sur github.com.
- Compilation/tests : seulement sur étiquette, chaque mois ou à la demande (Actions › Compilation › Run workflow).

## Fait sur cette branche
- V8-29 corpus de test dans le dépôt (`tests/fixtures/genere_corpus.py`).
- V8-28 `tests/vocabulaire.test.js` ; V8-32 `tests/licences.test.js`.

## Reste à faire (ordre proposé)
0. **Priorité : accueil (menu Fichier) au plus près de Word** : colonne Accueil/Nouveau/Ouvrir/Informations/Enregistrer/Enregistrer sous/Imprimer/Partager/Exporter/Fermer/Options ; « Bonjour » + vignettes Nouveau (vierge, lettre, CV, courrier, scanner, PDF) ; onglets Récents/Épinglés (nom, emplacement, date), recherche, épingler. Identité Plume, sans marque Microsoft. **Aucun émoji** : uniquement les icônes de Plume (`icon()`, tracés Lucide), les variables d’interface `--ui-*`, les polices et le ruban actuels ; améliorer l’UI/UX existante (hiérarchie, espacements, survols, clavier, contraste, mode sombre), pas la remplacer. Fichiers : `js/backstage.js`, `css/plume.css`.
1. V8-20 documents pratiques (tickets, factures : extraction locale + export CSV, valeurs incertaines à confirmer).
2. V8-22 ergonomie par tâche ; V8-26 composants externes (qpdf) ; V8-16/17/19/21/25 en partie ; V8-30.
3. V8-12 : test automatique fiable de la page à l’envers (le test `ocr_guide.py` est sur la branche `claude/ocr-guide`).
4. V9 faisables : 01, 03, 04, 05 (vérifier l’existant), 06, 07, 08, 11, 14, 16, 18, 19, 27, 28.
5. À reporter (matériel, comptes, certificat) : V8-10, 11, 15, 18, 23, 24, 27 ; V9-02, 09, 10, 12, 13, 15, 17, 20–26.

## Tests locaux
Serveur : `python3 -m http.server 8765 --bind 127.0.0.1` ; puis `PLUME_URL=http://127.0.0.1:8765 CHROME=<chrome> python3 tests/<test>.py` ; `node --test desktop/tests/*.test.js tests/*.test.js`.
