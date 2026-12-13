# Fidélité Word mesurée (V8-21)

Mesure automatique : chaque document du corpus généré (`tests/fixtures/corpus/word/`, produit par `tests/fixtures/genere_corpus.py`) est ouvert dans Plume puis réenregistré en .docx. L’outil `tests/fidelite_word.py` compare ensuite la structure des deux fichiers.

Taux d’une catégorie = éléments retrouvés / éléments d’origine. Taux d’un fichier = moyenne de ses catégories. Le taux global est la moyenne des fichiers. Ce taux mesure la **structure** conservée, pas l’apparence au pixel près.

**Taux global : 100,0 %** sur 8 documents.

| Fichier | Taux | Détail |
|---|---|---|
| champs.docx | 100,0 % | paragraphes 7/7, titres 1/1, champs 4/4, liens 1/1 |
| entetes.docx | 100,0 % | paragraphes 3/3, titres 1/1, en-têtes et pieds 4/4, champs 2/2 |
| images.docx | 100,0 % | paragraphes 5/5, titres 1/1, cellules de tableau 2/2, images 4/4 |
| listes.docx | 100,0 % | paragraphes 20/20, titres 1/1, listes 14/14 |
| rapport.docx | 100,0 % | paragraphes 15/15, titres 5/5, listes 6/6, cellules de tableau 12/12, images 1/1, gras et italique 2/2 |
| sections.docx | 100,0 % | paragraphes 6/6, titres 3/3, en-têtes et pieds 2/2, champs 1/1, sections 3/3 |
| styles.docx | 100,0 % | paragraphes 17/17, titres 5/5, gras et italique 6/6, alignements 3/3 |
| tableaux.docx | 100,0 % | paragraphes 5/5, titres 1/1, listes 1/1, cellules de tableau 24/24, cellules fusionnées 2/2, gras et italique 3/3 |

## Par catégorie

| Catégorie | Retrouvés | Taux |
|---|---|---|
| Paragraphes (texte) | 78 / 78 | 100,0 % |
| Titres (niveau + texte) | 18 / 18 | 100,0 % |
| Listes (niveau + type) | 21 / 21 | 100,0 % |
| Cellules de tableau | 38 / 38 | 100,0 % |
| Cellules fusionnées | 2 / 2 | 100,0 % |
| En-têtes et pieds | 6 / 6 | 100,0 % |
| Champs (PAGE, DATE…) | 7 / 7 | 100,0 % |
| Liens | 1 / 1 | 100,0 % |
| Images | 5 / 5 | 100,0 % |
| Sections (orientation) | 3 / 3 | 100,0 % |
| Gras et italique | 11 / 11 | 100,0 % |
| Alignements (centré, droite, justifié) | 3 / 3 | 100,0 % |

## Pertes restantes

Aucune perte mesurée sur ce corpus.

## Corrections apportées grâce à la mesure

Première mesure : 86,5 %. Pertes corrigées :
- en-tête et pied courants remplacés par ceux de la première page quand le document a une « première page différente » (`js/editor.js`, `hfEl`) ;
- en-tête et pied hérités d’une section précédente perdus (`js/docx-import.js`, recherche dans les sections précédentes) ;
- champs DATE, AUTHOR, TITLE… transformés en texte simple : ils sont désormais conservés comme champs Word (`pl-champ`).

## Limites

- Un bon taux sur ce corpus ne garantit pas la même fidélité sur tous les documents Word.
- Les graphiques Word (diagrammes) ne sont pas dans le corpus : python-docx ne sait pas les produire ; Plume les garde comme îlots protégés (voir `tests/ilots.py`).
- Polices, couleurs, marges et interlignes ne sont pas comptés ici (voir `tests/mise_en_page.py`).
- Corpus synthétique : de vrais documents d’établissements restent à ajouter.

Relancer la mesure : `python3 tests/fixtures/genere_corpus.py` puis `PLUME_URL=… python3 tests/fidelite_word.py --ecrire`.
