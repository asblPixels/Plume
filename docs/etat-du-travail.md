# État du travail (sauvegarde du 13/12/2026)

Branche de travail : `claude/fin-v8-v9` (rien de publié ; ne pas fusionner sans accord).

## En ligne (main)
- Plume Online **7.6.0** : Ctrl+S avec tous les formats, anciens formats lus par Plume (`js/anciens.js`), nouvel écran d’ouverture, Rendre lisible, Explique-moi, mode école, aide intégrée, scanner (lots, reprise), OCR guidé.
- Windows suit la version en ligne (canal-bureau.json supprimé). Pour publier la V8 : `node outils/set-version.js 8.0.0`, `node outils/version.js`, fusionner, puis créer l’étiquette `V8.0.0` sur github.com.
- Compilation/tests : seulement sur étiquette, chaque mois ou à la demande (Actions › Compilation › Run workflow).

## Fait sur cette branche
- V8-29 corpus de test dans le dépôt (`tests/fixtures/genere_corpus.py`).
- V8-28 `tests/vocabulaire.test.js` ; V8-32 `tests/licences.test.js`.

## Fait aussi sur cette branche (13/12/2026, plusieurs agents)
- Accueil et Ouvrir façon Word (`tests/accueil.py`).
- V8-20 tickets et factures (`js/pratiques.js`), V8-12 test OCR guidé (le code OCR guidé est remis), V8-30 parcours PDF, V8-26 en partie (qpdf non embarqué).
- V9-01, 03, 04, 05, 07 (démarches) ; V9-11, 16, 18, 19, 27, 28 (lecture facilitée, établissements, SBOM, démarrage).

## Reste à faire
1. V8-22 (observation d'utilisateurs réels), V8-26 : embarquer qpdf dans l'installateur Windows ; V8-16/17/19/21/25 en partie.
2. V9-06 formulaires PDF créés dans Plume, V9-08 multilingue, V9-14 (hors dépôt public).
3. Export .docx : les champs de fusion sont perdus (défaut existant).
4. À reporter (matériel, comptes, certificat) : V8-10, 11, 15, 18, 23, 24, 27 ; V9-02, 09, 10, 12, 13, 15, 17, 20–26.
5. Publication : `node outils/set-version.js 8.0.0`, `node outils/version.js`, fusion sur main, puis étiquette `V8.0.0` sur github.com.

## Tests locaux
Serveur : `python3 -m http.server 8765 --bind 127.0.0.1` ; puis `PLUME_URL=http://127.0.0.1:8765 CHROME=<chrome> python3 tests/<test>.py` ; `node --test desktop/tests/*.test.js tests/*.test.js`.
