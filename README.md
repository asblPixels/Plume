<div align="center">

<img src="icons/icon-512.png" width="96" alt="Logo Plume">

# Plume 8.2

### Rédigez. Organisez vos PDF. Gardez la maîtrise de vos documents.

Le traitement de texte et l’atelier PDF libres de **Pixel’s ASBL**.

[**Ouvrir Plume Online**](https://asblpixels.github.io/Plume/) · [**Télécharger pour Windows**](https://github.com/asblPixels/Plume/releases/latest) · [Aide et assistance](https://github.com/asblPixels/Plume/issues)

**Gratuit · Sans compte · Traitement local · Licence MIT**

<img src="docs/captures/plume-editeur.png" width="900" alt="Détail des commandes de mise en forme et du document dans Plume">

</div>

## Développement et assurance qualité

La version stable est indiquée dans les [publications officielles](https://github.com/asblPixels/Plume/releases/latest). Le chantier V8.2 est en qualification : fiabilité des sauvegardes, sécurité des échanges natifs et récupération des mises à jour. Les fonctions candidates ne sont pas annoncées comme disponibles dans la version stable.

[Notes de la V8.2](docs/notes-de-version/v8.2.0.md) · [Critères de qualification](docs/qualification-p0.md) · [Publication signée](docs/publication-signee.md)

## Un espace pour vos documents et vos PDF

Plume permet de rédiger un courrier, préparer un cours, reprendre un document Word, annoter un PDF, remplir un formulaire ou reconnaître le texte d’un document numérisé. Les polices scolaires et les outils de mise en page accompagnent aussi les usages pédagogiques.

**Les éditions prioritaires sont Plume Online et Windows x64.** Les autres systèmes suivent un cycle de mises à jour majeures mensuel. Les fichiers réellement disponibles figurent dans chaque publication.

## Commencer maintenant

| Votre besoin | Marche à suivre |
|---|---|
| Utiliser Plume immédiatement | [Ouvrez Plume Online](https://asblpixels.github.io/Plume/) dans votre navigateur. |
| Installer Plume sur Windows | Téléchargez l’installeur EXE depuis les [publications officielles](https://github.com/asblPixels/Plume/releases/latest). |
| Créer un document | À l’accueil, choisissez **Document vierge**, puis utilisez le ruban pour rédiger et mettre en page. |
| Modifier un document existant | Choisissez **Ouvrir un fichier**, sélectionnez votre document et enregistrez une copie après modification. |
| Numériser un document | Choisissez **Scanner un document** : photo au smartphone, webcam ou import, puis recadrage et création du PDF. |
| Travailler sur un PDF | Ouvrez le fichier, puis choisissez **Modifier le PDF**. Sélectionnez les outils d’annotation, de pages, de formulaires ou d’OCR. |
| Enregistrer votre travail | Utilisez **Ctrl + S** ou le menu Fichier. Choisissez le format de sortie, puis vérifiez le fichier exporté. |

Le **menu Aide** donne accès au guide intégré. Conservez votre original lors des conversions ou des modifications sensibles.

## Scanner un document avec votre téléphone ou votre PC

<img src="docs/captures/scanner-document.png" width="900" alt="Scanner Plume 5 : pages photographiées, aperçu, recadrage, rotations et création du PDF">

1. Depuis l’accueil, choisissez **Scanner un document**.
2. **Photo au smartphone** utilise l’appareil photo proposé par le système. Sur PC, utilisez **Activer la caméra / webcam**, ou **Importer des photos**.
3. Recadrez chaque page, tournez-la de **90° horaire ou antihoraire**, ajustez les niveaux de gris ou le noir et blanc, et organisez les pages. **Annuler / Rétablir** et **Photo originale** permettent de revenir sur les retouches.
4. Nommez le document et choisissez **Créer le PDF**.
5. Ouvrez-le pour le **modifier dans Plume**, lancer la **reconnaissance du texte**, le **télécharger** ou le **partager** avec les applications de votre appareil.

Le partage dépend du navigateur et du système. S’il n’est pas disponible, téléchargez le PDF et joignez-le à votre message. Pour un échange direct téléphone–PC, utilisez **Échanger entre deux appareils** sur le même réseau : double QR, confirmation sur les deux appareils et acceptation du fichier. Consultez le [guide du transfert local](docs/transfert-local.md). Les photos sont traitées localement ; aucun serveur Plume ne les reçoit.

[Guide du scanner et limites](docs/scanner.md)

### Nouveautés du scanner 5.5

<img src="docs/captures/scanner-perspective.png" width="900" alt="Redressement manuel de perspective : quatre coins numérotés sur une photo de démonstration">

- **Perspective** : placez les quatre coins sur le document, au toucher, à la souris ou avec les coordonnées en pourcentage, puis choisissez **Appliquer le redressement**.
- **Luminosité et contraste** : ajustez l’aperçu puis choisissez **Appliquer les réglages**. Les modifications restent annulables.
- **PDF A4 ou Lettre**, en mode équilibré ou compact. Le mode compact réduit les images à 1 600 pixels et peut diminuer les détails : contrôlez la lisibilité.
- **Annuler le traitement** interrompt les traitements longs en conservant les pages de travail ; aucun PDF partiel n’est proposé.

## Rédiger et mettre en page

| Domaine | Fonctions disponibles |
|---|---|
| Texte et présentation | Styles, polices, couleurs, listes, tableaux, images et formes. |
| Documents structurés | Sections, colonnes, en-têtes et pieds de page, table des matières et notes de bas de page. |
| Relecture | Commentaires, réponses, résolution et suivi des modifications dans le périmètre pris en charge. |
| Courriers personnalisés | Publipostage à partir de données CSV. |
| Objets de document | Prise en charge de graphiques, équations, champs et contrôles de formulaire ; fidélité variable selon la complexité. |
| Apprentissage et lecture | Polices scolaires et de lisibilité, notamment Marelle, Borel, Andika, OpenDyslexic et Lexend. |
| Confort d’utilisation | Mode sombre, interface adaptable, dictée selon les capacités et autorisations du navigateur. |

## Un atelier pour vos PDF

<img src="docs/captures/pdf-annoter.png" width="900" alt="Détail de l’onglet Annoter : commandes, surlignage et notes sur un document fictif">

| Tâche | Outils |
|---|---|
| Lire et annoter | Texte, surlignage, soulignement, dessin, formes, flèches, notes, images, tampons et liens. |
| Corriger le contenu | Retouche de texte dans les cas pris en charge. Voir les limites ci-dessous avant une modification sensible. |
| Organiser les pages | Déplacer, tourner, supprimer, dupliquer, insérer, fusionner, diviser, extraire, rogner et redimensionner. |
| Préparer la présentation | Numérotation, filigranes, arrière-plan, en-têtes, pieds de page, signets et livret. |
| Utiliser des formulaires | Remplir ou créer des champs, importer ou exporter leurs données, puis aplatir si nécessaire. |
| Ajouter une signature visuelle | Dessin, texte ou image de signature. Cette fonction ne signe pas avec un certificat numérique. |
| Signer par certificat | Copie PDF signée avec votre fichier PKCS#12 (.p12/.pfx), RSA/SHA-256 ; vérification d’intégrité, sans validation de confiance ni qualification. |
| Examiner l’accessibilité | Précontrôle du titre, de la langue, du balisage et des alternatives des figures ; vérification manuelle complémentaire. |
| Reconnaître un scan | OCR local français, anglais, néerlandais et allemand, choix des pages et de la résolution, détection des pages déjà textuelles. |
| Exporter et examiner | Export en images ou texte, conversion vers un document modifiable, compression, comparaison et propriétés. |
| Corriger les repères d’accessibilité | Titre, langue et descriptions des figures déjà balisées ; corrections annulables. Les PDF signés sont préservés et la conformité PDF/UA reste à vérifier. |
| Échanger un document | Connexion directe par deux QR sur le même réseau, consentement des deux appareils, un fichier jusqu’à 32 Mio et copie vérifiée par SHA-256. |
| Contrôler la structure | Composant **qpdf** facultatif dans l’installeur Windows. Nécessite le runtime Visual C++ 2015–2022 x64 ; détection avant utilisation. |

### Tourner et déplacer les pages — 4.0.2

Dans **Modifier le PDF → Pages**, utilisez **90° horaire ↻**, **90° antihoraire ↺** ou **Portrait ↔ Paysage**. Le menu d’orientation permet d’imposer le format vertical ou horizontal. Les commandes concernent la sélection ou, sans sélection, la page courante.

Pour réordonner le PDF, glissez ses miniatures. Sur écran tactile, déplacez la poignée **⠿** ; au clavier, placez le focus sur une miniature et utilisez **Alt + flèche**. Les changements sont annulables avec **Annuler / Rétablir**. Enregistrez ensuite le PDF pour conserver le nouvel ordre et les rotations.

### Bien utiliser l’OCR

1. Ouvrez votre PDF et entrez dans **Modifier le PDF**.
2. Dans **Outils → OCR**, choisissez la langue et les pages à traiter.
3. Choisissez la résolution : une valeur plus élevée augmente le temps de calcul et la mémoire nécessaires.
4. Lancez la reconnaissance, contrôlez le texte obtenu et exportez une copie.

La qualité dépend de la netteté, de l’orientation, de la langue et de la mise en page du scan. Relisez les noms, montants et références avant utilisation.

### Limites à connaître

- « Modifier le texte » est une retouche visuelle : l’ancien texte reste dans le fichier, sous le nouveau. Ce n’est pas un effacement confidentiel.
- Pour retirer une information, utilisez « Masquer » (masquage définitif) puis « Assainir », et contrôlez le fichier exporté, y compris par recherche et copie de texte, avant diffusion.
- La signature **visuelle** et la signature **par certificat** sont deux actions distinctes. La seconde contrôle l’intégrité cryptographique ; Plume ne vérifie pas la confiance, la révocation ou la qualification eIDAS. Les PDF déjà signés ne sont pas resignés.
- Les PDF protégés et les documents complexes peuvent limiter l’édition. La conversion PDF vers un document modifiable ne garantit pas la conservation de la mise en page.
- La conformité complète **PDF/A** ou **PDF/UA** n’est pas garantie. Les intégrations envisagées ne sont pas des fonctions livrées.

Consultez le [fonctionnement et les limites PDF](docs/pdf-fidelite.md).

## Compatibilité des fichiers

| Format | Ouverture | Enregistrement ou export | Points d’attention |
|---|---|---|---|
| DOCX | Oui | Oui | Vérifier les documents complexes et les objets non pris en charge. |
| DOCM, DOTX, DOTM | Prise en charge | Prise en charge | Les macros ne sont jamais exécutées. Voir le périmètre de conservation OOXML. |
| DOC (Word 97-2003) | Texte et mise en forme de base | Oui, au format texte enrichi compatible Word 97-2003 | Word ouvre le fichier normalement ; privilégier DOCX pour poursuivre le travail. |
| ODT, OTT, FODT | Oui | ODT | Des écarts peuvent apparaître lors des conversions. |
| RTF | Oui | Oui | Contrôler les mises en page complexes. |
| PDF | Lecture et outils d’édition dédiés | Oui | L’édition d’un PDF diffère de celle d’un document texte. |
| HTML, Markdown, TXT, CSV | Oui | Oui | Les capacités de mise en forme dépendent du format. |

La compatibilité avec Microsoft Word ne signifie pas une fidélité parfaite dans tous les cas. La conservation des données et les écarts de rendu doivent être évalués séparément. Consultez la [matrice et le protocole de compatibilité Word](docs/compatibilite-word.md).

## Installer et mettre à jour

### Plume Online — accès immédiat

1. Ouvrez **[asblpixels.github.io/Plume](https://asblpixels.github.io/Plume/)**.
2. Si votre navigateur le propose, choisissez **Installer l’application** pour ajouter un accès indépendant.
3. Pour travailler hors ligne, effectuez une première ouverture connectée et laissez charger les ressources. La disponibilité dépend du cache et du stockage du navigateur.

Online reçoit les corrections prioritaires. Si une ancienne interface reste affichée, fermez puis rouvrez l’application avec une connexion disponible et consultez sa version dans **À propos**.

### Windows x64 — installeur EXE

1. Ouvrez la [page des téléchargements](https://github.com/asblPixels/Plume/releases/latest).
2. Dans **Assets**, téléchargez **`Plume-Setup-<version>-x64.exe`**.
3. Vérifiez la provenance du fichier et sa signature lorsqu’elle est présente, puis lancez l’assistant d’installation.
4. Ouvrez **Plume** depuis le menu Démarrer.

L’installeur propose le composant facultatif « Vérification approfondie des PDF ». Il nécessite le [runtime Microsoft Visual C++ 2015–2022 x64](https://aka.ms/vs/17/release/vc_redist.x64.exe). Ce composant natif nécessite le nouvel installeur, au-delà de la mise à jour des fichiers Online.

La distribution Windows utilise désormais **uniquement l’installeur**. Aucune nouvelle édition portable n’est prévue. Si Windows affiche un avertissement, vérifiez le fichier avant de poursuivre ; la présence d’une signature dépend de la configuration de publication.

Pour mettre à jour, consultez la notification de l’application ou téléchargez le nouvel installeur officiel. Pour désinstaller : **Paramètres → Applications → Applications installées → Plume → Désinstaller**.

### Autres systèmes — publications majeures mensuelles

Les paquets dépendent de la publication : consultez les fichiers joints avant de télécharger. Une version native peut être moins récente que l’édition Online.

| Système | Télécharger et installer |
|---|---|
| macOS | Choisissez le DMG **Apple Silicon** ou **Intel** correspondant à votre Mac. Ouvrez-le, glissez Plume dans **Applications**, puis lancez l’application. Les restrictions de signature ou de notarisation éventuelles sont à vérifier dans la publication. |
| Debian / Ubuntu | Téléchargez le DEB, puis ouvrez-le avec le gestionnaire de logiciels ou utilisez `sudo apt install ./nom-du-paquet.deb`. |
| Fedora / RPM | Téléchargez le RPM, puis utilisez le gestionnaire de logiciels ou `sudo dnf install ./nom-du-paquet.rpm`. |
| Linux AppImage | Autorisez l’exécution dans les propriétés du fichier, puis lancez-le. Des bibliothèques FUSE peuvent être nécessaires. |
| Flatpak / Snap | Suivez les instructions du paquet effectivement publié. La disponibilité dans un magasin n’est pas présumée. |
| Android | Téléchargez l’APK officiel, autorisez l’installation pour cette source si nécessaire, puis installez-le. Désactivez ensuite cette autorisation si vous n’en avez plus besoin. Vérifiez les informations de signature de la publication. |
| iPhone / iPad | Ouvrez Online dans Safari, puis **Partager → Sur l’écran d’accueil → Ajouter**. Une IPA non signée nécessite une signature et un provisionnement Apple adaptés. |

### Composants externes

L’OCR et les langues fournies sont embarqués. **qpdf reste un composant externe facultatif** pour le contrôle de structure sur bureau. L’installation automatique avec sélection des composants n’est pas encore livrée. LibreOffice, Poppler, veraPDF et Ghostscript ne doivent pas être considérés comme intégrés sans confirmation dans les notes de version.

## Confidentialité et fonctionnement local

- L’édition et l’OCR embarqué traitent les documents sur votre appareil.
- Les téléchargements, les vérifications de mises à jour et certaines fonctions vocales peuvent utiliser Internet ou des services externes.
- Les préférences et éventuelles copies de secours sont conservées localement selon vos réglages. Contrôlez-les sur un appareil partagé.
- L’utilisation ne nécessite pas de compte Plume.
- Conservez une copie indépendante de vos documents importants : un cache navigateur ou une sauvegarde locale ne remplace pas une sauvegarde durable.

Consultez les [mentions légales et informations de confidentialité](docs/mentions-legales.html).

<!-- nouveautes:debut (généré par outils/readme.js à partir de docs/notes-de-version) -->
## Nouveautés de Plume 8.2

### Échanger un document entre deux appareils

- **Transfert direct sur le même réseau**, accessible depuis l’accueil, la recherche d’actions et l’atelier PDF : QR de connexion et de réponse, comparaison de six chiffres, choix du fichier dans l’explorateur et acceptation par le destinataire.
- **Copie vérifiée avant téléchargement** par SHA-256, sans ouverture automatique. Un fichier par connexion, 32 Mio maximum ; expiration et annulation ferment le canal et arrêtent la caméra.
- Lecteur et générateur QR embarqués, utilisables sans BarcodeDetector. Import d’image borné avant décodage ; repli vers le partage habituel en cas de réseau incompatible.
- Voir le [guide du transfert local](../transfert-local.md) pour les prérequis, les deux QR et les limites matérielles.

### Corriger l’accessibilité d’un PDF

- Le précontrôle propose maintenant de **corriger le titre et la langue**, puis les descriptions des figures déjà balisées.
- Les descriptions sont présentées par groupes de dix. Les données existantes, formulaires, pièces jointes et textes de remplacement sont conservés.
- Les corrections sont **annulables**. Un PDF signé reste protégé contre ces modifications ; une structure partielle empêche la modification des descriptions.
- Ces corrections ne créent pas un balisage complet et ne certifient pas la conformité PDF/UA ou PDF/A. L’ordre de lecture, les images non balisées et la pertinence des descriptions restent à contrôler.

### Nettoyage du dépôt

- Retrait des anciens appels à la visionneuse PDF remplacée, du mode Windows portable abandonné et des instructions de recette devenues obsolètes.
- Consolidation des notes de développement dans ce document ; suppression de l’ancien état de travail interne.
- L’icône PNG de compilation est régénérée depuis sa source au lieu de conserver un doublon dans Git.
- Les cinq anciens visuels mobiles sont retirés : les prochains paquets Android/iOS génèrent icônes et écrans de démarrage depuis le logo SVG courant. Le générateur est épinglé à la version vérifiée.

### Corrections natives intégrées

- Reprise des sauvegardes atomiques, de la préparation et récupération des mises à jour, des téléchargements bornés et des contrôles IPC déjà fusionnés.
- Dictée Windows native et Vosk local intégrés. Les CI de la PR 116 ont qualifié le paquet vocal Windows x64 dans Plume empaqueté et les runtimes Linux x64, macOS Intel et Apple Silicon avec les quatre modèles FR/NL/EN/DE. Inclusion dans les DEB/RPM et DMG natifs ajoutée ; qualification des distributions en attente. Le verrou npm du bureau a été corrigé sans changer l’archive sax épinglée.
- Préparation séparée des mises à jour et activation au démarrage, avec version de secours et récupération après échec.
- Historique local des versions authentifiées conditionné à la future clé publique, téléchargements bornés et contrôle SHA-256 en flux.
- Profils temporaires et limites des conversions LibreOffice.
- Tests unitaires Windows/Linux et critères de [qualification](../qualification-p0.md) ; [procédure de publication signée](../publication-signee.md) conservée pour l’activation future.
- Les signatures Ed25519 des mises à jour restent une préparation à activer avec une véritable clé publique ; aucune clé de production n’est inventée ni embarquée par cette version.

### Vérification

Tests générés de préservation des PDF et de leurs objets, export relu par pypdf, annulation dans l’éditeur, aller-retour du QR par deux bibliothèques indépendantes, consentement et transfert WebRTC entre deux navigateurs. La qualification des appareils physiques, la confiance des certificats et l’édition structurelle complète des PDF restent ouvertes.

### Dictée mobile (en préparation)

- Ponts natifs Android et iOS avec reconnaissance locale uniquement, pour FR/NL/EN/DE lorsque le système fournit la langue. Pas de repli réseau. Compilation CI et recette sur appareils encore à qualifier. [Guide de recette mobile](../dictee-mobile.md).

### Périmètre de validation V8

- Décision du 17 décembre 2026 : retrait des exigences V8-03, V8-04, V8-11, V8-18, V8-23. Les fonctions déjà présentes, le code et les tests restent inchangés.
- V8-15 (scanners matériels Windows) reporté ; V8-24 (recette physique) confié à Pixels, hors calcul jusqu’à son retour. Signature EXE Windows facultative pour la V8 ; empreintes SHA-256 conservées.
- Bilan du périmètre actif : 19 exigences validées sur 25 (76 %), 6 restantes ; aucune nouvelle exigence déclarée validée par ce changement de périmètre.
- Priorité immédiate : V8-22. Les options avancées de cinq fenêtres PDF sont repliées par défaut (OCR, compression, export d’images, images vers PDF, impression). Les réglages initiaux sont conservés ; Entrée déplie le panneau sans lancer l’action principale.
- Les versions antérieures à la V7 restent des archives ; la V9 et la V10 ne sont pas incluses dans ce calcul.

[Notes de Plume 8.2.0](docs/notes-de-version/v8.2.0.md) · [Historique des versions](docs/notes-de-version)
<!-- nouveautes:fin -->

## Historique et prochaines évolutions

- [Feuille de route V8 → V10 : tout ce qui reste à faire, puis la suite](docs/feuille-de-route-v8-v10.md)
- [Cahier des charges V8 → V10 : exigences et critères d’acceptation](docs/cahier-des-charges-v8-v10.md)

La feuille de route décrit des travaux proposés ; elle ne signifie pas que les versions suivantes sont déjà développées. La version publiée reste la 8.2.0.

## Aide, documentation et qualité

| Sujet | Ressource |
|---|---|
| Signaler un problème | [Ouvrir un ticket](https://github.com/asblPixels/Plume/issues) avec version, système, étapes et résultat attendu. Évitez les documents confidentiels. |
| Compatibilité Word | [Périmètre et protocole](docs/compatibilite-word.md) |
| PDF | [Fonctionnement et limites](docs/pdf-fidelite.md) · [API d’extension](docs/pdf-api.md) |
| Développement et tests | [Architecture, lancement et vérifications](docs/developpement.md) |
| Versions | [Notes de version](docs/notes-de-version) |
| Licences | [Licence et crédits des composants](docs/licence-et-credits.md) |
| Publication Windows | [Configuration de signature](docs/signature-windows.md) |

Les tests automatisés couvrent différents scénarios d’édition et de conversion. Leur présence ne signifie pas que chaque configuration, chaque document et chaque plateforme ont été validés. Les résultats d’une publication doivent être lus avec les limites indiquées dans ses notes.

## 🙏 Remerciements

> **Note de conception et remerciements** : les travaux d'amélioration graphique, de code et d'outils PDF de Plume n'auraient pas vu le jour sans la participation de **M. Stéphane Quain**. Nous le remercions chaleureusement.

Plume repose aussi sur le travail remarquable de projets libres :

- **[PDF.js](https://mozilla.github.io/pdf.js/)** (Mozilla) — affichage et lecture des PDF.
- **[pdf-lib](https://pdf-lib.js.org/)** (Andrew Dillon) et **[fontkit](https://github.com/foliojs/fontkit)** — création et modification des fichiers PDF, polices.
- **[Tesseract OCR](https://github.com/tesseract-ocr/tesseract)** et **[tesseract.js](https://github.com/naptha/tesseract.js)** — reconnaissance de texte hors ligne.
- **[JSZip](https://stuk.github.io/jszip/)** — lecture et écriture des archives DOCX, ODT, ZIP.
- **[jsPDF](https://github.com/parallax/jsPDF)** et **[html2canvas](https://html2canvas.hertzen.com)** — export PDF direct sur navigateur et mobile.
- **[Electron](https://www.electronjs.org/)** et **[electron-builder](https://www.electron.build/)** — applications de bureau.
- **[Capacitor](https://capacitorjs.com/)** (Ionic) — applications Android et iOS.
- **[Flatpak](https://flatpak.org/)**, **[Snapcraft](https://snapcraft.io/)**, **[NSIS](https://nsis.sourceforge.io/)** — paquets d'installation.
- **[LibreOffice](https://www.libreoffice.org/)** — conversion de formats et validation dans l'application de bureau et les tests.
- **[Lucide](https://lucide.dev)** — icônes.
- **[Fontsource](https://fontsource.org)** et les auteurs des polices : **Marelle**, **Borel**, **Playwrite FR** (TypeTogether), **Andika** (SIL), **OpenDyslexic**, **Comic Neue**, **Atkinson Hyperlegible** (Braille Institute), **Lexend**, **Outfit**.
- **[Playwright](https://playwright.dev/)** — tests automatisés.
- **[GitHub](https://github.com/)** (Pages, Actions) — hébergement et compilation des paquets.
- Tous les contributeurs open source et la communauté.

## 📚 Sources et références

**Formats et normes**
- Office Open XML (DOCX) : ECMA-376 / ISO/IEC 29500 —
https://ecma-international.org/publications-and-standards/standards/ecma-376/
- OpenDocument (ODT) : OASIS ODF 1.3 / ISO/IEC 26300 —
https://docs.oasis-open.org/office/OpenDocument/v1.3/
- PDF : ISO 32000-1 / 32000-2 —
https://www.iso.org/standard/75839.html
- Rich Text Format : spécification Microsoft RTF 1.9.1 —
https://learn.microsoft.com/fr-fr/openspecs/
- Formats binaires Word 97-2003 (MS-DOC) :
https://learn.microsoft.com/fr-fr/openspecs/office_file_formats/ms-doc/
- Polices incorporées Word (obfuscation `.odttf`) :
ECMA-376, partie 2 (Open Packaging Conventions)

**Documentation des bibliothèques**
- PDF.js : https://mozilla.github.io/pdf.js/
- pdf-lib : https://pdf-lib.js.org/
- Tesseract : https://tesseract-ocr.github.io/ —
données de langue `tessdata_fast` :
https://github.com/tesseract-ocr/tessdata_fast
- JSZip : https://stuk.github.io/jszip/
- Electron : https://www.electronjs.org/docs/latest/ —
Capacitor : https://capacitorjs.com/docs
- Fontsource : https://fontsource.org

**Licences complètes des composants** : [docs/licence-et-credits.md](docs/licence-et-credits.md) et dossiers `vendor/`.

## Éditeur, licence et informations légales

**Pixel’s ASBL** — Rue Alfred Dendal 56, 7300 Boussu, Belgique.
**BCE : 1013.334.947 · TVA : BE1013334947**
Contact du projet : [info@asblpixels.be](mailto:info@asblpixels.be) · [Dépôt officiel](https://github.com/asblPixels/Plume)

Plume est distribué sous [licence MIT](LICENSE). Les composants tiers conservent leurs licences propres, détaillées dans les [crédits](docs/licence-et-credits.md). Le logiciel est fourni selon les conditions de sa licence ; conservez vos originaux et vérifiez les exports avant diffusion.

Plume est un projet indépendant. Microsoft, Word et Office sont des marques de Microsoft Corporation. Leur mention décrit l’interopérabilité et n’implique aucune affiliation ou approbation. Les marques et ressources des autres éditeurs restent soumises à leurs droits respectifs.

Les informations complètes de l’éditeur, les conditions d’utilisation et les limites des fonctions sensibles figurent dans les [mentions légales](docs/mentions-legales.html).

### Dictée locale hors ligne

Le moteur Vosk facultatif utilise les modèles installés localement en français, néerlandais, anglais et allemand dans Plume bureau (Windows, Linux et macOS). Sous Windows, System.Speech reste le moteur local de secours. Aucun téléchargement de modèle ni envoi de son à un serveur pendant la dictée. La préparation des quatre modèles dispose d'un outil de téléchargement ou d'import hors réseau avec contrôle SHA-256. Les quatre runtimes autonomes Windows x64, Linux x64, macOS Intel et Apple Silicon ont été qualifiés en CI. Le build Linux et macOS prépare leur inclusion dans les paquets DEB/RPM et DMG et vérifie les ressources distribuées ; qualification de ces paquets en attente. Sur Android et iOS, les ponts natifs utilisent uniquement les moteurs locaux du système ; la compilation et les essais physiques restent à qualifier. [Voir le guide de dictée hors ligne](docs/dictee-hors-ligne.md). En cas d’interruption du moteur, la session est libérée pour permettre une nouvelle tentative. La disponibilité du modèle vocal et du microphone reste nécessaire. Les commandes vocales isolées (« point », « virgule », « deux points », « point-virgule », « points de suspension », « point d'exclamation », « nouvelle ligne ») insèrent la ponctuation ou un nouveau paragraphe. Elles suivent la langue du modèle vocal réellement utilisé : français, néerlandais (« punt », « komma », « nieuwe regel »), anglais (« full stop », « comma », « new line ») et allemand (« Punkt », « Komma », « neue Zeile »). Dans les autres langues, le texte reconnu est inséré sans interprétation de ces commandes.
