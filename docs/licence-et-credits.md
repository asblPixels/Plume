# Licence et crédits

© 2026 **Pixel's ASBL**. Plume est un logiciel **open source** sous licence **MIT** (voir `LICENSE`).

| Composant | Auteur | Licence |
|---|---|---|
| [JSZip](https://stuk.github.io/jszip/) | Stuart Knightley et contributeurs | MIT |
| [PDF.js](https://mozilla.github.io/pdf.js/) (import des PDF) | Mozilla et contributeurs | Apache 2.0 |
| [jsPDF](https://github.com/parallax/jsPDF) et [html2canvas](https://html2canvas.hertzen.com) (export PDF direct) | James Hall, Niklas von Hertzen et contributeurs | MIT |
| Polices Playwrite FR Moderne / Trad, Andika, OpenDyslexic, Comic Neue, Atkinson Hyperlegible, Lexend (via [Fontsource](https://fontsource.org)) | Leurs auteurs respectifs (TypeTogether, SIL International, Abbie Gonzalez, Craig Rozynski, Braille Institute, Bonnie Shaver-Troup…) | SIL OFL 1.1 — textes dans `vendor/fonts/licences/` |
| Tracés d'icônes [Lucide](https://lucide.dev) | Lucide Contributors | ISC |
| Police du logotype : [Outfit](https://github.com/Outfitio/Outfit-Fonts) (SemiBold, convertie en tracés) | The Outfit Project Authors | SIL OFL 1.1 |

Le nom **Plume**, le logotype (P turquoise #26EFC5 + « lume », police Outfit), l'icône P et l'identité visuelle restent la propriété de Pixel's ASBL (la licence MIT s'applique au code source).

## Composants ajoutés avec l'éditeur PDF (1.5)

| Composant | Auteur | Licence | Emplacement |
|---|---|---|---|
| [pdf-lib](https://pdf-lib.js.org/) | Andrew Dillon et contributeurs | MIT | `vendor/pdf-lib.min.js`, `vendor/pdf-lib-LICENSE.md` |
| [fontkit](https://github.com/foliojs/fontkit) (via `@pdf-lib/fontkit`) | Devon Govett et contributeurs | MIT | `vendor/fontkit.umd.min.js` |
| [tesseract.js](https://github.com/naptha/tesseract.js) et tesseract.js-core | Jerome Wu, Kevin Kwok, Guillermo Webster et contributeurs | Apache 2.0 | `vendor/tesseract/` (`LICENSE`) |
| [Tesseract OCR](https://github.com/tesseract-ocr/tesseract) et données `tessdata_fast` (français, anglais) | Google, communauté Tesseract | Apache 2.0 | `vendor/tesseract/` |
| Polices Marelle et Borel (via [Fontsource](https://fontsource.org)) | Leurs auteurs respectifs | SIL OFL 1.1 | `vendor/fonts/`, textes dans `vendor/fonts/licences/` |

## Outils de compilation et de test (non distribués dans l'application)

Electron (MIT) et Chromium sont distribués avec l’application de bureau. Les avis de leurs dépendances doivent accompagner le paquet. Electron-builder (MIT), Capacitor (MIT), NSIS (zlib/libpng), Flatpak et Snapcraft, Playwright (Apache 2.0), LibreOffice (MPL 2.0), qpdf, Poppler (pdfinfo, pdftotext), pypdf, python-docx, reportlab.

## Lecture des anciens formats (7.6)

`js/anciens.js` est du code propre à Plume (licence MIT), écrit à partir des descriptions publiques des formats (OpenOffice 1.x, AbiWord, WordprocessingML 2003, EPUB, Write, WordPerfect, PalmDOC, HWP 5, Snappy). Aucun composant tiers n’y est inclus.

## Normes et spécifications consultées

ECMA-376 / ISO/IEC 29500 (Office Open XML), OASIS ODF 1.3 / ISO/IEC 26300 (OpenDocument), ISO 32000-1 et 32000-2 (PDF), spécification RTF et formats binaires Word de Microsoft (MS-DOC, Open Specifications).

## Remerciements

Les travaux d'amélioration graphique, de code et d'outils PDF de Plume n'auraient pas vu le jour sans la participation de **M. Stéphane Quain**, Administrateur Délégué de Pixel's ASBL.


## Contrôle PDF externe

Le contrôle qpdf de l’application de bureau utilise un exécutable installé sur le poste ou fourni dans les ressources du paquet. Les versions modernes de qpdf sont sous Apache 2.0. Les composants LibreOffice, Poppler, veraPDF et Ghostscript envisagés pour l’installation personnalisée ne sont pas encore distribués ni intégrés par ce changement. Leurs licences et obligations devront être vérifiées sur les versions effectivement retenues.
