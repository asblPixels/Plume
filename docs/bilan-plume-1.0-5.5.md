# Plume : bilan de l’historique disponible à la 5.5.0

État vérifié le 11 décembre 2026 à partir des commits, tags, publications, notes de version et modules du dépôt asblPixels/Plume. Ce document décrit les évolutions introduites ; il ne certifie pas la fidélité universelle de chaque fonction.

## Périmètre et numérotation

Aucune version 0.1 ou série 0.x n’a été retrouvée dans l’historique accessible. Le premier commit date du 16 novembre 2026 ; la première version nommée est la 1.0. Il n’existe pas de publication 3.x dans les tags examinés. Les correctifs préparés sous 4.0.1 ont été repris dans la publication 4.0.2 ; la 4.0.1 n’apparaît pas comme release distincte. La dernière publication vérifiée est la 5.5.0.

## Historique fonctionnel

### 1.0 — socle bureautique, navigateur et hors ligne

- Application web installable en PWA, fonctionnement hors ligne après chargement des ressources, identité Plume et interface à ruban.
- Documents vierges et modèles : lettre, CV, rapport et compte rendu.
- Ouverture DOCX, HTML, texte et Markdown ; enregistrement DOCX, export HTML/texte, PDF par impression et impression.
- Presse-papiers, reproduction de mise en forme, polices, tailles, casse, gras/italique/souligné/barré, indices/exposants, couleurs, surlignage et nettoyage du formatage.
- Puces et numérotations, niveaux de listes, alignements, retraits, interlignes, espacements, marques de paragraphe et styles de titres.
- Recherche/remplacement, recherche de commandes Alt+Q et raccourcis.
- Images importées/collées/glissées, redimensionnement, tableaux, lignes/colonnes, fusion/fractionnement de cellules, bordures et trames.
- Liens, signets, sauts de page, zones de texte, date/heure, symboles, en-têtes/pieds et numéros de page.
- Marges, orientation, formats de papier, règle, table des matières et notes de bas de page.
- Orthographe fournie par le navigateur/système, langue, statistiques et lecture vocale.
- Navigation par titres, zoom, mode lecture, plein écran et thèmes clair/sombre.
- Stockage local et réouverture automatique dans les premières versions ; ce comportement a ensuite été remplacé par le mode confidentiel par défaut.

### 1.1 — conservation des documents Word et édition de bureau

- Introduction des « îlots » pour préserver les objets OOXML difficiles à éditer : graphiques, SmartArt, formes, zones de texte, images flottantes, objets OLE, EMF/WMF et équations, avec leurs parties liées.
- Conservation recherchée des styles, numérotations, thèmes, polices et réglages d’origine.
- En-têtes de première page/pages paires et références de sections.
- Import/export et gestion des commentaires et révisions.
- Premiers tests d’aller-retour.
- Arrivée du conteneur Electron et des configurations de construction Windows dans ce cycle de développement.

Le libellé historique « conservation intégrale » exprime un objectif du commit, pas une preuve de compatibilité complète avec tous les documents Word.

### 1.2 — davantage de formats et outils de rédaction

- Lecture ODT/OTT/FODT, RTF, PDF via PDF.js, anciens DOC, Markdown et CSV ; détection par le contenu.
- Exports ODT, RTF, Markdown et PDF ; export ancien DOC dépendant de l’application de bureau et de LibreOffice.
- Conversion de formats supplémentaires par LibreOffice installé : WordPerfect, Works, Pages, OpenOffice, AbiWord, Lotus et autres formats déclarés dans le registre. La présence d’une extension ne garantit pas la conversion de tous ses documents.
- Associations de fichiers élargies.
- Publipostage CSV, suivi des modifications pendant l’édition, correction automatique française, dictée, légendes, filigranes et options de protection.
- Correction de numérotation des listes DOCX.
- Installateur NSIS natif et corrections du module de conversion de bureau.

### 1.3 — usages scolaires et extension des distributions

- Polices Playwrite, Andika, OpenDyslexic, Comic Neue, Atkinson Hyperlegible et Lexend ; ajout de polices personnelles.
- Guide de démarrage intégré.
- Export PDF direct dans le navigateur et sur mobile.
- Développement des paquets Android/iOS, Flatpak et Snap, en complément des éditions de bureau.
- Enregistrement et partage mobile, ouverture depuis d’autres applications.

### 1.4.0 — mise en page et compatibilité renforcées

- Marelle et Borel ; incorporation de polices scolaires dans les documents pris en charge.
- Pagination à la ligne, sections portrait/paysage et colonnes.
- Édition de certains graphiques, SmartArt, formes, zones de texte et équations.
- Commentaires en fils, réponses, résolution et révisions renforcées.
- Styles de tableau conditionnels, amélioration des anciens DOC, conservation des projets VBA DOCM/DOTM.
- Corrections des tableaux trop larges, doublons de zones de texte et de certaines listes ODT.
- Accueil au démarrage, absence de réouverture du dernier document et confidentialité par défaut ; sauvegardes locales facultatives.
- Mises à jour de l’application web et des applications de bureau, notifications sur mobile.

### 1.4.1 — contrôles Word, VBA et PDF

- Prise en charge de contrôles Word, avec conservation des éléments compatibles.
- Consultation du code et des procédures VBA détectés ; les macros ne sont pas exécutées par Plume.
- Retouche PDF et maintien d’une couche de texte extractible pour les fragments pris en charge dans l’ancien parcours.
- Documentation des paquets macOS, Windows, Linux, Android et iOS, avec leurs limites de signature/provisionnement.

### 1.5.0 — nouvel atelier PDF

- Annotations : texte, surlignage, soulignement, barré, dessins, formes, flèches, images, notes, tampons, liens et signatures visuelles.
- Retouche de texte existant, avec limites de superposition et de fidélité ; absence de remise en page automatique équivalente à un traitement de texte.
- Fonction dédiée de masquage, appliquée par reconstruction des pages concernées ; contrôle indépendant nécessaire avant diffusion sensible.
- Pages : réordonner, tourner, supprimer, dupliquer, insérer, fusionner, diviser, extraire, rogner et redimensionner.
- Numérotation, en-têtes/pieds, filigranes, arrière-plans, signets, livret et mise en pages multiples.
- Formulaires : remplir/créer des champs, détection de champs, import/export de données et aplatissement.
- OCR local français/anglais, compression, export images/texte/document, comparaison et propriétés.
- Outils de protection, pièces jointes, métadonnées et préparation PDF/A basique présents dans le moteur ; ces fonctions ne constituent pas une certification de sécurité ou de conformité.
- Historique annuler/rétablir et séparation de l’ancien parcours PDF et du nouvel éditeur.

### 1.5.1 — présentation et lisibilité

- Refonte du ruban, des groupes, des cartes d’accueil, du mode sombre et des dialogues PDF.
- Adaptation tablette/téléphone et accueil mettant en avant le PDF.
- Crédits, remerciements et documentation enrichis ; infrastructure de signature SignPath préparée. Configuration possible ne signifie pas que chaque binaire est signé.

### 1.5.2 — premières corrections d’utilisation

- Ouverture directe, commandes de fermeture adaptées au système, info-bulles et corrections de sélection, collage, historique et ruban.
- Correction de l’avertissement de fermeture d’un PDF modifié.

### 1.6.0 — ouverture, fermeture et édition fiabilisées

- Double-clic, « Ouvrir avec », glisser-déposer et fichiers reçus sur mobile ouverts directement.
- Correction des ouvertures doubles Android et reconnaissance des fichiers sans nom.
- Demande d’enregistrement avant remplacement d’un document ou fermeture.
- Bouton Retour Android et masquage des commandes Quitter non utilisables sur certains supports.
- Info-bulles souris/clavier/appui long.
- Raccourcis corrigés, collage Word/Google Docs amélioré, restauration des listes et du texte mis en forme.
- Corrections d’alignement, style Normal, taille de police, curseur dans les tableaux et recherche de commandes à menu.
- Renommage correctement marqué comme modification.

### 1.6.1 — mise à jour Android

- Téléchargement direct depuis le bouton de mise à jour, proposé seulement lorsqu’une version est publiée.

### 1.6.2 et 2.0 — cycle graphique saisonnier

- Splash animé, neige/confettis, bonnet, ruban de version, bannière et visuels d’installation de fêtes.
- Versions des applications de bureau et mobile harmonisées en 2.0.
- Captures avec données fictives et prise en charge du tag v2.0 dans la publication.
- Cycle principalement visuel ; plusieurs de ces décorations ont ensuite été retirées.

### 4.0.0 — fiabilisation PDF/OCR et recentrage

- Sérialisation des appels OCR, nettoyage des workers et validation des paramètres.
- Résolution OCR réglable, pages déjà textuelles ignorables, libération des canvases et vérification du document actif.
- Contrôles de dimensions/pixels pour les grandes pages.
- Vérification qpdf dans l’édition de bureau lorsqu’il est installé ; paramètres natifs limités, fichiers temporaires et délais bornés.
- Export depuis le mode sombre corrigé ; bande multicolore retirée.
- README réécrit, installation expliquée par système, mentions de l’ASBL, licences/crédits et confidentialité développés.
- Priorité Online et Windows ; autres plateformes sur un rythme mensuel.
- Actions GitHub migrées vers des versions compatibles Node.js 24 et ajustement des runners Apple.
- Abandon des futures éditions Windows portables.
- Remplacement de l’icône P par une plume vectorielle, déclinaisons web/Windows et captures recadrées.

### Correctifs 4.0.1 repris dans 4.0.2

- Images NSIS permanentes sans bonnet, ancien P ou numéro V2 incrusté.
- Lecture explicite UTF-8 du script d’installation pour les accents français.
- Numéro de version visible sur l’accueil et splash épuré.
- Publication EXE et empreinte SHA-256, reprise des brouillons et des erreurs transitoires GitHub.

### 4.0.2 — rotations et réorganisation PDF

- Commandes distinctes 90° horaire et antihoraire.
- Orientation portrait/paysage pour la page courante, la sélection ou toutes les pages.
- Déplacement des miniatures à la souris, au clavier Alt+flèche et au toucher avec une poignée.
- Refus des ordres invalides et des cibles de déplacement périmées.
- Contrôles d’export indépendants pour ordre, rotation, texte, formulaire et annotation.
- Verrouillage npm restauré, outil de versionnement ciblé et test évitant de modifier les versions des dépendances.
- npm ci, arrêt sur erreur et suppression du téléchargement implicite d’un autre electron-builder.

### 5.0.0 — scanner documentaire

- Photos smartphone, caméra/webcam et import JPEG/PNG ; choix de caméra lorsqu’il y en a plusieurs, sans microphone.
- Miniatures, sélection des pages, recadrage rectangulaire tactile/souris ou numérique.
- Rotations horaire/antihoraire, gris/noir et blanc, réorganisation et suppression.
- Historique de huit opérations, rétablissement et retour à la copie de travail originale.
- Création PDF, ouverture dans l’éditeur, parcours OCR, téléchargement et partage système avec solution de repli.
- Arrêt de caméra à la fermeture/en arrière-plan, confirmation avant abandon et protection de fermeture de l’application.
- Contrôles de taille/dimensions, budget des copies et historique, réduction des images et non-reprise des métadonnées photo.
- Numéro complet du splash disponible sans dépendre du réseau ; README, guide, capture et informations de confidentialité mis à jour.
- Tests navigateur avec OCR local réel ; caméra/partage et affichage mobile simulés. Tests intégrés avant compilation Windows.

### 5.5.0 — perspective, réglages photo et export

- Perspective manuelle à quatre coins, réglage souris/tactile/coordonnées, validation des coins et redressement projectif avec interpolation.
- Luminosité/contraste avec aperçu et application annulable, sans dépendance aux filtres Canvas.
- PDF A4/Lettre, mode équilibré ou compact : images réduites à 1 600 pixels et compression JPEG plus forte en compact.
- Annulation des traitements longs, conservation des pages et absence de PDF partiel proposé.
- Deux alternances portrait/paysage restaurent la rotation initiale.
- Nouveaux tests de géométrie/pixels, coins invalides, historique, tonalité, formats, compression et annulation.

## Améliorations conseillées

1. Prévenir toute perte : supprimer l’arrêt forcé silencieux de Plume lors d’une installation/désinstallation, proposer une fermeture normale et protéger les documents modifiés ; prévoir une récupération de session scanner facultative et locale.
2. Réaliser une recette physique Windows 10/11, Android/iPhone, webcams, permissions, partage et mise à niveau ; publier une matrice datée des résultats.
3. Contre-expertiser le masquage, le chiffrement, les pièces jointes, les métadonnées et les mises à jour ; activer une signature d’éditeur et étudier les manifestes de mise à jour signés.
4. Mesurer les allers-retours DOCX dans Word/LibreOffice : noms, contenu, sections, styles, tableaux, objets, champs, révisions et éléments OOXML non pris en charge. Distinguer écarts visuels et pertes.
5. Simplifier le parcours autour de Rédiger / Modifier un PDF / Numériser et rendre les options avancées contextuelles.
6. Mesurer temps, mémoire réelle et fluidité sur gros PDF et photos ; le budget des blobs n’est pas une limite de mémoire totale du navigateur.
7. Publier une seule matrice des capacités native / composant externe / partielle / non disponible.

## Idées de développement

Voir la [feuille de route V6](feuille-de-route-v6.md) : capture automatique, détection des bords, contrôle de netteté, OCR guidé, traitement par lots, transfert consenti entre appareils, archivage validé, signatures par certificat et accessibilité documentaire.

## Éléments à retirer ou simplifier

### Déjà retirés des éditions récentes

Windows portable, bande multicolore, ancien P comme icône d’application, bonnet et visuels NSIS V2, numéros de version figés dans les images.

### Nettoyage à prévoir

- L’ancien visuel `docs/noel.png`, après vérification de toutes les références et de l’absence de besoin historique dans la distribution.
- Les affirmations « complet », « intégral », « partout » ou « conforme » non soutenues par un périmètre et une recette. Annoter les anciennes notes plutôt qu’effacer l’historique.
- Les chemins personnels de tests comme `/home/claude/test/...` : les remplacer par des fixtures légales et reproductibles dans le dépôt.
- Les textes laissant entendre que l’exécution VBA dans Plume est un objectif acquis ; conserver inspection et préservation sans exécution automatique.
- La dénomination PDF/A pouvant évoquer une conformité acquise : afficher « préparation PDF/A — validation requise » tant qu’aucun validateur n’atteste le fichier.
- Les doublons d’interface, CSS, JS, captures et outils de génération seulement après analyse des références et tests. `js/pdf-fidele.js` est encore chargé par `index.html` : sa suppression immédiate serait prématurée.
- Les artefacts de compilation et fichiers temporaires dans les paquets utilisateurs, si présents ; ne pas effacer les releases de référence.
- Les décorations saisonnières automatiques : les rendre facultatives si elles nuisent à la sobriété.

À conserver : tests de non-régression, fixtures utiles, licences/avis des composants, historique de versions, fonctions scolaires, accessibilité et anciens formats effectivement utilisés. Le retrait d’un moteur actif suppose un remplacement validé.

## Sources

- [Historique Git](https://github.com/asblPixels/Plume/commits/main/)
- [Publications](https://github.com/asblPixels/Plume/releases)
- [Notes de version](notes-de-version/)
- [Compatibilité Word](compatibilite-word.md)
- [PDF : fidélité et limites](pdf-fidelite.md) — document à harmoniser avec les différents parcours PDF.
- [Guide du scanner](scanner-v5.md)
