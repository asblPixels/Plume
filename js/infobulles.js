/* =====================================================================
   Plume — info-bulles : explique chaque élément de l'interface
   au survol, au focus clavier et à l'appui long (tactile).
   Aucune dépendance : lit le DOM et le registre de commandes (CMD / PdfEd).
   ===================================================================== */
'use strict';

const Infobulles = (() => {
  const norm = s => (s || '').replace(/\s+/g, ' ').replace(/[▾▼›]/g, '').replace(/…|\.\.\./g, '').trim().toLowerCase();
  /* ---------- Descriptions : « libellé normalisé » ou identifiant -> [phrase, raccourci?] ---------- */
  const T = {};
  const RX = []; // [expression, phrase] pour les libellés dynamiques
  const add = (o) => { for (const k of Object.keys(o)) T[norm(k)] = Array.isArray(o[k]) ? o[k] : [o[k]]; };
  /* ===== Barre de titre, accès rapide, recherche de commande ===== */
  add({
    'save': 'Enregistre le document sous son nom actuel, sur votre appareil.',
    'saveAs': 'Enregistre une copie sous un autre nom ou dans un autre format.',
    'new': 'Crée un nouveau document vierge.',
    'open': 'Ouvre un fichier Word, OpenDocument, PDF, texte ou Markdown.',
    'quit': 'Ferme Plume (une confirmation est demandée si des changements ne sont pas enregistrés).',
    'quitter plume': 'Ferme Plume (une confirmation est demandée si des changements ne sont pas enregistrés).',
    'print': 'Imprime le document ou l’enregistre en PDF via la boîte d’impression.',
    'exportPdf': 'Crée un fichier PDF fidèle au document, prêt à envoyer.',
    'undo': 'Annule la dernière action.',
    'redo': 'Refait l’action que vous venez d’annuler.',
    'docTitle': 'Nom du document : cliquez pour le renommer.',
    'cmdSearch': 'Tapez ce que vous voulez faire : Plume trouve la commande et vous montre où elle se trouve.',
    'themeBtn': 'Bascule entre l’affichage clair et l’affichage sombre de l’interface.',
    'ribbonToggle': 'Réduit ou déploie le ruban pour gagner de la place à l’écran.',
    'quitBtn': 'Ferme Plume.',
    'logo': 'Plume, le traitement de texte libre de Pixel’s ASBL.',
  });
  /* ===== Onglets du ruban ===== */
  add({
    'tab:fichier': 'Ouvre l’accueil : nouveau document, ouvrir, enregistrer, exporter, imprimer.',
    'tab:accueil': 'Mise en forme du texte, presse-papiers, styles et recherche.',
    'tab:insertion': 'Ajoute des pages, tableaux, images, liens, en-têtes, graphiques et équations.',
    'tab:création': 'Choisit l’apparence générale du document : thèmes, polices, couleurs, filigrane.',
    'tab:mise en page': 'Marges, orientation, taille du papier, colonnes et sauts de page.',
    'tab:références': 'Table des matières, notes de bas de page, légendes et signets.',
    'tab:publipostage': 'Envoie un même document personnalisé à plusieurs destinataires.',
    'tab:révision': 'Orthographe, commentaires, suivi des modifications et protection.',
    'tab:affichage': 'Modes d’affichage, règle, zoom et volet de navigation.',
    'tab:aide': 'Guide de démarrage, raccourcis clavier et informations sur Plume.',
    'tab:conception du tableau': 'Style, trames et bordures du tableau sélectionné.',
    'tab:création du tableau': 'Style, trames et bordures du tableau sélectionné.',
    'tab:disposition': 'Lignes, colonnes et cellules du tableau sélectionné.',
    'tab:tableau': 'Lignes, colonnes et cellules du tableau sélectionné.',
    'tab:annoter': 'Surligner, dessiner, commenter, signer et masquer dans le PDF.',
    'tab:pages': 'Pivoter, supprimer, réorganiser, fusionner et extraire des pages.',
    'tab:formulaires': 'Remplir un formulaire ou créer des champs à remplir.',
    'pdf:tab:accueil': 'Enregistrer, annuler, rechercher, zoomer et choisir l’outil de base.',
    'tab:outils': 'Texte reconnu (OCR), protection, compression, export et impression avancée.',
  });
  /* ===== Accueil : presse-papiers, police, paragraphe, styles ===== */
  add({
    'paste': 'Colle le contenu copié à l’endroit du curseur.',
    'cut': 'Retire la sélection et la garde en mémoire pour la coller ailleurs.',
    'copy': 'Copie la sélection pour la coller ailleurs.',
    'painter': 'Copie la mise en forme d’un texte pour l’appliquer à un autre : cliquez, puis sélectionnez la cible.',
    'fontFamily': 'Change la police (le dessin des lettres) du texte sélectionné.',
    'fontSize': 'Change la taille des caractères, en points.',
    'grow': 'Agrandit d’un cran la taille du texte sélectionné.',
    'shrink': 'Réduit d’un cran la taille du texte sélectionné.',
    'modifier la casse': 'Passe le texte en MAJUSCULES, minuscules ou Majuscule Initiale.',
    'clear': 'Retire gras, couleurs, tailles et autres mises en forme du texte sélectionné.',
    'bold': 'Met le texte en gras.',
    'italic': 'Met le texte en italique.',
    'underline': 'Souligne le texte sélectionné.',
    'strike': 'Barre le texte d’un trait horizontal.',
    'sub': 'Place le texte en petit sous la ligne, comme dans H₂O.',
    'sup': 'Place le texte en petit au-dessus de la ligne, comme dans 1er.',
    'colorBtn': 'Applique la dernière couleur de texte choisie.',
    'color': 'Change la couleur du texte sélectionné.',
    'couleur de police — options': 'Choisit une autre couleur pour le texte.',
    'hlBtn': 'Surligne le texte avec la dernière couleur choisie, comme au marqueur.',
    'highlight': 'Surligne le texte avec une couleur de fond.',
    'couleur de surlignage — options': 'Choisit une autre couleur de surlignage.',
    'police…': 'Ouvre toutes les options de police : taille, couleur, soulignement, effets.',
    'fontDlg': 'Ouvre toutes les options de police : taille, couleur, soulignement, effets.',
    'bullets': 'Transforme les paragraphes en liste à puces.',
    'puces — options': 'Choisit le style des puces.',
    'numbers': 'Transforme les paragraphes en liste numérotée.',
    'numérotation — options': 'Choisit le style de numérotation.',
    'indent': 'Décale le paragraphe vers la droite.',
    'outdent': 'Ramène le paragraphe vers la gauche.',
    'marks': 'Montre les espaces, retours à la ligne et sauts de page cachés.',
    'left': 'Aligne le paragraphe contre la marge gauche.',
    'center': 'Centre le paragraphe entre les marges.',
    'right': 'Aligne le paragraphe contre la marge droite.',
    'justify': 'Étire les lignes pour que le texte touche les deux marges.',
    'interligne et espacement': 'Règle l’espace entre les lignes et entre les paragraphes.',
    'paragraphe…': 'Ouvre les options de paragraphe : retraits, espacement, interligne.',
    'paraDlg': 'Ouvre les options de paragraphe : retraits, espacement, interligne.',
    'style:p': 'Applique le style de texte courant.',
    'style:h1': 'Applique le style de titre principal ; il apparaît dans la table des matières.',
    'style:h2': 'Applique le style de sous-titre de niveau 2.',
    'style:h3': 'Applique le style de sous-titre de niveau 3.',
    'style:h1.title': 'Applique le style de grand titre de document.',
    'style:p.subtitle': 'Applique le style de sous-titre du document.',
    'style:blockquote': 'Met en forme le paragraphe comme une citation.',
    'style:pre': 'Met en forme le paragraphe comme du code, en police à chasse fixe.',
    'find': 'Cherche un mot ou une phrase dans le document.',
    'replace': 'Remplace un mot ou une phrase par un autre, partout ou un par un.',
    'selectAll': 'Sélectionne tout le contenu du document.',
  });
  /* ===== Insertion ===== */
  add({
    'cover': 'Ajoute une page de garde prête à remplir au début du document.',
    'blankPage': 'Insère une page vide à l’endroit du curseur.',
    'pageBreak': 'Force la suite du texte à commencer sur une nouvelle page.',
    'table': 'Insère un tableau : choisissez le nombre de lignes et de colonnes.',
    'image': 'Insère une image depuis votre appareil.',
    'insImage': 'Place une image sur la page du PDF.',
    'link': 'Transforme le texte sélectionné en lien vers un site, un e-mail ou un endroit du document.',
    'bookmark': 'Pose un repère nommé auquel un lien pourra renvoyer.',
    'textbox': 'Insère un cadre de texte libre.',
    'hr': 'Insère un trait horizontal de séparation.',
    'header': 'Modifie le texte répété en haut de chaque page.',
    'footer': 'Modifie le texte répété en bas de chaque page.',
    'pageNum': 'Insère le numéro de page, qui se met à jour tout seul.',
    'date': 'Insère la date et l’heure du jour.',
    'symbol': 'Insère un caractère spécial : flèche, lettre grecque, symbole monétaire…',
    'chart': 'Insère un graphique à partir de vos données.',
    'equation': 'Insère une formule mathématique.',
  });
  /* ===== Création, Mise en page ===== */
  add({
    'docFont': 'Change la police de tout le document en une fois.',
    'docSpacing': 'Règle l’espacement des paragraphes pour tout le document.',
    'docHeading': 'Change la couleur de tous les titres du document.',
    'pageDark': 'Affiche la page en sombre à l’écran ; l’impression reste inchangée.',
    'watermark': 'Ajoute un texte en filigrane en diagonale derrière chaque page, comme « CONFIDENTIEL ».',
    'margins': 'Règle la distance entre le texte et le bord de la page.',
    'orientation': 'Passe la page en portrait (debout) ou en paysage (couchée).',
    'size': 'Choisit le format du papier : A4, A5, Lettre…',
    'pageSetup': 'Ouvre tous les réglages de page : marges, papier, orientation.',
    'mise en page…': 'Ouvre tous les réglages de page : marges, papier, orientation.',
    'columns': 'Répartit le texte en plusieurs colonnes, comme dans un journal.',
    'breaks': 'Insère un saut de page, de colonne ou de section.',
    'colBreak': 'Envoie la suite du texte en haut de la colonne suivante.',
    'sectNext': 'Commence une nouvelle section sur la page suivante.',
    'sectCont': 'Commence une nouvelle section sur la même page.',
    'sectEven': 'Commence une nouvelle section sur la prochaine page paire.',
    'sectOdd': 'Commence une nouvelle section sur la prochaine page impaire.',
    'pf-sa': ['Espace laissé après le paragraphe, en points.', '', 'Espacement après'],
    'pf-sb': ['Espace laissé avant le paragraphe, en points.', '', 'Espacement avant'],
    'pf-il': ['Décalage du paragraphe par rapport à la marge gauche.', '', 'Retrait à gauche'],
    'pf-ir': ['Décalage du paragraphe par rapport à la marge droite.', '', 'Retrait à droite'],
  });
  /* ===== Références, Révision, Publipostage ===== */
  add({
    'toc': 'Crée une table des matières à partir de vos titres.',
    'footnote': 'Ajoute une note en bas de la page, avec son numéro.',
    'caption': 'Ajoute une légende numérotée sous une image ou un tableau.',
    'spell': 'Vérifie l’orthographe et propose des corrections.',
    'language': 'Choisit la langue utilisée pour la vérification du texte.',
    'wordCount': 'Compte les mots, caractères, paragraphes et pages.',
    'speak': 'Lit le document à voix haute.',
    'dictate': 'Écrit ce que vous dites au micro.',
    'comment': 'Ajoute une remarque dans la marge sur le texte sélectionné.',
    'showComments': 'Affiche ou masque les commentaires dans la marge.',
    'delComments': 'Supprime tous les commentaires du document.',
    'prevComment': 'Va au commentaire précédent.',
    'nextComment': 'Va au commentaire suivant.',
    'printMarkup': 'Inclut commentaires et corrections dans l’impression.',
    'acceptCur': 'Valide la modification en cours puis passe à la suivante.',
    'rejectCur': 'Annule la modification en cours puis passe à la suivante.',
    'acceptBtn': 'Valide la modification sélectionnée.',
    'rejectBtn': 'Annule la modification sélectionnée.',
    'acceptAll': 'Valide toutes les modifications d’un coup.',
    'rejectAll': 'Annule toutes les modifications d’un coup.',
    'prevRev': 'Va à la modification précédente.',
    'nextRev': 'Va à la modification suivante.',
    'revView': 'Choisit comment afficher les modifications : toutes les marques ou le texte final.',
    'finalView': 'Montre le document final, sans les marques de modification.',
    'userName': 'Change le nom qui signe vos commentaires et modifications.',
    'track': 'Garde la trace de chaque changement pour que d’autres puissent les valider ou les refuser.',
    'protect': 'Limite ce qui peut être modifié dans le document.',
    'autocorrect': 'Règle les corrections automatiques pendant la frappe.',
    'addFont': 'Ajoute une police depuis un fichier de votre appareil.',
    'myFonts': 'Gère les polices que vous avez ajoutées.',
    'mergeRecipients': 'Choisit ou saisit la liste des destinataires.',
    'mergeField': 'Insère un champ qui sera remplacé par les données de chaque destinataire.',
    'mergePreview': 'Montre le document tel qu’il sera pour un destinataire.',
    'mergePrev': 'Montre le destinataire précédent.',
    'mergeNext': 'Montre le destinataire suivant.',
    'mergeFinish': 'Crée un document personnalisé pour chaque destinataire.',
    'toWord': 'Convertit ce PDF en document texte modifiable.',
    'document → word': 'Convertit ce PDF en document texte modifiable.',
  });
  /* ===== Affichage, Aide ===== */
  add({
    'reading': 'Affiche le document en mode lecture, sans les outils.',
    'ruler': 'Affiche ou masque la règle des marges et des retraits.',
    'nav': 'Ouvre le volet de navigation : titres, résultats de recherche, commentaires.',
    'zoom100': 'Remet le zoom à 100 %.',
    'onePage': 'Ajuste le zoom pour voir une page entière.',
    'pageWidth': 'Ajuste le zoom à la largeur de la page.',
    'dark': 'Bascule entre l’affichage clair et sombre.',
    'fullscreen': 'Passe en plein écran ; appuyez de nouveau pour quitter.',
    'guide': 'Relance le guide de démarrage pas à pas.',
    'shortcuts': 'Liste tous les raccourcis clavier de Plume.',
    'about': 'Version de Plume, licence et informations sur Pixel’s ASBL.',
  });
  /* ===== Tableaux ===== */
  add({
    'rowAbove': 'Ajoute une ligne au-dessus de celle du curseur.',
    'rowBelow': 'Ajoute une ligne sous celle du curseur.',
    'colLeft': 'Ajoute une colonne à gauche de celle du curseur.',
    'colRight': 'Ajoute une colonne à droite de celle du curseur.',
    'delRow': 'Supprime la ligne du curseur.',
    'delCol': 'Supprime la colonne du curseur.',
    'delTable': 'Supprime tout le tableau.',
    'merge': 'Fusionne la cellule avec celle de droite.',
    'split': 'Sépare la cellule en deux.',
    'tBorders': 'Choisit les bordures visibles du tableau.',
    'tHeader': 'Répète la première ligne en haut de chaque page.',
    'distribute': 'Donne la même largeur à toutes les colonnes.',
    'shade': 'Colore le fond des cellules sélectionnées.',
  });
  /* ===== Barre d'état, volet de navigation ===== */
  add({
    'sbPage': 'Page actuelle : cliquez pour aller à une page ou à un titre.',
    'sbWords': 'Nombre de mots : cliquez pour voir toutes les statistiques.',
    'sbLang': 'Langue de vérification : cliquez pour la changer.',
    'sbRead': 'Affiche le document en mode lecture.',
    'sbPrint': 'Affiche le document comme sur une feuille de papier.',
    'zoomOut': 'Réduit l’affichage.',
    'zoomIn': 'Agrandit l’affichage.',
    'zoomPct': 'Zoom actuel : cliquez pour choisir une valeur ou revenir à 100 %.',
    'zoomRange': 'Glissez pour régler le zoom de la page.',
    'npClose': 'Ferme le volet de navigation.',
    'npFind': 'Tapez un mot pour le chercher dans tout le document.',
    'titres': 'Liste les titres du document ; cliquez pour y aller.',
    'résultats': 'Liste les résultats de la recherche.',
    'commentaires': 'Liste les commentaires du document.',
    'ruler-handle': 'Glissez pour régler les marges et retraits.',
  });
  /* ===== Accueil (Backstage) ===== */
  add({
    'bs:accueil': 'Retour à l’écran d’accueil : documents récents et nouveautés.',
    'bs:découvrir plume': 'Parcours guidé pour trouver chaque fonction.',
    'bs:nouveau': 'Crée un document vierge ou à partir d’un modèle.',
    'bs:ouvrir': 'Ouvre un fichier de votre appareil ou un document récent.',
    'bs:informations': 'Titre, auteur, statistiques et confidentialité du document.',
    'bs:enregistrer': 'Enregistre le document actuel.',
    'bs:exporter / télécharger': 'Enregistre le document dans un autre format : Word, PDF, texte, HTML…',
    'bs:imprimer': 'Imprime le document.',
    'bs:quitter plume': 'Ferme Plume.',
    'bs:à propos': 'Version de Plume et informations sur Pixel’s ASBL.',
    'retour': 'Revient au document en cours.',
    'retour au document': 'Revient au document en cours.',
    'document vierge': 'Une page blanche, prête à écrire.',
    'ouvrir un fichier': 'Ouvre un fichier Word, OpenDocument, PDF, texte… de votre appareil.',
    'modifier un pdf': 'Ouvre Plume PDF : annoter, signer, masquer, corriger le texte, organiser les pages.',
    'parcourir': 'Choisit un fichier sur votre appareil.',
    'lettre': 'Nouveau document à partir du modèle de lettre.',
    'curriculum vitae': 'Nouveau document à partir du modèle de CV.',
    'rapport': 'Nouveau document à partir du modèle de rapport.',
    'compte rendu de réunion': 'Nouveau document à partir du modèle de compte rendu.',
    'effacer la liste': 'Vide la liste des documents récents.',
    'voir où se trouve cette fonction': 'Ouvre l’onglet du ruban qui contient cette fonction.',
    'facebook.com/asblpixels': 'Ouvre la page Facebook de Pixel’s ASBL.',
    'info@asblpixels.be': 'Écrit un e-mail à Pixel’s ASBL.',
    'document word (.docx)': 'Format Word : Microsoft 365, Google Docs, LibreOffice.',
    'modèle word (.dotx)': 'Modèle réutilisable : Word crée un nouveau document à chaque ouverture.',
    'opendocument (.odt)': 'Format libre : LibreOffice, OpenOffice, Google Docs, Word.',
    'pdf (.pdf)': 'Fichier PDF prêt à envoyer ou à imprimer.',
    'texte brut (.txt)': 'Uniquement le texte, sans mise en forme.',
    'texte enrichi (.rtf)': 'Lisible partout, même par WordPad et TextEdit.',
    'markdown (.md)': 'Texte structuré pour le web et les wikis.',
    'page web (.html)': 'Un fichier unique, images incluses.',
  });
  /* ===== Boîtes de dialogue courantes ===== */
  add({
    'afficher les champs': 'Montre ou cache les champs du formulaire.',
    'champs de formulaire': 'Ouvre le panneau des champs du formulaire.',
    'pages': 'Ouvre le panneau des pages : miniatures et organisation.',
    'commencer un document': 'Ferme ce guide et commence à écrire.',
    'dupliquer': 'Crée une copie de l’élément sélectionné.',
    'zoom arrière': 'Réduit l’affichage.',
    'zoom avant': 'Agrandit l’affichage.',
    'taille de police — options': 'Choisit une taille de police dans la liste.',
    'fileInput': ['Choisit un fichier sur votre appareil.', '', 'Choisir un fichier'],
    'pf': 'Décale la première ligne ; une valeur négative crée un retrait suspendu.',
    'pa': 'Aligne le texte : gauche, centré, droite ou justifié.',
    'pa2': 'Espace laissé après le paragraphe, en points.',
    'pb': 'Espace laissé avant le paragraphe, en points.',
    'pl': 'Décalage du paragraphe par rapport à la marge gauche.',
    'pr': 'Décalage du paragraphe par rapport à la marge droite.',
    'plh': 'Hauteur des lignes : 1 = simple, 1,5 = une ligne et demie, 2 = double.',
    'db': 'Met le texte en gras.', 'di': 'Met le texte en italique.', 'du': 'Souligne le texte.', 'dst': 'Barre le texte d’un trait.',
    'dsup': 'Place le texte en petit au-dessus de la ligne.', 'dsub': 'Place le texte en petit sous la ligne.',
    'dcaps': 'Met toutes les lettres en majuscules.', 'dsc': 'Affiche les minuscules en petites majuscules.',
    'dc': 'Choisit la couleur du texte.', 'ds': 'Taille des caractères, en points.',
    'rr': 'Texte qui prendra la place du texte trouvé.', 'rc': 'Distingue majuscules et minuscules dans la recherche.', 'rw': 'Ne trouve que le mot complet, pas ses fragments.',
    'tr': 'Nombre de lignes du tableau.', 'tc': 'Nombre de colonnes du tableau.',
    'lkText': 'Texte visible du lien dans le document.', 'lkUrl': 'Adresse du site, adresse e-mail ou nom de signet vers lequel le lien mène.',
    'remplacer': 'Remplace l’occurrence trouvée par le texte de remplacement.',
    'ok': 'Valide et ferme la fenêtre.',
    'annuler': 'Ferme la fenêtre sans rien changer.',
    'fermer': 'Ferme cette fenêtre ou ce volet.',
    'appliquer': 'Applique les réglages sans fermer la fenêtre.',
    'insérer': 'Insère l’élément dans le document.',
    'supprimer': 'Supprime l’élément sélectionné.',
    'oui': 'Confirme.', 'non': 'Refuse.', 'continuer': 'Poursuit l’opération.', 'enregistrer': 'Enregistre le document.',
    'suivant': 'Va au résultat ou à l’élément suivant.', 'précédent': 'Va au résultat ou à l’élément précédent.',
    'remplacer tout': 'Remplace toutes les occurrences d’un coup.',
    'rechercher': 'Cherche un mot ou une phrase.',
  });
  /* ===== Plume PDF : barre de titre, état, miniatures ===== */
  add({
    'pe-find': 'Cherche un mot dans le PDF ; Entrée passe au résultat suivant.',
    'rechercher dans le pdf': 'Cherche un mot dans le PDF ; Entrée passe au résultat suivant.',
    'pdf:rechercher': 'Cherche un mot dans le PDF ; Entrée passe au résultat suivant.',
    'précédent': 'Va au résultat précédent.',
    'fermer la recherche': 'Ferme la recherche et efface les surlignages.',
    'peThumbsBtn': 'Affiche ou masque la colonne des miniatures de pages.',
    'pePage': 'Page affichée : cliquez pour aller à une autre page.',
    'peZoomRange': 'Glissez pour régler le zoom du PDF.',
    'peZoomPct': 'Zoom actuel : cliquez pour revenir à 100 %.',
    'ajuster à la largeur': 'Adapte le zoom à la largeur de la fenêtre.',
    'page entière': 'Adapte le zoom pour voir toute la page.',
    'pdf:zoomOut': 'Réduit l’affichage du PDF.',
    'pdf:zoomIn': 'Agrandit l’affichage du PDF.',
    'pdf:fitW': 'Adapte le zoom à la largeur de la fenêtre.',
    'pdf:fitP': 'Adapte le zoom pour voir toute la page.',
    'pdf:thumbs': 'Affiche ou masque la colonne des miniatures.',
    'pdf:save': 'Enregistre le PDF avec vos modifications.',
    'pdf:saveAs': 'Enregistre une copie du PDF sous un autre nom.',
    'pdf:print': 'Imprime le PDF.',
    'pdf:undo': 'Annule la dernière modification du PDF.',
    'pdf:redo': 'Refait la modification annulée.',
    'pdf:find': 'Cherche un mot dans le PDF.',
    'pdf:copy': 'Copie les annotations sélectionnées.',
    'pdf:paste': 'Colle les annotations copiées sur la page.',
    'pdf:delete': 'Supprime les annotations sélectionnées.',
    'pdf:props': 'Ouvre le panneau des propriétés (couleur, épaisseur, police) de l’élément sélectionné.',
    'pdf:select': 'Sélectionne, déplace et redimensionne les annotations.',
    'pdf:edittext': 'Cliquez sur un texte du PDF pour le corriger directement.',
    'pdf:selecta': 'Sélectionne, déplace et redimensionne les annotations.',
    'pdf:edittexta': 'Cliquez sur un texte du PDF pour le corriger directement.',
    'pdf:link': 'Trace une zone cliquable qui ouvre un site ou va à une page.',
    'pdf:strike': 'Barre le texte sélectionné d’un trait.',
    'pdf:underline': 'Souligne le texte sélectionné.',
    'pdf:text': 'Ajoute une zone de texte libre sur la page.',
    'pdf:delete': 'Supprime les annotations sélectionnées.',
    'fermer le panneau': 'Ferme le panneau latéral.',
    'close': 'Ferme le panneau latéral.',
    'propriétés': 'Ouvre ou ferme le panneau des propriétés de l’élément sélectionné.',
    'signets': 'Affiche la liste des signets du PDF.',
    'miniatures': 'Affiche ou masque les miniatures des pages.',
    'commentaires et annotations': 'Liste toutes les annotations du PDF.',
    'ctrl+z': 'Annule.',
  });
  /* ===== Plume PDF : Accueil / Annoter ===== */
  add({
    'toWord': 'Convertit ce PDF en document texte modifiable.',
    'select': 'Sélectionne, déplace et redimensionne les annotations.',
    'edittext': 'Cliquez sur un texte du PDF pour le corriger directement.',
    'selectA': 'Sélectionne, déplace et redimensionne les annotations.',
    'editTextA': 'Cliquez sur un texte du PDF pour le corriger directement.',
    'insSign': 'Dessine, tape ou importe votre signature et place-la sur la page.',
    'insStamp': 'Place un tampon : Approuvé, Confidentiel, À revoir…',
    'redactGo': 'Efface définitivement le texte et les images sous les zones masquées.',
    'toFront': 'Place l’élément devant les autres.',
    'toBack': 'Place l’élément derrière les autres.',
    'dup': 'Crée une copie de l’élément sélectionné.',
    'del': 'Supprime l’élément sélectionné.',
    'delete': 'Supprime les annotations sélectionnées.',
    'props': 'Ouvre le panneau des propriétés (couleur, épaisseur, police) de l’élément sélectionné.',
    'fitW': 'Adapte le zoom à la largeur de la fenêtre.',
    'fitP': 'Adapte le zoom pour voir toute la page.',
    'thumbs': 'Affiche ou masque la colonne des miniatures.',
    'text': 'Ajoute une zone de texte libre sur la page.',
    'rect': 'Dessine un rectangle.',
    'ellipse': 'Dessine une ellipse ou un cercle.',
    'cloud': 'Entoure une zone d’un contour en nuage, pour attirer l’attention.',
    'line': 'Trace une ligne droite.',
    'arrow': 'Trace une flèche pour pointer un élément.',
    'polygon': 'Dessine une forme à plusieurs côtés : cliquez chaque coin, double-clic pour finir.',
    'curve': 'Dessine une courbe lisse.',
    'pen': 'Dessine à main levée.',
    'marker': 'Surligne à main levée, comme un marqueur fluo.',
    'eraser': 'Efface des traits dessinés au stylo ou au marqueur.',
    'hilite': 'Surligne le texte sélectionné en couleur.',
    'note': 'Pose une note repliable sur la page.',
    'markCheck': 'Place une coche ✓.',
    'markCross': 'Place une croix ✗.',
    'markCircle': 'Place un rond ○.',
    'markDot': 'Place un point ●.',
    'redact': 'Marque une zone à masquer ; elle sera effacée pour de bon à l’application.',
    'whiteout': 'Recouvre une zone d’un aplat blanc pour la cacher à l’affichage.',
    'squiggly': 'Souligne le texte d’un trait ondulé.',
    'insImage-pdf': 'Place une image sur la page du PDF.',
    'barrer': 'Barre le texte sélectionné d’un trait.',
    'souligner': 'Souligne le texte sélectionné.',
    'surligner': 'Surligne le texte sélectionné en couleur.',
  });
  /* ===== Plume PDF : Pages ===== */
  add({
    'pages.panel': 'Affiche ou masque la colonne des miniatures.',
    'pages.rotate': 'Fait pivoter les pages sélectionnées de 90 degrés.',
    'pages.delete': 'Retire les pages sélectionnées du PDF.',
    'pages.duplicate': 'Crée une copie des pages sélectionnées.',
    'pages.reverse': 'Inverse l’ordre des pages.',
    'pages.select': 'Choisit les pages à traiter : toutes, paires, impaires…',
    'pages.blank': 'Insère une page vide.',
    'pages.insertpdf': 'Ajoute les pages d’un autre PDF à cet endroit.',
    'pages.merge': 'Colle plusieurs PDF à la suite de celui-ci.',
    'pages.extract': 'Crée un nouveau PDF avec les pages sélectionnées.',
    'pages.split': 'Découpe le PDF en plusieurs fichiers.',
    'pages.crop': 'Rogne les marges des pages.',
    'pages.resize': 'Change le format du papier des pages.',
    'pages.background': 'Colore le fond des pages.',
    'pages.numbers': 'Ajoute des numéros de page sur le PDF.',
    'pages.headfoot': 'Ajoute un texte répété en haut ou en bas de chaque page.',
    'pages.watermark': 'Ajoute un texte en filigrane sur chaque page.',
    'pages.bookmarks': 'Crée et organise les signets, pour naviguer dans le PDF.',
    'pages.layout': 'Prépare un livret ou regroupe plusieurs pages par feuille.',
    'pages.flatten': 'Transforme chaque page en image : le texte n’est plus modifiable.',
    'à partir des titres': 'Crée des signets automatiquement à partir des titres du PDF.',
    'tout supprimer': 'Supprime tous les signets.',
    '+ signet ici': 'Ajoute un signet vers la page affichée.',
    'pivoter à droite': 'Fait pivoter la page de 90 degrés vers la droite.',
    'pivoter à gauche': 'Fait pivoter la page de 90 degrés vers la gauche.',
    'tout sélectionner': 'Sélectionne toutes les pages.',
    'désélectionner': 'Désélectionne toutes les pages.',
    'tout': 'Sélectionne toutes les pages.',
    'rien': 'Désélectionne toutes les pages.',
  });
  /* ===== Plume PDF : Formulaires ===== */
  add({
    'forms.show': 'Montre ou cache les champs du formulaire.',
    'forms.hl': 'Colore les champs pour les repérer facilement.',
    'forms.list': 'Liste tous les champs du formulaire.',
    'forms.dup': 'Crée une copie du champ sélectionné.',
    'forms.del': 'Supprime le champ sélectionné.',
    'forms.detect': 'Repère automatiquement les cases et lignes à remplir.',
    'forms.import': 'Remplit le formulaire depuis un fichier de données.',
    'forms.export': 'Enregistre les réponses du formulaire dans un fichier.',
    'forms.clear': 'Efface toutes les réponses du formulaire.',
    'forms.flatten': 'Fige les réponses dans le PDF : elles ne seront plus modifiables.',
    'forms.printnf': 'Imprime le PDF sans dessiner les champs.',
    'form-text': 'Ajoute un champ où l’on tape du texte.',
    'form-check': 'Ajoute une case à cocher.',
    'form-radio': 'Ajoute un bouton rond : un seul choix possible dans le groupe.',
    'form-list': 'Ajoute une liste de choix visible.',
    'form-dropdown': 'Ajoute un menu déroulant.',
    'form-button': 'Ajoute un bouton cliquable.',
    'form-sig': 'Ajoute une zone de signature.',
    'form-date': 'Ajoute un champ de date.',
    'form-edit': 'Sélectionne un champ pour changer ses propriétés.',
  });
  /* ===== Plume PDF : Outils ===== */
  add({
    'po.ocr': 'Reconnaît le texte d’un PDF scanné pour pouvoir le chercher et le copier.',
    'po.speak': 'Lit le texte du PDF à voix haute.',
    'po.read': 'Affiche le PDF en mode lecture, sans les outils.',
    'po.protect': 'Chiffre le PDF : un mot de passe sera demandé pour l’ouvrir.',
    'po.unprotect': 'Enlève le mot de passe du PDF.',
    'po.sanitize': 'Retire les informations cachées : métadonnées, commentaires, pièces jointes.',
    'po.sign': 'Signe le PDF avec un certificat pour prouver qu’il n’a pas été modifié.',
    'po.compress': 'Réduit le poids du fichier PDF.',
    'po.meta': 'Modifie le titre, l’auteur et les mots-clés du PDF.',
    'po.props': 'Affiche les informations du PDF : taille, pages, version, chiffrement.',
    'po.pdfa': 'Enregistre en PDF/A, adapté à l’archivage.',
    'po.export': 'Exporte le PDF en image, texte ou autre format.',
    'po.img2pdf': 'Crée un PDF à partir de plusieurs images.',
    'po.attach': 'Joint des fichiers au PDF ou en retire.',
    'po.flatten': 'Fige les annotations dans la page : elles ne seront plus modifiables.',
    'po.compare': 'Compare ce PDF à un autre et montre les différences.',
    'po.print': 'Imprime avec des options : pages, échelle, livret, noir et blanc.',
    'po.share': 'Envoie le PDF par e-mail ou via les applications de votre appareil.',
  });
  RX.push([/^page \d+$/i, 'Affiche cette page ; glissez la miniature pour la déplacer.']);
  RX.push([/^annuler\s*:/i, 'Annule la dernière modification.']);
  RX.push([/^rétablir\s*:/i, 'Refait la modification annulée.']);
  RX.push([/^zoom \d+/i, 'Zoom actuel : cliquez pour revenir à 100 %.']);
  RX.push([/^style /i, 'Applique ce style de texte au paragraphe.']);

  /* ---------- Outils ---------- */
  const SEL = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=menuitem], [role=option], [data-cmd], [data-pe], [title]';
  const EXCLU = '#sheet, #editor, .pe-page, #plTip, [contenteditable=true], .pe-pages-layer, canvas';
  const KBD_RE = /\s*\(([^()]*(?:Ctrl|Alt|Maj|Shift|F\d+|Échap|Entrée|Suppr|Tab|Espace)[^()]*)\)\s*$/;

  function labelOf(el) {
    let t = el.getAttribute('data-tip-title') || el.getAttribute('title') || el.getAttribute('aria-label');
    if (!t && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) {
      t = el.getAttribute('placeholder');
      if (!t && el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) t = l.textContent; }
      if (!t && el.closest('label')) t = el.closest('label').textContent;
      if (!t) { const p = el.closest('.fld, .row, .grp, div'); const l = p && p.querySelector('label'); if (l) t = l.textContent; }
      if (!t && el.type === 'range') t = 'Curseur';
      if (!t && el.type === 'checkbox') t = 'Option';
    }
    if (!t) { const b = el.querySelector && el.querySelector(':scope > b, :scope > strong, :scope > h3, :scope > h4, :scope > .bs-title'); if (b && (b.textContent || '').trim()) t = b.textContent; }
    if (!t && el.childNodes.length > 1) { t = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').trim(); }
    if (!t) t = el.textContent;
    if (t && norm(t) === '' && el.previousElementSibling) { const pl = labelOf(el.previousElementSibling); if (pl) t = pl + ' — options'; }
    if (!t && el.getAttribute('alt')) t = el.getAttribute('alt');
    if (!t) { const i = el.querySelector && el.querySelector('[title],[aria-label]'); if (i) t = i.getAttribute('title') || i.getAttribute('aria-label'); }
    return (t || '').replace(/\s+/g, ' ').trim();
  }
  function lookup(el, label) {
    const n0 = norm(label), pdf = !!el.closest('#pdfEd'), bs = !!el.closest('.bs-side');
    const role = el.getAttribute('role') === 'tab' || /\b(tab|pe-tab)\b/.test(el.className || '');
    if (role && pdf && T['pdf:tab:' + n0]) return T['pdf:tab:' + n0];
    if (role && T['tab:' + n0]) return T['tab:' + n0];
    if (bs && T['bs:' + n0]) return T['bs:' + n0];
    if (pdf) {
      for (const i of [el.dataset.id, el.dataset.cmd, el.dataset.pe, el.id, el.dataset.peId]) if (i && T['pdf:' + String(i).toLowerCase()]) return T['pdf:' + String(i).toLowerCase()];
      if (T['pdf:' + n0]) return T['pdf:' + n0];
    }
    const ids = [el.dataset && el.dataset.cmd, el.dataset && el.dataset.pe, el.dataset && el.dataset.id, el.dataset && el.dataset.peId, el.id];
    for (const i of ids) { if (i && T[String(i).toLowerCase()]) return T[String(i).toLowerCase()]; }
    const n = norm(label);
    if (T[n]) return T[n];
    const avant = n.split(' : ')[0].split(' — ')[0];
    if (avant && T[avant]) return T[avant];
    for (const [re, d] of RX) if (re.test(label)) return [d];
    const menu = el.closest && el.closest('.menu[data-name]');
    if (menu && el.classList.contains('mi')) {
      if (menu.dataset.name === 'fonts') { const m = label.split(' · '); return [m[1] ? 'Applique cette police au texte sélectionné (' + m[1] + ').' : 'Applique cette police au texte sélectionné.', '', m[0]]; }
      return ['Choisit l’option « ' + label + ' ».'];
    }
    return null;
  }
  function kbdOf(el, label) {
    const m = KBD_RE.exec(label); if (m) return m[1];
    const id = el.dataset && (el.dataset.cmd || el.dataset.id || el.dataset.pe);
    if (id) {
      if (typeof CMD !== 'undefined' && CMD[id] && CMD[id].kbd) return CMD[id].kbd;
      if (typeof PdfEd !== 'undefined' && PdfEd.getCommand) { const c = PdfEd.getCommand(id); if (c && c.kbd) return c.kbd; }
    }
    return '';
  }
  function describe(el) {
    let raw = labelOf(el);
    const kbdInTitle = KBD_RE.exec(raw);
    let label = raw.replace(KBD_RE, '').trim();
    if (el.type === 'range' || el.type === 'checkbox' || el.tagName === 'INPUT' && !label) label = label || 'Champ';
    if (!label) return null;
    const hit = lookup(el, label);
    const kbd = (hit && hit[1]) || kbdOf(el, raw);
    let desc = hit ? hit[0] : '';
    if (hit && hit[2]) label = hit[2];
    if (!hit) { const sp = el.querySelector && el.querySelector('.bs-desc, small, .desc'); if (sp && sp.textContent.trim() && sp.textContent.trim().length < 140) { desc = sp.textContent.trim(); return { label, desc, kbd, auto: false }; } }
    return { label, desc, kbd, auto: !hit };
  }

  const done = new WeakMap();
  function equip(el) {
    if (!el || el.nodeType !== 1 || el.closest(EXCLU)) return;
    const hadTitle = el.hasAttribute('title');
    if (el.hasAttribute('data-tip') && !hadTitle && done.has(el)) {
      const sig0 = done.get(el); if (sig0 === (el.getAttribute('aria-label') || '') + '|' + el.textContent.length) return;
    }
    const d = describe(el);
    if (!d) { if (hadTitle) el.removeAttribute('title'); return; }
    el.setAttribute('data-tip-title', d.label);
    el.setAttribute('data-tip', d.desc || d.label);
    el.setAttribute('data-tip-src', d.auto ? 'auto' : 'table');
    if (d.kbd) el.setAttribute('data-tip-kbd', d.kbd); else el.removeAttribute('data-tip-kbd');
    if (hadTitle) el.removeAttribute('title');
    if (!el.getAttribute('aria-label') && !(el.textContent || '').trim() && !el.hasAttribute('aria-labelledby')) el.setAttribute('aria-label', d.label);
    done.set(el, (el.getAttribute('aria-label') || '') + '|' + el.textContent.length);
  }
  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches(SEL)) equip(root);
    root.querySelectorAll && root.querySelectorAll(SEL).forEach(equip);
  }

  /* ---------- Affichage ---------- */
  let tip, tdesc, ttitle, tkbd, arrow, current = null, timer = null, hideT = null, suppressUntil = 0, longT = null, startXY = null;
  const reduit = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function build() {
    tip = document.createElement('div'); tip.id = 'plTip'; tip.setAttribute('role', 'tooltip');
    const head = document.createElement('div'); head.className = 'tt-head';
    ttitle = document.createElement('span'); ttitle.className = 'tt-title';
    tkbd = document.createElement('kbd'); tkbd.className = 'tt-kbd';
    head.append(ttitle, tkbd);
    tdesc = document.createElement('div'); tdesc.className = 'tt-desc';
    arrow = document.createElement('i'); arrow.className = 'tt-arrow';
    tip.append(head, tdesc, arrow); document.body.append(tip);
  }
  function show(el) {
    if (!el || !el.isConnected) return;
    equip(el);
    const t = el.getAttribute('data-tip'); if (!t) return;
    if (!tip) build();
    const title = el.getAttribute('data-tip-title') || '';
    ttitle.textContent = title;
    tdesc.textContent = t === title ? '' : t; tdesc.style.display = t === title ? 'none' : '';
    const k = el.getAttribute('data-tip-kbd'); tkbd.textContent = k || ''; tkbd.style.display = k ? '' : 'none';
    current = el; el.setAttribute('aria-describedby', 'plTip');
    tip.classList.remove('on'); tip.style.left = '0px'; tip.style.top = '0px';
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, m = 8, gap = 10;
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    let side = 'bottom', y = r.bottom + gap;
    if (y + h > vh - m && r.top - gap - h >= m) { side = 'top'; y = r.top - gap - h; }
    y = Math.max(m, Math.min(y, vh - h - m));
    let x = r.left + r.width / 2 - w / 2; x = Math.max(m, Math.min(x, vw - w - m));
    const ax = Math.max(14, Math.min(w - 14, r.left + r.width / 2 - x));
    tip.dataset.side = side; tip.style.setProperty('--ax', ax + 'px');
    tip.style.left = Math.round(x) + 'px'; tip.style.top = Math.round(y) + 'px';
    if (reduit()) tip.classList.add('on'); else requestAnimationFrame(() => tip && current === el && tip.classList.add('on'));
  }
  function hide() {
    clearTimeout(timer); timer = null; clearTimeout(hideT);
    if (current) { current.removeAttribute('aria-describedby'); current = null; }
    if (tip) tip.classList.remove('on');
  }
  const cible = e => { const t = e.target; return t && t.closest ? t.closest('[data-tip]') : null; };

  function init() {
    scan(document.body);
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(n => { if (n.nodeType === 1) scan(n); });
        else if (m.type === 'attributes') {
          const el = m.target;
          if (m.attributeName === 'title') { if (el.hasAttribute('title')) equip(el); }
          else if (m.attributeName === 'aria-label' && !el.closest('#plTip')) { if (el.matches && el.matches(SEL)) { if (done.get(el) !== undefined && done.get(el).split('|')[0] === (el.getAttribute('aria-label') || '')) continue; equip(el); } }
        }
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['title', 'aria-label'] });

    document.addEventListener('pointerover', e => {
      if (e.pointerType === 'touch') return;
      const c = cible(e); if (!c || c === current) return;
      hide(); timer = setTimeout(() => show(c), 400);
    }, true);
    document.addEventListener('pointerout', e => {
      if (e.pointerType === 'touch') return;
      const c = cible(e); if (!c) return;
      if (e.relatedTarget && c.contains(e.relatedTarget)) return;
      hide();
    }, true);
    document.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') { hide(); return; }
      hide(); clearTimeout(longT);
      const c = cible(e); if (!c) return;
      startXY = [e.clientX, e.clientY];
      longT = setTimeout(() => { suppressUntil = Date.now() + 900; show(c); hideT = setTimeout(hide, 3500); }, 500);
    }, true);
    const annule = () => { clearTimeout(longT); };
    document.addEventListener('pointermove', e => { if (startXY && Math.hypot(e.clientX - startXY[0], e.clientY - startXY[1]) > 10) annule(); }, true);
    document.addEventListener('pointerup', annule, true);
    document.addEventListener('pointercancel', annule, true);
    document.addEventListener('contextmenu', e => { if (cible(e) && (e.pointerType === 'touch' || Date.now() < suppressUntil || longT)) e.preventDefault(); }, true);
    document.addEventListener('click', e => { hide(); if (Date.now() < suppressUntil) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); suppressUntil = 0; } }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); else if (current && e.key !== 'Shift' && e.key !== 'Tab') hide(); }, true);
    document.addEventListener('focusin', e => {
      const c = cible(e); if (!c) return;
      let vis = false; try { vis = c.matches(':focus-visible'); } catch { vis = true; }
      if (!vis) return;
      hide(); timer = setTimeout(() => show(c), 400);
    }, true);
    document.addEventListener('focusout', hide, true);
    const siAffiche = () => { if (tip && tip.classList.contains('on')) hide(); };
    window.addEventListener('scroll', siAffiche, true); window.addEventListener('resize', siAffiche);
    document.addEventListener('wheel', siAffiche, { passive: true, capture: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  return { SEL, EXCLU, scan, equip, show, hide, describe, table: T };
})();
