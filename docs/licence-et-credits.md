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
| [Tesseract OCR](https://github.com/tesseract-ocr/tesseract) et données `tessdata_fast` (français, anglais, néerlandais, allemand) | Google, communauté Tesseract | Apache 2.0 | `vendor/tesseract/` |
| Polices Marelle et Borel (via [Fontsource](https://fontsource.org)) | Leurs auteurs respectifs | SIL OFL 1.1 | `vendor/fonts/`, textes dans `vendor/fonts/licences/` |

## Signature PDF locale

[node-forge](https://github.com/digitalbazaar/forge) 1.4.4 — Digital Bazaar et contributeurs — BSD-3-Clause. Licence et provenance avec empreintes conservées dans `vendor/pdf-cert/`. La vérification cryptographique ne valide pas la confiance de la chaîne ni une qualification eIDAS. Les clés et mots de passe ne sont pas stockés par Plume.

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

### Composant Windows facultatif (8.1)

qpdf **12.2.0**, archive Windows x64 officielle MSVC, est préparé par `desktop/prepare-qpdf.js`. Son SHA-256 est épinglé, contrôlé avant extraction ; seuls `qpdf.exe` et `qpdf30.dll` sont embarqués. La licence Apache 2.0 et le NOTICE original accompagnent le composant, sélectionnable dans l’installeur. Les binaires ne sont pas ajoutés au dépôt source. La provenance et l’empreinte figurent dans `desktop/third-party/qpdf/PROVENANCE.md`.

Les DLL Microsoft de l’archive sont exclues de la redistribution. Le runtime [Microsoft Visual C++ 2015–2022 x64](https://aka.ms/vs/17/release/vc_redist.x64.exe) reste requis sur le poste. Si le contrôle est indisponible après installation, installez ce prérequis depuis Microsoft puis relancez Plume. Le test de préparation sur le runner Windows ne remplace pas une installation sur un PC vierge.

La signature de distribution dépend de la configuration SignPath du projet ; une empreinte SHA-256 ne remplace pas une signature d’éditeur.

## QR de transfert local (8.2)

qrcode-generator 1.4.4 — Kazuhiko Arase et contributeurs — MIT. Code JavaScript copié sans modification, licence et empreintes de provenance dans `vendor/qr-transfer/`. Les QR sont générés sur l’appareil, sans API externe. WebRTC (moteur du navigateur) assure le transport direct ; aucun serveur STUN/TURN n’est configuré par Plume.

jsQR 1.4.0 — Cozmo et contributeurs — Apache 2.0 ; code original, licence et empreintes dans `vendor/qr-reader/`. Le décodage reste local et fonctionne sans le service expérimental BarcodeDetector du navigateur.
