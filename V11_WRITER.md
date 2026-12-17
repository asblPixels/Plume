# V11 Ultimate — référentiel Writer uniquement

Source : LibreOffice Getting Started Guide 26.2, chapitre 2 et sections transversales applicables à Writer. Implémentation indépendante, respect des licences. Aucun module Calc, Impress, Base ou Draw autonome.

## Inventaire initial du ruban

La présence d'une commande ne démontre ni sa fidélité DOCX/ODT ni son fonctionnement complet.

| Domaine | Commandes observées dans js/ribbon.js | Écarts à instruire |
|---|---|---|
| Édition | Police, paragraphes, listes, recherche/remplacement | Césure, AutoTexte, synonymes, recherche avancée |
| Styles | Galerie, styles de tableau | Styles personnalisés et héritage, styles de page, cadre, liste et caractère |
| Pagination | Marges, orientation, colonnes, sauts, en-têtes et pieds | Sections indépendantes, pages paires/impaires, numérotation complexe |
| Insertion | Images, graphiques, tableaux, équations, signets | Ancrage, habillage, formes, objets liés, champs dynamiques |
| Références | Sommaire, notes, légendes | Index, bibliographie, renvois, notes de fin, documents maîtres |
| Publipostage | Destinataires, champs, aperçu, fusion | Enveloppes, étiquettes, sources et règles conditionnelles |
| Révision | Commentaires, suivi, acceptation/rejet, comparaison | Fusion, fidélité des révisions et anonymisation |
| Formulaires | Formulaire PDF | Contrôles de contenu DOCX/ODT, validation et protection |
| Accessibilité | Lecture facilitée, règle, syllabes, lecture vocale | Navigation clavier, audit accessibilité et export accessible |
| Automatisation | À inventorier hors ruban | Macros sécurisées, raccourcis et extensions |
| Formats et sécurité | À inventorier hors ruban | DOCX/ODT aller-retour, EPUB, signatures, chiffrement et caviardage réel |

## Ordre de travail

1. Inventorier les moteurs et tests existants avant chaque lot. Ne pas dupliquer une fonction.
2. Priorité aux styles et à la fidélité documentaire, puis références, formulaires, automatisation et outils avancés.
3. Pour chaque fonction : test ciblé, persistance, aller-retour DOCX/ODT lorsque pertinent, traduction FR/NL/EN/DE, clavier et trois clics pour les actions principales.
4. Préserver PDF, OCR, scanner, dictée, mise à jour et quatre habillages. Aucun changement de version publique pendant la stabilisation V10.
5. Regrouper les corrections, synchroniser le manifeste, exécuter la qualification complète avant compilation et publication. Aucun test désactivé.

Statut : inventaire initial des commandes uniquement. Aucun écart n'est déclaré définitivement absent ou résolu sans inspection du moteur et test.

## Organisation documentaire

- README : présentation publique unique.
- Guides publics : un document par usage, sans rapports internes.
- Notes de version : historique utilisateur, sans duplication des guides.
- AGENTS.md : règles de travail ; AGENT_MAP.md : points de reprise.
- V11_WRITER.md : suivi fonctionnel V11.
- Les anciens cahiers V8–V10 restent provisoirement disponibles aux développeurs jusqu'au transfert de leurs critères encore applicables. Ne pas supprimer une exigence active, une licence ou une référence utilisée par les tests.
