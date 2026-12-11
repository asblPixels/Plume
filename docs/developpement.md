# Développement de Plume

## Structure du dépôt

| Dossier | Rôle |
| --- | --- |
| `js/`, `css/`, `icons/`, `vendor/` | Application web et ressources |
| `desktop/` | Application Electron et installateur Windows |
| `mobile/` | Applications Android et iOS avec Capacitor |
| `flatpak/` | Manifeste du paquet Flatpak |
| `tests/` | Tests et scripts de recette |
| `outils/` | Outils de préparation et manifeste de version |

## Lancement local

À la racine du dépôt, lancer `python3 -m http.server 8765`, puis ouvrir
[localhost:8765](http://localhost:8765/). Pour l’application de bureau,
exécuter `npm ci` puis `npm start` dans `desktop/`.

## Vérification

Après une modification des fichiers servis, régénérer le manifeste avec
`node outils/version.js`, puis le vérifier avec `node outils/version.js --check`.
Tests de l’interface (serveur local lancé, Playwright et Chrome installés) : `python3 tests/ouverture.py`
(ouverture directe, fermeture), `python3 tests/edition.py` (édition) et `python3 tests/infobulles.py`
(info-bulles et couverture de tous les éléments interactifs) et `python3 tests/grand_public.py`
(accueil, courriers à remplir, Envoyer, historique, sauvegarde visible et récupération). Les textes des info-bulles sont
centralisés dans `js/infobulles.js`.
Les scripts de recette qui lisent ou produisent un corpus local (`formats.py`, `pdf.py`,
`demarrage.py`, `bureau.js`…) utilisent le dossier `$PLUME_TEST_DIR` (par défaut `/tmp/plume-test`).
L’audit structurel du DOCX et la réouverture dans Word sont décrits dans le
[protocole d’interopérabilité](compatibilite-word.md).

## Distribution

Les éditions publiées et leurs sommes de contrôle sont sur
[GitHub Releases](https://github.com/asblPixels/Plume/releases).
L’application web est servie par GitHub Pages depuis la branche principale.
