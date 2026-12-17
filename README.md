<div align="center">

<img src="icons/icon-512.png" width="96" alt="Logo Plume">

# Plume 8.2

**Écrire, dicter, numériser et modifier vos documents.**

Le traitement de texte et l’atelier PDF libres de **Pixel’s ASBL**.

[**Ouvrir Plume Online**](https://asblpixels.github.io/Plume/) · [**Télécharger Plume**](https://github.com/asblPixels/Plume/releases/latest) · [Assistance](https://github.com/asblPixels/Plume/issues)

Gratuit · Sans compte · Traitement local · Licence MIT

<img src="artwork/plume-design.jpg" width="1100" alt="Maquette du nouveau design : accueil, document et atelier PDF">

*Maquette du nouveau design approuvée — documents et coordonnées d’illustration fictifs.*

</div>

## Tout ce que Plume propose

| Espace | Possibilités |
|---|---|
| **Accueil** | Recherche d’actions, documents récents et épinglés, modèles, accès direct aux tâches, démarrage avec logo et version, interface adaptable, thèmes clair et sombre, quatre habillages facultatifs (Office, LibreOffice, OpenOffice et Pixel’s), choix à contraste renforcé. |
| **Traitement de texte** | Styles, polices, couleurs, listes, tableaux, images, formes, équations, graphiques et champs ; sections, colonnes, en-têtes, pieds de page, pagination, sommaire et notes. |
| **Révision** | Commentaires, réponses, suivi des modifications, comparaison de documents, correction grammaticale, recherche et remplacement. |
| **Dictée hors ligne** | Français, néerlandais, anglais, allemand ; transcription locale, ponctuation vocale, nouvelle ligne et insertion dans le document. |
| **Courriers et organisation** | Modèles de courriers, démarches administratives belges, publipostage CSV, agenda, carnet, pense-bête, classement, lecture de tickets et factures, export CSV. |
| **Lecture et accessibilité** | Polices scolaires et adaptées à la dyslexie, espacement, syllabes colorées, règle de lecture, lecture facilitée, préférences et aide intégrée. |
| **Établissements** | Configuration centralisée, modèles à en-tête, mode école et kiosque. |
| **Fichiers et sécurité** | Sauvegardes locales, récupération, copies de secours, mises à jour avec contrôle d’intégrité, échanges directs entre appareils par QR compact et agrandissable sur le même réseau. |

### Dictée locale, sans serveur audio

- **Windows x64, Linux x64 et macOS Intel / Apple Silicon** : moteur Vosk et modèles locaux FR/NL/EN/DE ; moteur System.Speech local en complément sur Windows.
- **Android et iOS** : reconnaissance native sur l’appareil, avec les langues installées dans le système et sans repli vers une dictée distante.
- **Commandes vocales** : points, virgules, deux-points, point-virgule, points de suspension, point d’exclamation et nouveaux paragraphes.
- Microphone et modèle local requis ; aucun téléchargement ni envoi audio pendant la dictée locale.

[Guide de la dictée hors ligne](docs/dictee-hors-ligne.md) · [Dictée mobile](docs/dictee-mobile.md)

## Atelier PDF

<img src="docs/captures/pdf-annoter.png" width="900" alt="Atelier PDF de Plume, annotations sur un document fictif">

| Tâche | Outils |
|---|---|
| Lire et modifier | Retouche visuelle du texte, ajout de texte, images, liens, formes, dessins, annotations, notes et tampons. |
| Organiser les pages | Déplacer, pivoter, insérer, dupliquer, supprimer, fusionner, diviser, extraire, recadrer, redimensionner. |
| Mettre en page | Numérotation, filigranes, arrière-plans, en-têtes, pieds de page, signets, livret. |
| Formulaires et signatures | Créer, remplir, importer, exporter et aplatir les champs ; signatures visuelles et par certificat PKCS#12. |
| Numérisation et OCR | Reconnaissance locale du texte FR/NL/EN/DE, sélection de pages, résolution, orientation et nettoyage des images. |
| Convertir et exporter | PDF vers document texte, images, texte ; images vers PDF, impression, comparaison et compression. |
| Protection et accessibilité | Masquage définitif, assainissement des données cachées, contrôle de structure qpdf (facultatif), précontrôle et correction du titre, de la langue et des descriptions des figures balisées. |

Les fenêtres OCR, compression, export d’images, images vers PDF et impression privilégient les paramètres essentiels, avec les **options avancées** repliées.

La retouche visuelle du texte ne constitue pas un effacement confidentiel : utilisez Masquer puis Assainir. Les signatures par certificat et les contrôles d’accessibilité sont détaillés dans le [guide PDF](docs/pdf-fidelite.md).

## Scanner un document

<img src="docs/captures/scanner-document.png" width="900" alt="Scanner de documents de Plume">

Photo au smartphone, webcam ou import d’images ; recadrage, redressement de perspective, rotation, luminosité, contraste, niveaux de gris ou noir et blanc ; organisation des pages, PDF A4 ou Lettre, OCR, partage et export.

[Guide du scanner](docs/scanner.md) · [Transfert local entre appareils](docs/transfert-local.md)

## Formats de documents

**Word** DOCX, DOCM, DOTX, DOTM, DOC · **OpenDocument** ODT, OTT, FODT · **PDF** · **RTF** · **HTML** · **Markdown** · **TXT** · **CSV** · anciens formats documentaires (OpenOffice 1.x, AbiWord, WordprocessingML 2003, EPUB, Write, WordPerfect, PalmDOC, HWP 5).

Ouverture, édition, conversion et export selon le format. La conservation des éléments OOXML, dont les macros sans exécution, est décrite dans la [matrice de compatibilité Word](docs/compatibilite-word.md).

## Choisir votre plateforme

| Plateforme | Formats de distribution |
|---|---|
| Navigateur / PWA | [Plume Online](https://asblpixels.github.io/Plume/) |
| Windows x64 | EXE |
| Linux x64 | DEB, RPM, AppImage, Flatpak, Snap, TAR.GZ |
| macOS Intel / Apple Silicon | DMG x64 / ARM64 |
| Android | APK |
| iPhone / iPad | Application Web installable, IPA (signature et provisionnement Apple) |

[**Toutes les publications et fichiers à télécharger**](https://github.com/asblPixels/Plume/releases) · Les fichiers proposés dépendent de la publication.

<!-- nouveautes:debut (généré par outils/readme.js à partir de la version de Plume) -->
## Version actuelle

**Plume 8.2.0** · [Téléchargements et publications](https://github.com/asblPixels/Plume/releases)
<!-- nouveautes:fin -->

## Aide et documentation

Dans Plume, ouvrez **Fichier → Découvrir Plume** ou utilisez la recherche « Que voulez-vous faire ? » (Alt+Q).

[Guide de la dictée](docs/dictee-hors-ligne.md) · [Guide du scanner](docs/scanner.md) · [Guide PDF](docs/pdf-fidelite.md) · [Assistance](https://github.com/asblPixels/Plume/issues) · [Licences et crédits](docs/licence-et-credits.md) · [Mentions légales](docs/mentions-legales.html)

## Pixel’s ASBL

Plume est un projet indépendant et libre sous [licence MIT](LICENSE). Les marques citées appartiennent à leurs titulaires.

Merci à **M. Stéphane Quain** pour sa contribution à la conception graphique, au code et aux outils PDF, ainsi qu’aux projets et auteurs libres : PDF.js, pdf-lib, fontkit, Tesseract, Vosk, JSZip, jsPDF, html2canvas, Electron, Capacitor, LibreOffice, qpdf, Lucide, Fontsource et tous les contributeurs. [Crédits et licences complets](docs/licence-et-credits.md).

**Pixel’s ASBL** · Rue Alfred Dendal 56, 7300 Boussu, Belgique · BCE 1013.334.947 · [info@asblpixels.be](mailto:info@asblpixels.be) · [asblpixels.be](https://asblpixels.be)
