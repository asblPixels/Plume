# Carte de reprise Plume

Carte initiale fonctionnelle, non exhaustive. Vérifier les chemins exacts dans le diff ciblé avant modification.

| Domaine | Point de reprise |
|---|---|
| Éditeur DOCX/PDF | `js/tools.js` ; feuille de route `docs/feuille-de-route-v8-v10.md` |
| Dictée locale | `desktop/dictation.js`, `desktop/dictation-vosk.py`, `js/tools.js` ; [guide](docs/dictee-hors-ligne.md) ; tests `desktop/tests/local-speech.test.js`, `desktop/tests/local-vosk.test.js` ; modèles réels et micro à qualifier |
| Transfert local | PR #98 ; QR et WebRTC |
| Distribution | `version.json` ; PR #100 et #101 ; contrôle des fichiers autorisés |
| Qualité | GitHub Actions ; PDS Desktop QA et Compilation |

## Reprise incrémentale

1. Lire le dernier commit et les résultats CI pertinents.
2. Sélectionner un défaut reproductible, consulter uniquement ses dépendances.
3. Corriger au minimum, tester, publier une PR et noter les limites.

Ne pas stocker de secrets ni de détails d'infrastructure privés dans cette carte publique.
