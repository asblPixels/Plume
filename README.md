# Plume

Plume est le traitement de texte de **Pixel’s ASBL**, avec un **éditeur PDF complet** comme outil phare. Il permet de rédiger, modifier et partager des documents Word, OpenDocument et PDF. Il fonctionne sans compte ni abonnement. L’application de bureau fonctionne hors ligne.

[Ouvrir Plume en ligne](https://asblpixels.github.io/Plume/) · [Télécharger Plume 1.5.1](https://github.com/asblPixels/Plume/releases/tag/v1.5.1)

## Choisir son édition

| Appareil | Édition |
| --- | --- |
| Navigateur | [Ouvrir Plume en ligne](https://asblpixels.github.io/Plume/) |
| Windows x64 | [Installateur EXE](https://github.com/asblPixels/Plume/releases/download/v1.5.1/Plume-Setup-1.5.1-x64.exe) · [Version portable ZIP](https://github.com/asblPixels/Plume/releases/download/v1.5.1/Plume-Portable-1.5.1-x64.zip) |
| macOS | [Apple Silicon](https://github.com/asblPixels/Plume/releases/download/v1.5.1/Plume-1.5.1-mac-arm64.dmg) · [Intel](https://github.com/asblPixels/Plume/releases/download/v1.5.1/Plume-1.5.1-mac-x64.dmg) |
| Linux x64 | [AppImage, DEB, RPM, Snap et Flatpak](https://github.com/asblPixels/Plume/releases/tag/v1.5.1) |
| Android | [APK à installer directement](https://github.com/asblPixels/Plume/releases/download/v1.5.1/Plume-1.5.1-android-debug.apk) |
| iPhone et iPad | [Ouvrir dans Safari](https://asblpixels.github.io/Plume/) · [IPA non signée](https://github.com/asblPixels/Plume/releases/download/v1.5.1/Plume-1.5.1-ios-non-signee.ipa) |

Les paquets Windows et macOS sont distribués sans signature de l’éditeur. L’APK porte une signature de débogage. La [page de version](https://github.com/asblPixels/Plume/releases/tag/v1.5.1) fournit les sommes SHA‑256.

## L'éditeur PDF, l'outil phare de Plume

Ouvrez n'importe quel PDF, choisissez **« Modifier le PDF »** : tout se fait dans un seul espace, en français, avec annuler/rétablir partout. Le fichier reste sur votre appareil.

| Onglet | Ce que vous pouvez faire |
| --- | --- |
| **Annoter** | Texte libre, surligneur, souligné, barré, dessin à main levée, formes et flèches, images, notes, tampons, liens, cases à cocher, signature (dessinée, tapée ou image). |
| **Modifier le texte** | Double-clic sur un texte du PDF pour le corriger en place. L'ancien texte est recouvert ; « Masquer » le supprime vraiment. |
| **Caviarder** | Masquage définitif : le texte sous la zone disparaît du fichier. |
| **Pages** | Réordonner par glisser-déposer, tourner, supprimer, dupliquer, insérer des pages blanches ou d'un autre PDF, fusionner, diviser, extraire, rogner, redimensionner, numéroter, en-têtes et pieds de page, filigrane, arrière-plan, signets, livret. |
| **Formulaires** | Remplir les formulaires existants, créer des champs (texte, cases, boutons radio, listes, signature…), détecter automatiquement les champs d'un PDF ordinaire, importer/exporter les données (JSON, CSV, FDF, XFDF), aplatir. |
| **Outils** | OCR hors ligne (français et anglais) pour rendre un scan recherchable, mot de passe, compression, export en images, texte ou Word, comparaison de deux PDF, propriétés. |

À savoir : les PDF protégés par mot de passe ne sont pas modifiables, et la signature est visuelle (pas de certificat numérique).

## Ce que Plume permet de faire

- **Rédiger et mettre en page** des lettres, rapports et formulaires avec styles, tableaux, images, sections et table des matières.
- **Relire et réviser** avec les commentaires, les réponses et le suivi des modifications.
- **Personnaliser des courriers** avec le publipostage à partir d’une liste CSV.
- **Créer, modifier et éditer des PDF** (annoter, corriger le texte, caviarder, signer, gérer les pages, remplir ou créer des formulaires, OCR) : voir l'éditeur PDF ci-dessus.

## Compatibilité et fichiers

Plume lit et enregistre les DOCX. Les champs texte, cases à cocher et listes déroulantes pris en charge sont conservés à l’export. Les documents complexes peuvent présenter des écarts de rendu. Pour les DOCM et DOTM, Plume conserve le projet VBA et affiche le code détecté. L’exécution manuelle se fait dans Microsoft Word.

Les fichiers sont traités sur l’appareil. La copie de secours locale est facultative.

## Évolutions majeures

| Version | Apport principal |
| --- | --- |
| 1.0 | Édition DOCX, mise en page, modèles et fonctionnement hors ligne. |
| 1.1 | Installateur Windows, commentaires et suivi des modifications, meilleure conservation des objets Word. |
| 1.2 | Ouverture et export dans davantage de formats, dont ODT et PDF. Publipostage CSV, dictée et outils de révision. |
| 1.3 | Éditions mobiles et nouveaux paquets Linux, polices scolaires et export PDF sur mobile. |
| 1.4.0 | Pagination à la ligne, sections et colonnes, édition de graphiques et d’équations, mises à jour intégrées. |
| 1.4.1 | Contrôles de formulaire Word, consultation du code VBA, retouche PDF avec une couche texte reconstruite et téléchargements macOS et Android. |
| 1.5.0 | Éditeur PDF complet : annotations, modification du texte, caviardage, signature, pages (fusion, division, rotation, numéros, filigrane), formulaires, OCR hors ligne et outils. |
| 1.5.1 | Nouveau design inspiré d'Office : interface bleue claire, accueil mettant en avant l'éditeur PDF, mode sombre soigné. |

## Documentation

| Sujet | Ressource |
| --- | --- |
| Compatibilité Word | [Périmètre et protocole de test](docs/compatibilite-word.md) |
| Retouches PDF | [Fonctionnement et limites](docs/pdf-fidelite.md) |
| Développement | [Architecture, lancement et tests](docs/developpement.md) |
| Versions | [Notes de version](docs/notes-de-version) |
| Licence et composants | [Licence et crédits](docs/licence-et-credits.md) |

## Remerciements

**Note de conception et remerciements** : les travaux d'amélioration graphique, de code et d'outils PDF de Plume n'auraient pas vu le jour sans la participation de **M. Stéphane Quain**, Administrateur Délégué de Pixel's ASBL. Nous le remercions chaleureusement.

## Contact

**Pixel’s ASBL**, Rue Alfred Dendal 56, 7300 Boussu, Belgique
[info@asblpixels.be](mailto:info@asblpixels.be) · +32 456 96 03 28 · BCE BE 1013.334.947
