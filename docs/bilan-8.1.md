# Bilan de livraison Plume 8.1

Bilan historique de la 8.1. Les évolutions suivantes figurent dans les [notes de la 8.2](notes-de-version/v8.2.0.md).

Cette livraison complète la version 8.0 existante ; elle ne prétend pas réaliser toutes les propositions V8–V10. Les fonctionnalités déjà livrées sont conservées et les tests restent dans le dépôt.

| Demande | État vérifiable |
|---|---|
| Certificat PDF | Signature locale PKCS#12 RSA/SHA-256, copie distincte ; vérification d’intégrité, signalement des ajouts après signature ; tests générés et Poppler indépendant. Pas de confiance, révocation, eID belge, horodatage ou qualification. |
| Accessibilité PDF | Précontrôle du titre, langue, déclaration de balisage, structure et alternatives des figures. Pas de certification PDF/UA, de création automatique de balises ni de validation de l’ordre de lecture. |
| qpdf Windows | Composant sélectionnable dans l’installeur, archive officielle épinglée et contrôlée par SHA-256 ; prérequis runtime Visual C++ x64. Contrôle `--version` pendant la construction Windows. |
| Windows portable | Retiré des nouvelles constructions ; anciennes releases conservées. |
| Documentation | README, aide PDF, crédits, SBOM, notes et mentions mis à jour. |

## Travaux restant réellement à faire

- Transfert temporaire téléphone–PC avec consentement et QR : absent.
- Édition structurelle complète des paragraphes, polices et tableaux PDF : la retouche actuelle reste visuelle, avec ancien texte présent.
- Validation PDF/A indépendante par veraPDF, production et validation de PDF/UA accessibles.
- Chaîne de confiance, révocation, horodatage et signature qualifiée/eID belge : non implémentés.
- Installation guidée des autres moteurs envisagés : non livrée par cette version.
- Qualification sur scanners WIA/TWAIN, chargeurs recto-verso, appareils photo réels, PC modestes et cinq débutants.
- Validation visuelle manuelle dans Microsoft Word et LibreOffice des échanges complexes.
- Signature effective de l’installeur : dépend de la configuration de signature du dépôt ; vérifier l’artefact final.

La [feuille de route](feuille-de-route-v8-v10.md) et le [cahier des charges](cahier-des-charges-v8-v10.md) détaillent le reste. Le résultat des tests automatiques ne constitue pas une recette matérielle ni une certification.
