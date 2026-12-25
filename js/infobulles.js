/* =====================================================================
   Plume — info-bulles
   Une seule info-bulle pour toute l'interface : au survol de la souris
   (≈ 400 ms), au focus clavier et par appui long sur écran tactile.
   Elle explique l'action en une phrase, avec le raccourci clavier.
   Les textes sont centralisés ici (par commande, par identifiant…) ;
   les éléments créés plus tard (menus, éditeur PDF, dialogues) sont
   couverts automatiquement : le texte est cherché au moment du survol.
   Le « title » natif est retiré au premier survol (pas de doublon).
   ===================================================================== */
'use strict';

/* ---------- Textes : liens de l’écran « À propos » (par adresse) ---------- */
const TIPS_LINK = [
  ['https://asblpixels.be', 'Ouvre le site officiel de Pixel’s ASBL.'],
  ['asblpixels.github.io/Plume', 'Ouvre Plume Online : Plume dans le navigateur, sans installation.'],
  ['/blob/main/LICENSE', 'Ouvre le texte complet de la licence MIT de Plume.'],
  ['github.com/asblPixels/Plume', 'Ouvre la page du projet : code source, publications et signalement des problèmes.'],
  ['mentions-legales', 'Ouvre les mentions légales : éditeur, données personnelles et conditions d’utilisation.'],
  ['licence-et-credits', 'Ouvre la liste des logiciels et polices utilisés par Plume, avec leurs licences.']
];

/* ---------- Textes : commandes du ruban (CMD) ---------- */
const TIPS_CMD = {
  undo: 'Annule la dernière modification.',
  redo: 'Refait la modification que vous venez d’annuler.',
  save: 'Enregistre le document sur votre appareil (même fichier s’il a déjà été enregistré).',
  saveAs: 'Enregistre une copie du document sous un autre nom ou un autre format.',
  new: 'Crée un nouveau document vierge.',
  open: 'Ouvre un document de votre ordinateur, d’une clé USB ou du téléphone.',
  quit: 'Ferme Plume ; il vous propose d’abord d’enregistrer vos modifications.',
  print: 'Imprime le document.',
  exportPdf: 'Crée un fichier PDF du document, prêt à envoyer ou à imprimer.',
  send: 'Crée un PDF bien nommé (titre et date), prêt à joindre à un e-mail ou à partager.',
  translateDoc: 'Traduit le document en français, néerlandais, anglais ou allemand dans une copie à part. L’original n’est pas modifié et le texte n’est pas envoyé sur Internet.',
  grammar: 'Relit le document : fautes courantes de grammaire et de typographie, avec une explication pour chacune.',
  history: 'Montre les étapes de votre travail : choisissez un moment pour y revenir.',
  paste: 'Colle le contenu copié à l’endroit du curseur.',
  cut: 'Retire le texte sélectionné et le garde pour le coller ailleurs.',
  copy: 'Copie le texte sélectionné pour le coller ailleurs.',
  painter: 'Copie la mise en forme du texte sélectionné, puis l’applique au texte que vous sélectionnez ensuite.',
  bold: 'Met le texte sélectionné en gras.',
  italic: 'Met le texte sélectionné en italique.',
  underline: 'Souligne le texte sélectionné.',
  strike: 'Barre le texte sélectionné d’un trait.',
  sub: 'Écrit le texte en petit, sous la ligne (ex. : H₂O).',
  sup: 'Écrit le texte en petit, au-dessus de la ligne (ex. : 1ᵉʳ).',
  grow: 'Agrandit un peu le texte sélectionné.',
  shrink: 'Réduit un peu le texte sélectionné.',
  clear: 'Retire gras, couleurs, tailles… et remet le texte sélectionné en style normal.',
  color: 'Change la couleur du texte sélectionné (dernière couleur utilisée).',
  highlight: 'Surligne le texte sélectionné, comme avec un fluo.',
  bullets: 'Transforme les paragraphes en liste à puces.',
  numbers: 'Transforme les paragraphes en liste numérotée (1, 2, 3…).',
  indent: 'Décale le paragraphe vers la droite.',
  outdent: 'Rapproche le paragraphe de la marge de gauche.',
  left: 'Aligne le paragraphe sur la marge de gauche.',
  center: 'Centre le paragraphe sur la page.',
  right: 'Aligne le paragraphe sur la marge de droite.',
  justify: 'Aligne le texte sur les deux marges, pour des bords bien droits.',
  marks: 'Affiche ou masque les marques invisibles : fins de paragraphe, espaces, tabulations.',
  find: 'Cherche un mot ou une phrase dans le document.',
  replace: 'Cherche un mot et le remplace par un autre.',
  selectAll: 'Sélectionne tout le texte du document.',
  fontDlg: 'Ouvre toutes les options de police : couleur, attributs, aperçu.',
  paraDlg: 'Ouvre toutes les options de paragraphe : retraits, espacements, interligne.',
  cover: 'Ajoute une page de garde au début du document.',
  blankPage: 'Ajoute une page blanche à l’endroit du curseur.',
  pageBreak: 'Continue le texte au début de la page suivante.',
  table: 'Insère un tableau : choisissez le nombre de lignes et de colonnes.',
  image: 'Insère une image de votre appareil dans le document.',
  link: 'Crée un lien vers une page web, une adresse e-mail ou un signet.',
  bookmark: 'Marque cet endroit du document pour pouvoir y faire un lien.',
  textbox: 'Insère un cadre dans lequel vous pouvez écrire.',
  hr: 'Insère une ligne horizontale de séparation.',
  header: 'Écrit un texte répété en haut de chaque page.',
  footer: 'Écrit un texte répété en bas de chaque page.',
  pageNum: 'Numérote automatiquement les pages.',
  date: 'Insère la date ou l’heure du jour.',
  symbol: 'Insère un symbole qui n’est pas sur le clavier (€, ©, →…).',
  chart: 'Insère un graphique à partir d’un petit tableau de données.',
  equation: 'Insère une formule mathématique.',
  docFont: 'Change la police de tout le document.',
  docSpacing: 'Change l’espacement entre les lignes et les paragraphes de tout le document.',
  docHeading: 'Change la couleur de tous les titres du document.',
  pageDark: 'Affiche la page en sombre pour reposer les yeux (l’impression ne change pas).',
  margins: 'Choisit la largeur des marges autour du texte.',
  orientation: 'Met la page en hauteur (portrait) ou en largeur (paysage).',
  size: 'Choisit le format du papier (A4, A5, Lettre…).',
  pageSetup: 'Ouvre toutes les options de mise en page : marges, papier, colonnes.',
  columns: 'Répartit le texte sur plusieurs colonnes, comme un journal.',
  breaks: 'Insère un saut de page, de colonne ou de section.',
  colBreak: 'Continue le texte en haut de la colonne suivante.',
  sectNext: 'Commence une nouvelle section sur une nouvelle page.',
  sectCont: 'Commence une nouvelle section sur la même page.',
  sectEven: 'Commence une nouvelle section sur la prochaine page paire.',
  sectOdd: 'Commence une nouvelle section sur la prochaine page impaire.',
  toc: 'Crée la table des matières à partir des titres du document.',
  footnote: 'Ajoute une note numérotée en bas de la page.',
  spell: 'Active ou désactive le soulignement des fautes d’orthographe.',
  language: 'Choisit la langue utilisée pour vérifier l’orthographe.',
  wordCount: 'Compte les mots, les caractères et les pages.',
  speak: 'Lit le texte à voix haute (cliquez à nouveau pour arrêter).',
  comment: 'Ajoute un commentaire sur le texte sélectionné.',
  showComments: 'Affiche la liste des commentaires sur le côté.',
  delComments: 'Supprime tous les commentaires du document.',
  prevComment: 'Va au commentaire précédent.',
  nextComment: 'Va au commentaire suivant.',
  printMarkup: 'Choisit d’imprimer, ou non, les commentaires et les modifications suivies.',
  acceptCur: 'Garde la modification sélectionnée et passe à la suivante.',
  rejectCur: 'Annule la modification sélectionnée et passe à la suivante.',
  prevRev: 'Va à la modification suivie précédente.',
  nextRev: 'Va à la modification suivie suivante.',
  revView: 'Choisit comment afficher les modifications suivies.',
  acceptBtn: 'Garde la modification suivie (ou toutes, depuis la liste).',
  rejectBtn: 'Annule la modification suivie (ou toutes, depuis la liste).',
  userName: 'Indique votre nom, affiché sur vos commentaires et vos modifications.',
  acceptAll: 'Garde toutes les modifications suivies du document.',
  rejectAll: 'Annule toutes les modifications suivies du document.',
  track: 'Garde une trace de chaque modification, pour la relire ensuite.',
  protect: 'Passe le document en lecture seule pour éviter les modifications.',
  autocorrect: 'Corrige en tapant : guillemets « », apostrophe ’ et espaces avant : ; ! ?.',
  dictate: 'Écrit ce que vous dites au micro.',
  addFont: 'Ajoute une police (.ttf, .otf, .woff) depuis votre appareil.',
  myFonts: 'Affiche et gère les polices que vous avez ajoutées.',
  caption: 'Ajoute une légende numérotée sous une image ou un tableau.',
  watermark: 'Écrit un texte en transparence sur chaque page (ex. : BROUILLON).',
  mergeRecipients: 'Choisit la liste des destinataires (fichier CSV ou tableur enregistré en CSV). Les champs tapés dans le texte, comme {Nom}, sont reconnus.',
  mergeField: 'Insère un champ (nom, adresse…) remplacé pour chaque destinataire.',
  mergePreview: 'Affiche le courrier avec les données d’un vrai destinataire.',
  mergePrev: 'Affiche le destinataire précédent.',
  mergeNext: 'Affiche le destinataire suivant.',
  mergeFinish: 'Crée un courrier pour chaque destinataire : un seul document, un seul PDF ou un document Word par personne (.zip).',
  finalView: 'Masque les marques de révision pour voir le document final.',
  reading: 'Affiche le document en plein écran, pour lire sans être dérangé.',
  ruler: 'Affiche ou masque la règle au-dessus de la page.',
  nav: 'Affiche le plan du document, la recherche et les commentaires.',
  zoom100: 'Affiche la page à sa taille réelle.',
  onePage: 'Ajuste le zoom pour voir une page entière.',
  pageWidth: 'Ajuste le zoom à la largeur de la page.',
  dark: 'Passe l’interface en sombre ou en clair.',
  fullscreen: 'Utilise tout l’écran pour Plume (F11 pour revenir).',
  rowAbove: 'Ajoute une ligne au-dessus de la cellule actuelle.',
  rowBelow: 'Ajoute une ligne en dessous de la cellule actuelle.',
  colLeft: 'Ajoute une colonne à gauche de la cellule actuelle.',
  colRight: 'Ajoute une colonne à droite de la cellule actuelle.',
  delRow: 'Supprime la ligne du tableau où se trouve le curseur.',
  delCol: 'Supprime la colonne du tableau où se trouve le curseur.',
  delTable: 'Supprime tout le tableau.',
  merge: 'Réunit la cellule actuelle et celle de droite en une seule.',
  split: 'Sépare une cellule fusionnée en plusieurs cellules.',
  tBorders: 'Affiche ou masque les bordures du tableau.',
  tHeader: 'Répète cette ligne en haut du tableau sur chaque page.',
  distribute: 'Donne la même largeur à toutes les colonnes.',
  shade: 'Colore le fond de la cellule actuelle.',
  guide: 'Montre en quelques étapes comment utiliser Plume.',
  shortcuts: 'Affiche la liste des raccourcis clavier.',
  compare: 'Compare deux versions d’un document (Word, OpenDocument, PDF ou texte) : ajouts surlignés en vert, suppressions en rouge ; rapport en HTML ou en PDF.',
  penseBete: 'Repère les dates limites du document et les garde dans une liste sur cet appareil ; Plume vous les rappelle au démarrage. Sans compte, rien n’est envoyé.',
  explain: 'Résume le courrier en langage clair : qui écrit, ce qu’on vous demande, dates limites et montants. Calculé sur l’appareil, rien n’est envoyé.',
  readingRuler: 'Une bande claire suit la ligne que vous lisez, le reste de la page est voilé : on ne perd plus sa ligne.',
  lectureFacile: 'Police adaptée à la dyslexie, espacement, syllabes colorées, règle de lecture : à l’écran seulement, le fichier ne change pas.',
  syllabes: 'Colore une syllabe sur deux (bleu, rouge) pour aider à déchiffrer les mots. Affichage seulement.',
  visite: 'Présente Plume en quatre étapes, à l’écran : Fichier, le ruban, la recherche et l’aide.',
  nouveautes: 'Affiche ce qui a changé dans cette version de Plume.',
  pix: 'Assistant Pixel : quelques réglages conseillés, expliqués simplement. Vous pouvez le fermer à tout moment.',
  about: 'Affiche la version de Plume, ses auteurs et ses licences.',
  'style:p': 'Remet le paragraphe en texte normal.',
  'style:h1': 'Fait de ce paragraphe un titre principal (il apparaît dans la table des matières).',
  'style:h2': 'Fait de ce paragraphe un sous-titre de niveau 2.',
  'style:h3': 'Fait de ce paragraphe un sous-titre de niveau 3.',
  'style:h1.title': 'Met ce paragraphe en grand titre du document.',
  'style:p.subtitle': 'Met ce paragraphe en sous-titre, sous le titre du document.',
  'style:blockquote': 'Présente ce paragraphe comme une citation.',
  'style:pre': 'Présente ce paragraphe comme du code informatique.',
  formPdf: 'Transforme ce document en PDF à remplir : ajoutez-y des cases de texte, des cases à cocher, des listes et un emplacement de signature.'
};

/* ---------- Textes : éléments fixes (par identifiant) ---------- */
const TIPS_ID = {
  docTitle: ['Nom du document', 'Cliquez pour renommer le document ; ce nom sert aussi de nom de fichier.'],
  cmdSearch: ['Que voulez-vous faire ?', 'Tapez un mot (« réduire », « signer », « Word », « tableau »…) : Plume trouve l’action ; Entrée la lance.', 'Alt+Q'],
  themeBtn: ['Thème clair / sombre', 'Passe l’interface en sombre ou en clair.'],
  quitBtn: ['Quitter Plume', 'Ferme Plume ; il vous propose d’abord d’enregistrer vos modifications.', 'Ctrl+Q'],
  ribbonToggle: ['Réduire le ruban', 'Masque ou affiche le ruban pour gagner de la place.', 'Ctrl+F1'],
  fontFamily: ['Police', 'Choisit la police du texte sélectionné.'],
  fontSize: ['Taille de police', 'Tapez une taille en points (ex. : 12) puis Entrée, ou choisissez dans la liste.'],
  sbPage: ['Atteindre une page', 'Indique la page du curseur ; cliquez pour aller à une autre page.'],
  sbWords: ['Statistiques', 'Nombre de mots du document ; cliquez pour plus de détails.'],
  sbLang: ['Langue de vérification', 'Choisit la langue utilisée pour vérifier l’orthographe.'],
  sbRead: ['Mode Lecture', 'Affiche le document en plein écran, pour lire sans être dérangé.'],
  sbPrint: ['Page', 'Revient à l’affichage normal des pages, pour écrire.'],
  zoomOut: ['Zoom arrière', 'Réduit l’affichage de la page.', 'Ctrl+molette'],
  zoomIn: ['Zoom avant', 'Agrandit l’affichage de la page.', 'Ctrl+molette'],
  zoomRange: ['Zoom', 'Faites glisser pour agrandir ou réduire l’affichage.'],
  zoomPct: ['Zoom 100 %', 'Remet l’affichage à la taille réelle.'],
  npClose: ['Fermer le volet', 'Ferme le volet de navigation.'],
  npFind: ['Rechercher dans le document', 'Tapez un mot : les résultats s’affichent ; Entrée passe au suivant.', 'Ctrl+F'],
  exitReading: ['Quitter le mode Lecture', 'Revient à l’affichage normal pour écrire.', 'Échap'],
  'pf-il': ['Retrait à gauche', 'Décale le paragraphe depuis la marge de gauche (en centimètres).'],
  'pf-ir': ['Retrait à droite', 'Décale le paragraphe depuis la marge de droite (en centimètres).'],
  'pf-sb': ['Espacement avant', 'Ajoute de l’espace au-dessus du paragraphe (en points).'],
  'pf-sa': ['Espacement après', 'Ajoute de l’espace sous le paragraphe (en points).'],
  colorBtn: null, hlBtn: null,
  peThumbsBtn: ['Miniatures', 'Affiche ou masque les miniatures des pages.'],
  pePage: ['Aller à la page', 'Indique la page affichée ; cliquez pour aller à une autre page.'],
  peZoomPct: ['Zoom 100 %', 'Affiche le PDF à sa taille réelle.']
};

/* ---------- Onglets ---------- */
const TIPS_TAB = {
  accueil: 'Mise en forme du texte : police, gras, listes, alignement, styles.',
  insertion: 'Ajoute des éléments : tableaux, images, liens, en-têtes, symboles.',
  creation: 'Apparence de tout le document : police, espacements, filigrane.',
  miseenpage: 'Marges, orientation, format du papier, colonnes et sauts.',
  references: 'Table des matières, notes de bas de page et légendes.',
  publipostage: 'Courriers en série : un document personnalisé par destinataire.',
  revision: 'Orthographe, commentaires et suivi des modifications.',
  affichage: 'Mode lecture, règle, zoom et thème.',
  aide: 'Guide de démarrage, raccourcis et informations sur Plume.',
  tcreation: 'Styles et couleurs du tableau où se trouve le curseur.',
  tableau: 'Lignes, colonnes et cellules du tableau où se trouve le curseur.'
};

/* ---------- Menus déroulants : texte selon le menu et le choix ---------- */
const TIPS_MENU = {
  fonts: l => `Applique la police « ${l.split('  ·  ')[0]} » au texte sélectionné.`,
  sizes: l => /—/.test(l) ? `Met la page au format ${l.split(' — ')[0]}.` : `Met le texte sélectionné en taille ${l} points.`,
  case: l => `Change la casse du texte sélectionné : ${l}`,
  colors: l => l === 'Automatique' ? 'Remet la couleur de texte par défaut (noir).' : 'Applique cette couleur au texte sélectionné.',
  highlights: l => l === 'Aucune couleur' ? 'Retire le surlignage du texte sélectionné.' : 'Surligne le texte sélectionné avec cette couleur.',
  shades: l => l === 'Aucune couleur' ? 'Retire la couleur de fond de la cellule.' : 'Colore le fond de la cellule avec cette couleur.',
  headingColors: l => l === 'Couleur par défaut' ? 'Remet la couleur des titres par défaut.' : 'Applique cette couleur à tous les titres.',
  bulletTypes: l => `Utilise des puces de type « ${l.replace(/^\S+\s/, '')} ».`,
  numberTypes: l => `Numérote la liste ainsi : ${l}`,
  lineSpacing: l => /^\d/.test(l) ? `Met un interligne de ${l} entre les lignes du paragraphe.` : l + '.',
  tableGrid: l => /Insérer un tableau/.test(l) ? 'Ouvre une fenêtre pour choisir le nombre exact de lignes et de colonnes.' : l,
  symbols: l => `Insère le symbole ${l} à l’endroit du curseur.`,
  revViews: l => ({ 'Marques simples': 'Signale les modifications par un simple trait dans la marge.', 'Toutes les marques': 'Montre en couleur tout ce qui a été ajouté ou supprimé.', 'Aucune marque': 'Montre le document comme si les modifications étaient acceptées.', 'Original': 'Montre le document avant les modifications.' })[l] || l,
  acceptMenu: l => /toutes/.test(l) ? 'Garde toutes les modifications suivies du document.' : 'Garde la modification sélectionnée et passe à la suivante.',
  rejectMenu: l => /toutes/.test(l) ? 'Annule toutes les modifications suivies du document.' : 'Annule la modification sélectionnée et passe à la suivante.',
  mergeFields: l => /CSV/.test(l) ? 'Choisit le fichier CSV qui contient la liste des destinataires.' : `Insère le champ ${l} : il sera remplacé pour chaque destinataire.`,
  docFonts: l => `Utilise la police « ${l} » pour tout le document.`,
  docSpacings: l => `Applique l’espacement « ${l} » à tout le document.`,
  margins: l => /personnalisées/.test(l) ? 'Ouvre une fenêtre pour régler chaque marge au millimètre.' : `Applique les marges ${l}.`,
  orient: l => l === 'Portrait' ? 'Met la page en hauteur.' : 'Met la page en largeur.',
  columns: l => /Ligne séparatrice/.test(l) ? 'Trace une ligne verticale entre les colonnes.' : /Autres/.test(l) ? 'Ouvre une fenêtre pour régler le nombre et l’espacement des colonnes.' : `Répartit le texte en colonnes : ${l.toLowerCase()}.`,
  breaks: l => ({ 'Page — Ctrl+Entrée': 'Continue le texte au début de la page suivante.', 'Colonne — Ctrl+Maj+Entrée': 'Continue le texte en haut de la colonne suivante.', 'Page suivante': 'Nouvelle section sur une nouvelle page (marges ou orientation différentes).', 'Continu': 'Nouvelle section sur la même page (ex. : passer en deux colonnes).', 'Page paire': 'Nouvelle section sur la prochaine page paire.', 'Page impaire': 'Nouvelle section sur la prochaine page impaire.' })[l] || l,
  langs: l => `Vérifie l’orthographe en ${l.toLowerCase()}.`
};

/* ---------- Écran Fichier (backstage) et accueil, par texte affiché ---------- */
const TIPS_LABEL = {
  'Retour': 'Revient au document (Échap).',
  'Accueil': 'Écran de départ : nouveau document, ouvrir un fichier, modèles.',
  'Découvrir Plume': 'Six repères simples pour apprendre à utiliser Plume.',
  'Nouveau': 'Crée un nouveau document, vierge ou à partir d’un modèle.',
  'Ouvrir': 'Ouvre un document de votre appareil ou un document récent.',
  'Informations': 'Titre, auteur et statistiques du document.',
  'Enregistrer': 'Enregistre le document sur votre appareil.',
  'Exporter / Télécharger': 'Enregistre le document dans un autre format : Word, PDF, OpenDocument…',
  'Imprimer': 'Imprime le document.',
  'Quitter Plume': 'Ferme Plume ; il vous propose d’abord d’enregistrer vos modifications.',
  'Préférences': 'Taille de l’interface, langue de vos documents et ordinateur partagé.',
  'Options': 'Préférences de Plume : habillage, taille de l’interface, langue de vos documents, enregistrement et ordinateur partagé.',
  'Enregistrer sous': 'Enregistre une copie sous un autre nom ou dans un autre format (Word, PDF, OpenDocument…).',
  'Partager': 'Crée un PDF du document, prêt à envoyer par e-mail ou à partager.',
  'Exporter': 'Enregistre le document dans un autre format : Word, PDF, OpenDocument…',
  'Récents': 'Les documents ouverts dernièrement sur cet appareil.',
  'Épinglés': 'Les documents que vous avez épinglés pour les retrouver en haut de la liste.',
  'Plus de modèles': 'Tous les modèles : lettre, CV, rapport, compte rendu…',
  'À propos': 'Version de Plume, remerciements et licences.',
  'Modifier un PDF': 'Ouvre un PDF pour l’annoter, le signer, le remplir ou corriger son texte.',
  'Document vierge': 'Commence un nouveau document sur une page blanche.',
  'Ouvrir un fichier…': 'Ouvre un document de votre ordinateur, d’une clé USB ou du téléphone.',
  'Parcourir…': 'Choisit un document sur votre appareil pour l’ouvrir.',
  'Rechercher un document récent': 'Tapez une partie du nom pour retrouver un document dans la liste.',
  'Un PDF à modifier': 'Choisit un PDF sur votre appareil pour le remplir, le signer ou l’annoter.',
  'Un papier à scanner': 'Photographie une ou plusieurs pages avec le téléphone ou la webcam et en fait un PDF.',
  'Commencer un document': 'Commence un nouveau document sur une page blanche.',
  'Tout effacer de cet appareil': 'Supprime toutes les copies de documents gardées sur cet appareil.',
  'Garder une copie de secours de mes documents sur cet appareil': 'Garde automatiquement une copie de vos documents dans Plume, sur cet appareil.',
  // dialogues
  'OK': 'Valide et ferme cette fenêtre.',
  'Annuler': 'Ferme cette fenêtre sans rien changer.',
  'Fermer': 'Ferme cette fenêtre.',
  'Valider': 'Valide votre choix.',
  'Ajouter à la liste': 'Garde ce ticket ou cette facture dans une liste sur cet appareil, pour exporter plusieurs documents dans un même fichier CSV.',
  'Exporter en CSV': 'Crée un fichier CSV (séparateur point-virgule) qui s’ouvre dans Excel ou LibreOffice.',
  'Insérer': 'Insère l’élément dans le document.',
  'Publier': 'Ajoute le commentaire au document.',
  'Enregistrer et quitter': 'Enregistre le document puis ferme Plume.',
  'Ne pas enregistrer': 'Continue sans enregistrer : les modifications seront perdues.',
  'Quitter sans enregistrer': 'Ferme Plume sans enregistrer : les modifications seront perdues.',
  'Modifier le PDF': 'Ouvre le PDF tel quel pour l’annoter, le signer ou le corriger.',
  'Convertir en document texte': 'Récupère le texte du PDF pour le retravailler comme un document Plume.',
  'Suivant': 'Va au résultat suivant.',
  'Précédent': 'Va au résultat précédent.',
  'Remplacer': 'Remplace le résultat sélectionné.',
  'Remplacer tout': 'Remplace tous les résultats du document.',
  'Atteindre': 'Va à la page indiquée.',
  'Aller': 'Va à la page indiquée.',
  'Ajouter': 'Ajoute l’élément.',
  'Supprimer': 'Supprime l’élément.',
  'Modifier': 'Modifie l’élément.',
  'Répondre': 'Répond à ce commentaire.',
  'Résoudre': 'Marque ce commentaire comme traité.',
  'Rouvrir': 'Rouvre ce commentaire.',
  'Supprimer le fil': 'Supprime ce commentaire et ses réponses.',
  'Titres': 'Affiche le plan du document (ses titres).',
  'Résultats': 'Affiche les résultats de la recherche.',
  'Commentaires': 'Affiche les commentaires du document.',
  'Redémarrer': 'Redémarre Plume pour installer la nouvelle version.',
  'Recharger': 'Recharge Plume pour utiliser la nouvelle version.',
  'Télécharger': 'Ouvre la page de téléchargement de la nouvelle version.',
  'Plus tard': 'Masque ce message.',
  'info@asblpixels.be': 'Écrit un e-mail à Pixel’s ASBL, l’association qui crée Plume.',
  'facebook.com/asblpixels': 'Ouvre la page Facebook de Pixel’s ASBL.',
  'Haut de page': 'Place le numéro de page en haut, à droite.',
  'Bas de page — centré': 'Place le numéro de page en bas, au centre.',
  'Bas — « Page X sur Y »': 'Écrit « Page 1 sur 3 » en bas de chaque page.',
  'Supprimer le filigrane': 'Retire le texte en transparence de toutes les pages.',
  'C’est parti !': 'Ferme le guide et commence à écrire.',
  'Ajouter…': 'Ajoute une police depuis votre appareil.',
  'Titre': 'Titre du document, enregistré dans ses propriétés.',
  'Auteur': 'Nom de l’auteur, enregistré dans le document et sur vos commentaires.',
  'Date et heure': 'Choisissez la présentation de la date à insérer.',
  'Nom d’utilisateur': 'Votre nom, affiché sur vos commentaires et vos modifications.',
  'Votre commentaire': 'Écrivez votre commentaire ; il sera attaché au texte sélectionné.',
  'Texte du filigrane': 'Texte écrit en transparence sur chaque page (ex. : BROUILLON).',
  'Étiquette': 'Type de légende : figure, tableau, équation…',
  'Texte de la légende': 'Texte écrit après le numéro de la légende.',
  'Nom du signet (sans espaces)': 'Nom de ce repère ; utilisez-le ensuite dans un lien « #nom ».',
  'Numéro de page': 'Numéro de la page à afficher.',
  'Comparer': 'Lance la comparaison des deux versions.',
  'Rapport HTML': 'Enregistre le rapport de comparaison en page web (.html), lisible dans tout navigateur.',
  'Rapport PDF': 'Ouvre le rapport dans Plume et l’enregistre en PDF.',
  'Consulter les macros': 'Affiche les macros du document et propose l’insertion après aperçu pour les macros de rédaction compatibles.',
  'Agenda et téléphone': 'Affiche vos démarches dans un calendrier du mois et les envoie vers l’agenda du téléphone (fichier .ics).',
  'Créer mon courrier': 'Met en page le courrier avec vos réponses ; vous pouvez encore le relire et le modifier.',
  'Créer et enregistrer': 'Met en page le courrier et l’enregistre aussitôt sur votre appareil.'
};

/* ---------- Éditeur PDF : commandes principales ---------- */
const TIPS_PDF = {
  close: 'Ferme le PDF et revient à Plume (il propose d’enregistrer s’il a été modifié).',
  save: 'Enregistre le PDF modifié.',
  saveAs: 'Enregistre une copie du PDF sous un autre nom.',
  print: 'Imprime le PDF.',
  undo: 'Annule la dernière modification du PDF.',
  redo: 'Refait la modification annulée.',
  find: 'Cherche un mot dans le PDF.',
  select: 'Sélectionne, déplace ou redimensionne les éléments ajoutés.',
  copy: 'Copie l’élément sélectionné.',
  paste: 'Colle l’élément copié sur la page.',
  delete: 'Supprime l’élément sélectionné.',
  props: 'Affiche les réglages de l’élément sélectionné (couleur, taille…).'
};

/* ---------- Éditeur PDF : outils des onglets (par identifiant) ---------- */
Object.assign(TIPS_PDF, {
  toWord: 'Convertit le PDF en document texte modifiable (la mise en page est simplifiée).',
  zoomOut: 'Réduit l’affichage du PDF.', zoomIn: 'Agrandit l’affichage du PDF.',
  fitW: 'Ajuste le zoom à la largeur de la page.', fitP: 'Ajuste le zoom pour voir une page entière.',
  thumbs: 'Affiche ou masque les miniatures des pages à gauche.',
  edittext: 'Double-cliquez sur un texte du PDF pour le corriger directement.', editTextA: 'Double-cliquez sur un texte du PDF pour le corriger directement.',
  selectA: 'Sélectionne, déplace ou redimensionne les éléments ajoutés.',
  text: 'Ajoute une zone de texte : cliquez sur la page puis écrivez.',
  hilite: 'Surligne du texte du PDF : sélectionnez-le avec la souris.',
  underline: 'Souligne du texte du PDF : sélectionnez-le avec la souris.',
  strike: 'Barre du texte du PDF : sélectionnez-le avec la souris.',
  squiggly: 'Souligne du texte d’une vague : sélectionnez-le avec la souris.',
  rect: 'Dessine un rectangle : glissez sur la page.', ellipse: 'Dessine un cercle ou une ellipse : glissez sur la page.',
  line: 'Trace un trait droit : glissez sur la page.', arrow: 'Trace une flèche : glissez sur la page.',
  polygon: 'Dessine une forme point par point ; double-cliquez pour terminer.', cloud: 'Entoure une zone d’un nuage (pour signaler une remarque).',
  curve: 'Trace une ligne courbe.', pen: 'Dessine à main levée.', marker: 'Surligne à main levée, comme un marqueur fluo.',
  eraser: 'Efface les dessins à main levée que vous touchez.', note: 'Ajoute une petite note (pense-bête) sur la page.',
  link: 'Crée une zone cliquable vers une page web ou une autre page du PDF.', insImage: 'Ajoute une image sur la page.',
  insSign: 'Ajoute votre signature : dessinée, tapée au clavier ou en image.', insStamp: 'Ajoute un tampon (APPROUVÉ, CONFIDENTIEL, date…).',
  markCheck: 'Ajoute une coche ✓ (pour remplir un formulaire papier).', markCross: 'Ajoute une croix ✗ (pour remplir un formulaire papier).',
  markCircle: 'Entoure une réponse d’un rond.', redactGo: 'Applique les masquages : le texte caché est supprimé définitivement du fichier.',
  whiteout: 'Recouvre une zone d’un rectangle blanc (pour effacer visuellement).', toFront: 'Place l’élément sélectionné au-dessus des autres.',
  toBack: 'Place l’élément sélectionné sous les autres.', dup: 'Copie l’élément sélectionné.', markDot: 'Ajoute un point.', redact: 'Masque définitivement une zone : le texte dessous est supprimé du fichier.',
  'pages.panel': 'Affiche les miniatures pour organiser les pages.', 'pages.rotate': 'Fait pivoter les pages sélectionnées d’un quart de tour.',
  'pages.delete': 'Supprime les pages sélectionnées.', 'pages.duplicate': 'Copie les pages sélectionnées juste après elles.',
  'pages.reverse': 'Inverse l’ordre des pages.', 'pages.blank': 'Insère une page blanche.', 'pages.insertpdf': 'Insère les pages d’un autre PDF.',
  'pages.merge': 'Réunit plusieurs PDF en un seul.', 'pages.extract': 'Enregistre les pages sélectionnées dans un nouveau PDF.',
  'pages.split': 'Découpe le PDF en plusieurs fichiers.', 'pages.crop': 'Rogne les bords des pages.', 'pages.resize': 'Change le format des pages (A4, Lettre…).',
  'pages.background': 'Ajoute une couleur ou une image de fond aux pages.', 'pages.numbers': 'Numérote les pages du PDF.',
  'pages.headfoot': 'Ajoute un en-tête ou un pied de page sur chaque page.', 'pages.watermark': 'Écrit un texte en transparence sur chaque page.',
  'pages.bookmarks': 'Crée ou modifie les signets (le sommaire cliquable du PDF).', 'pages.layout': 'Imprime plusieurs pages par feuille ou en livret.',
  'pages.flatten': 'Transforme chaque page en image (plus rien n’est modifiable).',
  'pages.rotateleft': 'Fait pivoter les pages sélectionnées d’un quart de tour vers la gauche.',
  'pages.orientation': 'Passe les pages sélectionnées de portrait en paysage, ou de paysage en portrait.',
  'forms.show': 'Affiche ou masque les champs du formulaire.', 'forms.hl': 'Colore les champs à remplir pour mieux les voir.',
  'forms.list': 'Affiche la liste de tous les champs du formulaire.', 'form-edit': 'Permet de déplacer, redimensionner ou régler les champs.',
  'form-text': 'Ajoute un champ où l’on peut écrire.', 'form-check': 'Ajoute une case à cocher.', 'form-radio': 'Ajoute un choix unique parmi plusieurs (bouton radio).',
  'form-list': 'Ajoute une liste de choix.', 'form-dropdown': 'Ajoute un menu déroulant.', 'form-button': 'Ajoute un bouton (ex. : réinitialiser le formulaire).',
  'form-sig': 'Ajoute un emplacement pour une signature.', 'form-date': 'Ajoute un champ de date.', 'forms.dup': 'Copie le champ sélectionné.',
  'forms.detect': 'Trouve automatiquement les zones à remplir d’un PDF ordinaire.', 'forms.import': 'Remplit le formulaire depuis un fichier (JSON, CSV, FDF, XFDF).',
  'forms.export': 'Enregistre les réponses du formulaire dans un fichier.', 'forms.clear': 'Vide toutes les réponses du formulaire.',
  'forms.flatten': 'Fige les réponses dans la page : le formulaire n’est plus modifiable.', 'forms.printnf': 'Imprime le PDF sans afficher les champs.',
  'po.ocr': 'Reconnaît le texte d’un document scanné pour pouvoir le rechercher et le copier.', 'po.speak': 'Lit le texte du PDF à voix haute.', 'po.pratique': 'Relève le fournisseur, la date, le total, la TVA et la communication structurée d’un ticket ou d’une facture, puis les exporte en CSV pour Excel. Rien n’est envoyé.', 'po.penseBete': 'Repère les dates limites du PDF et les garde dans votre pense-bête, rappelé au démarrage de Plume.', 'po.explain': 'Résume le courrier en langage clair : qui écrit, ce qu’on vous demande, dates limites et montants. Rien n’est envoyé.',
  'po.read': 'Affiche le PDF en plein écran pour le lire.', 'po.protect': 'Protège le PDF par un mot de passe.', 'po.unprotect': 'Retire le mot de passe du PDF.',
  'po.sanitize': 'Supprime les informations cachées (auteur, historique, scripts…).', 'po.sign': 'Ajoute une signature numérique avec certificat.',
  'po.compress': 'Réduit la taille du fichier PDF.', 'po.meta': 'Modifie le titre, l’auteur et le sujet du PDF.', 'po.pdfa': 'Prépare le PDF pour l’archivage (PDF/A).',
  'po.export': 'Enregistre le PDF en images, en texte ou en document Word.', 'po.img2pdf': 'Crée un PDF à partir de photos ou d’images.',
  'po.attach': 'Ajoute ou récupère des fichiers joints au PDF.', 'po.flatten': 'Fige les annotations dans la page.',
  'po.compare': 'Compare deux PDF et montre les différences.',
  'po.bates': 'Crée une copie du PDF avec un numéro d’ordre sur chaque page (EXH-000001, EXH-000002…), utile pour un dossier de pièces.',
  'po.impression': 'Repère ce qui peut poser problème à l’impression et donne un score indicatif. Le PDF n’est pas modifié.',
  'po.recherche-dossier': 'Cherche un mot dans plusieurs PDF à la fois et indique le fichier et la page.',
  'po.translate': 'Traduit le texte du PDF (avec reconnaissance du texte si la page est scannée) et l’exporte en texte. Le PDF n’est pas modifié.',
  'po.transfer': 'Transfère un document entre deux appareils sur le même réseau, avec QR de connexion et consentement.', 'po.accessibility': 'Repère les déclarations de langue, titre, balisage et alternatives des figures. Ce précontrôle ne certifie pas la conformité PDF/UA.', 'po.qpdf': 'Contrôle la structure interne du PDF (application pour ordinateur) et signale les erreurs qui empêchent de l’ouvrir ailleurs.', 'po.share': 'Envoie le PDF à une autre application ou à une personne.',
  'forms.verify': 'Relit le PDF tel qu’il sera enregistré et vérifie que chaque champ existe, avec le bon type.'
});
/* ---------- Éditeur PDF : boutons des panneaux et de la barre d'état (par libellé) ---------- */
const TIPS_PDF_LABEL = {
  'Tourner de 90° dans le sens horaire': 'Fait pivoter les pages sélectionnées d’un quart de tour vers la droite.',
  'Tourner de 90° dans le sens antihoraire': 'Fait pivoter les pages sélectionnées d’un quart de tour vers la gauche.',
  'Alterner l’orientation des pages sélectionnées': 'Passe les pages sélectionnées de portrait en paysage, ou de paysage en portrait.',
  'Propriétés': 'Affiche les réglages de l’élément sélectionné (couleur, épaisseur, police…).',
  'Champs de formulaire': 'Affiche le panneau des champs du formulaire.',
  'Signets': 'Affiche le sommaire cliquable (signets) du PDF.',
  'Pages': 'Affiche le panneau d’organisation des pages.',
  'Ajuster à la largeur': 'Ajuste le zoom à la largeur de la page.',
  'Page entière': 'Ajuste le zoom pour voir une page entière.',
  'Zoom arrière': 'Réduit l’affichage du PDF.', 'Zoom avant': 'Agrandit l’affichage du PDF.', 'Zoom': 'Faites glisser pour agrandir ou réduire l’affichage.',
  'Surligner': 'Colore les champs à remplir pour mieux les voir.', 'Afficher les champs': 'Affiche ou masque les champs du formulaire.',
  '+ Signet ici': 'Ajoute un signet qui mène à la page affichée.', 'À partir des titres': 'Crée les signets automatiquement à partir des titres du PDF.',
  'Tout supprimer': 'Supprime tous les signets.', 'Pivoter à droite': 'Fait pivoter les pages sélectionnées vers la droite.',
  'Pivoter à gauche': 'Fait pivoter les pages sélectionnées vers la gauche.', 'Dupliquer': 'Copie les pages sélectionnées.',
  'Tout sélectionner': 'Sélectionne toutes les pages.', 'Désélectionner': 'Désélectionne toutes les pages.',
  'Supprimer les pages': 'Supprime les pages sélectionnées.', 'Fermer la recherche': 'Ferme la barre de recherche.',
  'Rechercher': 'Tapez un mot à chercher dans le PDF ; Entrée passe au résultat suivant.',
  'Monter': 'Déplace l’élément vers le haut de la liste.', 'Descendre': 'Déplace l’élément vers le bas de la liste.'
};
/* ---------- Champs des boîtes de dialogue (par identifiant) ---------- */
const TIPS_FIELD = {
  df: 'Choisit la police du texte sélectionné.', ds: 'Taille du texte en points (11 ou 12 pour un texte courant).', dc: 'Couleur du texte sélectionné.',
  db: 'Met le texte en gras.', di: 'Met le texte en italique.', du: 'Souligne le texte.', dst: 'Barre le texte d’un trait.', dsup: 'Écrit le texte en exposant (au-dessus de la ligne).',
  dsub: 'Écrit le texte en indice (sous la ligne).', dcaps: 'Affiche le texte en MAJUSCULES.', dsc: 'Affiche le texte en petites majuscules.',
  pa: 'Alignement du paragraphe : gauche, centré, droite ou justifié.', pl: 'Décalage du paragraphe depuis la marge de gauche, en centimètres.',
  pr: 'Décalage du paragraphe depuis la marge de droite, en centimètres.', pf: 'Décalage de la première ligne ; une valeur négative crée un retrait suspendu.',
  pb: 'Espace au-dessus du paragraphe, en points.', pa2: 'Espace sous le paragraphe, en points.', plh: 'Espace entre les lignes : 1 = simple, 1,5 = une ligne et demie, 2 = double.',
  mt: 'Marge du haut de la page, en centimètres.', mb: 'Marge du bas de la page, en centimètres.', ml: 'Marge de gauche, en centimètres.', mr: 'Marge de droite, en centimètres.',
  mh: 'Distance entre le haut de la feuille et l’en-tête.', mf: 'Distance entre le bas de la feuille et le pied de page.', pw: 'Largeur du papier, en centimètres.', ph: 'Hauteur du papier, en centimètres.',
  ncol: 'Nombre de colonnes de texte sur la page.', scol: 'Espace entre les colonnes, en centimètres.', sepcol: 'Trace une ligne verticale entre les colonnes.',
  applyTo: 'Applique les réglages à cette section seulement ou à tout le document.',
  tc: 'Nombre de colonnes du tableau.', tr: 'Nombre de lignes du tableau.', lkText: 'Texte cliquable affiché dans le document.', lkUrl: 'Adresse du lien : site web, e-mail ou #signet.',
  rf: 'Mot ou phrase à chercher.', rr: 'Texte qui remplacera chaque résultat.', rc: 'Ne trouve que les mots écrits avec les mêmes majuscules.', rw: 'Ne trouve que le mot entier (pas à l’intérieur d’un autre mot).'
};

/* ---------- Composant ---------- */
const Tips = {
  DELAY: 400,
  LONG_PRESS: 500,
  SEL: 'button, a[href], input:not([type=hidden]), select, textarea, summary, label.bs-privacy, [role=button], [role=tab], [role=checkbox], [role=menuitem], [role=option], [role=slider], [tabindex]:not([tabindex="-1"])',
  // zones de contenu (le document, les pages PDF) : pas d'info-bulle sur le texte lui-même
  SKIP: '#editor, .hf, #pagesLayer, .pe-pages, .pe-scroll, #fileInput, .np-tpl, #toast',
  box: null, target: null, timer: null, warmUntil: 0,

  init() {
    if (this.box) return;
    this.box = el('div', { id: 'plTip', class: 'pl-tip', role: 'tooltip', 'aria-hidden': 'true' });
    document.body.append(this.box);
    const d = document;
    d.addEventListener('pointerover', e => this.onOver(e), true);
    d.addEventListener('pointerout', e => this.onOut(e), true);
    d.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') this.hide(); }, true);
    d.addEventListener('focusin', e => this.onFocus(e), true);
    d.addEventListener('focusout', () => this.hide(), true);
    d.addEventListener('keydown', e => { if (e.key !== 'Tab' && e.key !== 'Shift') this.hide(); }, true);
    d.addEventListener('scroll', () => this.hide(), true);
    addEventListener('resize', () => this.hide());
    addEventListener('blur', () => this.hide());
    // écran tactile : appui long
    d.addEventListener('touchstart', e => this.onTouchStart(e), { capture: true, passive: true });
    d.addEventListener('touchmove', e => this.onTouchMove(e), { capture: true, passive: true });
    d.addEventListener('touchend', e => this.onTouchEnd(e), { capture: true, passive: false });
    d.addEventListener('touchcancel', () => clearTimeout(this._lp), true);
    d.addEventListener('contextmenu', e => { if (this._lpShown && this.find(e.target)) e.preventDefault(); }, true);
    d.addEventListener('click', e => {
      // le clic qui suit un appui long n'exécute pas l'action (on voulait juste lire l'aide)
      if (this._eatClick && Date.now() - this._eatClick < 800) { e.preventDefault(); e.stopPropagation(); this._eatClick = 0; }
    }, true);
  },

  /** Élément interactif concerné par l'événement (ou null) */
  find(node) {
    const t = node && node.nodeType === 1 ? node : node && node.parentElement;
    const e = t && t.closest ? t.closest(this.SEL) : null;
    if (!e || e.closest(this.SKIP) || e.closest('#plTip')) return null;
    if (e.matches('input[type=file]')) return null;
    // case à cocher dans une étiquette cliquable : l'aide porte sur l'étiquette entière
    const lab = e.matches('input') && e.parentElement && e.parentElement.closest('label');
    if (lab && lab.matches(this.SEL)) return lab;
    return e;
  },
  /** Retire le title natif (doublon) en gardant un nom accessible */
  adopt(e) {
    const t = e.getAttribute('title');
    if (t == null) return;
    if (!e.dataset.tipSrc) e.dataset.tipSrc = t;
    e.removeAttribute('title');
    if (!e.getAttribute('aria-label') && !this.visibleText(e)) e.setAttribute('aria-label', t);
  },
  visibleText(e) {
    if (e.matches('input,select,textarea')) return '';
    return (e.innerText || e.textContent || '').replace(/[▾▸×]/g, '').replace(/\s+/g, ' ').trim();
  },
  labelOf(e) {
    if (e.getAttribute('aria-label')) return e.getAttribute('aria-label');
    if (e.dataset.tipSrc) return e.dataset.tipSrc;
    if (e.getAttribute('title')) return e.getAttribute('title');
    if (e.id) { const l = document.querySelector(`label[for="${CSS.escape(e.id)}"]`); if (l) return l.textContent.trim(); }
    const lab = e.closest('label'); if (lab && lab !== e) return lab.textContent.replace(/\s+/g, ' ').trim();
    const fld = e.closest('.fld'); if (fld && fld.querySelector('label')) return fld.querySelector('label').textContent.trim();
    if (e.placeholder) return e.placeholder;
    const t = this.visibleText(e).slice(0, 80);
    if (t) return t;
    const row = e.closest('tr'); if (row && row.cells && row.cells[0] && !row.cells[0].contains(e)) return row.cells[0].textContent.trim();
    const dlg = e.closest('.dlg'); if (dlg && dlg.querySelector('.dlg-h')) return dlg.querySelector('.dlg-h').firstChild.textContent.trim();
    return '';
  },
  /** Texte de l'info-bulle : { title, desc, kbd, src } (src = origine du texte) */
  resolve(e) {
    const ds = e.dataset;
    const cmdOf = id => (typeof CMD !== 'undefined' && CMD[id]) || null;
    const vis0 = () => this.visibleText(e);
    const out = (title, desc, kbd, src) => ({ title: title || '', desc: desc || '', kbd: kbd || '', src });
    if (ds.tip) return out(ds.tipTitle || this.labelOf(e), ds.tip, ds.tipKbd, 'data-tip');
    // commandes du ruban, de la barre d'accès rapide, de la mini barre
    if (ds.cmd && cmdOf(ds.cmd)) {
      const c = cmdOf(ds.cmd);
      if (TIPS_CMD[c.id]) return out(c.label, TIPS_CMD[c.id], c.kbd, 'cmd');
    }
    // flèche d'un bouton partagé (couleur, puces…)
    if (e.matches('.split > .arrow')) {
      const c = cmdOf(e.previousElementSibling && e.previousElementSibling.dataset.cmd);
      if (c) return out(c.label + ' — options', `Ouvre la liste des choix pour « ${c.label.toLowerCase()} ».`, '', 'cmd');
    }
    if (e.matches('#fontSize + .arrow')) return out('Tailles de police', 'Choisit une taille dans la liste.', '', 'id');
    if (e.matches('.launcher')) {
      const c = cmdOf(e.dataset.cmdLauncher);
      const lab = c ? c.label : this.labelOf(e);
      return out(lab, TIPS_CMD[c && c.id] || `Ouvre toutes les options : ${lab}`, c && c.kbd, 'cmd');
    }
    if (e.id && TIPS_ID[e.id]) { const [t, d, k] = TIPS_ID[e.id]; return out(t, d, k, 'id'); }
    if (e.matches('#tabbar .tab.file')) return out('Fichier', 'Nouveau, ouvrir, enregistrer, exporter, imprimer.', '', 'tab');
    if (ds.tab && TIPS_TAB[ds.tab]) return out('Onglet ' + this.visibleText(e), TIPS_TAB[ds.tab], '', 'tab');
    if (e.matches('#styleGallery .gitem')) {
      const c = cmdOf('style:' + ds.style);
      if (c && TIPS_CMD[c.id]) return out(c.label, TIPS_CMD[c.id], c.kbd, 'cmd');
    }
    if (e.matches('.tsitem')) return out(this.visibleText(e) || 'Style de tableau', ds.ts ? 'Applique ce style (couleurs, bordures, bandes) au tableau.' : 'Retire le style du tableau (simples bordures).', '', 'class');
    if (e.matches('.rchk[data-look]')) return out(this.visibleText(e), 'Coche ou décoche cette mise en valeur dans le style du tableau.', '', 'class');
    if (e.matches('.rpanel .rbtn') && e.closest('.rgroup')) {
      const t = this.labelOf(e);
      if (/casse/i.test(t)) return out('Modifier la casse', 'Passe le texte sélectionné en MAJUSCULES, minuscules…', '', 'class');
      if (/Interligne/i.test(t)) return out('Interligne et espacement', 'Règle l’espace entre les lignes et entre les paragraphes.', '', 'class');
    }
    // menus déroulants
    const menu = e.closest('.menu[data-name]');
    if (menu) {
      const f = TIPS_MENU[menu.dataset.name] || (menu.dataset.name === 'sizes' ? TIPS_MENU.sizes : null);
      const lab = e.closest('.swatches') ? (e.dataset.tipSrc || e.getAttribute('title') || '') : this.visibleText(e).replace(/\s+\S*Ctrl\S*$/, '');
      if (e.matches('input[type=color]')) return out('Autres couleurs', 'Choisit n’importe quelle couleur dans le nuancier.', '', 'menu');
      if (f) return out(e.closest('.swatches') ? lab : '', f(lab), '', 'menu');
      if (lab) return out('', lab.endsWith('.') ? lab : lab + '.', '', 'menu');
    }
    if (e.matches('.cmd-results button, #cmdResults button')) return out('', `Lance la commande « ${this.visibleText(e).replace(/(Ctrl|Alt|F\d).*$/, '').trim()} ».`, '', 'menu');
    if (e.matches('.pref-opt')) {
      const g = e.closest('.pref-choix'), nom = g ? (window.Langue ? Langue.fr(g.getAttribute('aria-label')) : g.getAttribute('aria-label')) : '';
      const t = this.visibleText(e);
      return out(t, /Taille/.test(nom) ? `Affiche les boutons, menus et fenêtres en taille « ${t.toLowerCase()} ».`
        : /Habillage/.test(nom) ? 'Change la présentation de Plume sans modifier les documents ni les commandes.'
        : /Format/.test(nom) ? (ds.pref === 'docx+pdf' ? 'Un nouveau document est enregistré en Word (à modifier) et en PDF (à envoyer), côte à côte.' : `Un nouveau document est enregistré en ${t}.`)
        : /Dossier/.test(nom) ? `La fenêtre « Enregistrer sous » s’ouvre sur : ${t.toLowerCase()}.`
        : /Mises à jour/.test(nom) ? (ds.pref === 'manuel' ? 'Plume ne vérifie rien sans votre accord : utilisez « Mettre à jour maintenant ».' : 'Plume vérifie à chaque démarrage et prépare la nouvelle version pour le prochain lancement.')
        : `Utilise « ${t} » pour le correcteur et la reconnaissance du texte (OCR).`, '', 'label');
    }
    if (e.matches('#prefEffacer')) return out('Effacer mes traces en quittant', 'À cocher sur un ordinateur partagé : documents récents, copies de secours et nom d’auteur sont effacés quand vous quittez Plume.', '', 'label');
    if (e.matches('.rgroup-aide')) return out('Aide sur ce groupe', 'Explique chaque bouton du groupe « ' + ((e.parentNode.querySelector('.rgroup-label') || {}).textContent || '') + ' » et montre où il se trouve.', 'F1', 'label');
    if (e.matches('.aide-montrer')) return out('Montrer', 'Fait clignoter ce bouton à sa place dans le ruban.', '', 'label');
    if (e.matches('#visitePasser, #visitePrec, #visiteSuiv, #visiteGuide')) return out(this.visibleText(e), e.id === 'visitePasser' ? 'Ferme la visite ; vous la retrouverez dans l’onglet Aide.' : e.id === 'visiteGuide' ? 'Ouvre le guide complet « Bien démarrer ».' : 'Passe à l’étape ' + (e.id === 'visitePrec' ? 'précédente.' : 'suivante.'), '', 'label');
    if (e.matches('#prefEcoleActiver')) return out('Activer le mode école', 'Grands boutons, police scolaire et règle de lecture ; les réglages sont ensuite réservés à l’enseignant.', '', 'label');
    if (e.matches('#prefEcoleQuitter')) return out('Quitter le mode école', 'Rend l’accès aux réglages. Le code enseignant est demandé s’il a été choisi.', '', 'label');
    if (e.matches('#prefEcoleQuitterCode, #prefEcoleCode')) return out('Code enseignant', 'Quatre chiffres, choisis par l’enseignant à l’activation du mode école.', '', 'label');
    if (e.matches('#prefMajMaintenant')) return out('Mettre à jour maintenant', 'Vérifie tout de suite s’il existe une nouvelle version de Plume et la prépare.', '', 'label');
    if (e.matches('#prefEffacerMaintenant')) return out('Effacer maintenant', 'Efface tout de suite les documents récents, les copies de secours et le nom d’auteur gardés sur cet appareil.', '', 'label');
    if (e.matches('.about a[href]')) {
      const href = e.getAttribute('href') || '', l = TIPS_LINK.find(([k]) => href.includes(k));
      if (l) return out(this.visibleText(e), l[1], '', 'label');
    }
    if (e.matches('.pg-card')) return out(this.labelOf(e).split('.')[0], 'Cliquez pour sélectionner cette page (Ctrl ou Maj pour en choisir plusieurs) ; glissez-la pour changer l’ordre des pages.', '', 'pdf');
    // éditeur PDF
    if (e.matches('.pe-rb, .pe-tb')) {
      const id = (ds.id || ds.pe || '').replace(/^.*\./, '');
      const lab = this.labelOf(e);
      if (TIPS_PDF[ds.id] || TIPS_PDF[id]) return out(lab, TIPS_PDF[ds.id] || TIPS_PDF[id], '', 'pdf');
      if (ds.tipDesc) return out(lab, ds.tipDesc, '', 'pdf');
    }
    if (e.closest('#peRoot, .pe-root, .pe-dock, .pe-status, .pe-side, .pe-panel') || e.matches('.pe-dk, .pf-b')) {
      const raw = this.labelOf(e), lab = raw.replace(/\s*\((Ctrl[^)]*)\)\s*$/, '');
      if (TIPS_PDF_LABEL[lab]) return out(lab, TIPS_PDF_LABEL[lab], (raw.match(/\((Ctrl[^)]*)\)/) || [])[1], 'pdf');
    }
    if (e.id && TIPS_FIELD[e.id]) return out(this.labelOf(e), TIPS_FIELD[e.id], '', 'field');
    if (e.matches('.pe-tab')) return out('Onglet ' + this.visibleText(e), `Affiche les outils « ${this.visibleText(e)} » de l’éditeur PDF.`, '', 'tab');
    if (e.matches('.pe-th')) return out(this.labelOf(e), 'Affiche cette page ; glissez la miniature pour réorganiser les pages.', '', 'pdf');
    // V9 : démarches belges (courriers, pense-bête, classement, comparaison, publipostage)
    if (e.matches('.pp-mode')) return out(e.querySelector('b').textContent, e.querySelector('span').textContent, '', 'label');
    if (e.matches('.mdl-card')) return out(e.querySelector('b') ? e.querySelector('b').textContent : vis0(), (ds.tipSrc || '') + ' Vous remplissez quelques cases, Plume met en page la lettre.', '', 'label');
    if (e.matches('.rec-dossier')) return out(ds.dossier ? 'Dossier ' + ds.dossier : 'Classer', ds.dossier ? (e.classList.contains('propose') ? 'Dossier proposé par Plume d’après le contenu du document. Cliquez pour en choisir un autre.' : 'Dossier choisi pour ce document. Cliquez pour le changer.') : 'Cliquez pour ranger ce document dans un dossier : Santé, Logement, Impôts, École…', '', 'label');
    if (e.matches('.cl-opt')) return out(vis0(), ds.dossier ? `Range ce document dans le dossier « ${ds.dossier} ».` : 'Retire ce document de tout dossier.', '', 'label');
    if (e.matches('.cmp-parcourir')) return out('Choisir un fichier', e.closest('.cmp-avant') ? 'Choisit la version d’origine du document (avant les modifications).' : 'Choisit la version modifiée du document (après les modifications).', '', 'label');
    if (e.matches('.cmp-radio-doc')) return out('Le document ouvert', 'Compare avec le document ouvert dans Plume.', '', 'label');
    if (e.matches('.cmp-radio-fichier')) return out('Un autre fichier', 'Compare avec un autre fichier de votre appareil.', '', 'label');
    if (e.matches('.pb-fait')) return out('Démarche faite', 'Cochez quand la démarche est faite : elle ne sera plus rappelée.', '', 'label');
    if (e.matches('.pb-suppr')) return out('Supprimer', 'Retire cette démarche du pense-bête.', '', 'label');
    if (e.matches('.pb-trouve input[type=checkbox]')) return out('Ajouter cette échéance', 'Cochez les dates à garder dans le pense-bête.', '', 'label');
    if (e.matches('.pb-titre, .pb-quoi')) return out('Ce qu’il faut faire', 'Quelques mots pour vous rappeler la démarche (ex. : renvoyer le formulaire au CPAS).', '', 'label');
    if (e.matches('.pb-date')) return out('Date limite', 'Date à laquelle la démarche doit être faite.', '', 'label');
    if (e.matches('.pb-ajouter')) return out('Ajouter au pense-bête', 'Garde les dates cochées dans votre liste, sur cet appareil.', '', 'label');
    if (e.matches('.pb-ajout-main')) return out('Ajouter', 'Ajoute cette démarche à votre liste.', '', 'label');
    if (e.closest('.bs-rappel') && e.matches('button')) return out('Voir le pense-bête', 'Ouvre la liste de vos démarches et de leurs dates limites.', '', 'label');
    // V10-04 : agenda des démarches
    if (e.matches('.ag-case')) return out(e.getAttribute('aria-label'), 'Affiche les démarches de ce jour.', '', 'label');
    if (e.matches('.ag-prec')) return out('Mois précédent', 'Affiche le mois d’avant.', '', 'label');
    if (e.matches('.ag-suiv')) return out('Mois suivant', 'Affiche le mois d’après.', '', 'label');
    if (e.matches('.ag-aujourdhui')) return out('Aujourd’hui', 'Revient au mois en cours.', '', 'label');
    if (e.matches('.ag-export-un')) return out('Vers mon agenda', 'Enregistre cette démarche en fichier .ics : ouvrez-le pour l’ajouter à l’agenda du téléphone, avec un rappel la veille.', '', 'label');
    if (e.matches('.ag-export-tout')) return out('Tout envoyer vers mon agenda', 'Enregistre toutes les démarches à faire dans un seul fichier .ics, avec un rappel la veille de chacune.', '', 'label');
    if (e.matches('.ag-import')) return out('Importer un agenda', 'Ajoute au pense-bête les dates d’un fichier .ics (exporté d’un autre agenda).', '', 'label');
    // V10-03 : carnet de notes
    if (e.matches('.bs-card-carnet')) return out('Carnet de notes', 'Notes rapides et listes à cocher, rangées par dossier et gardées sur cet appareil.', '', 'label');
    if (e.matches('.cn-nouvelle')) return out('Nouvelle note', 'Commence une note vide.', '', 'label');
    if (e.matches('.cn-cherche')) return out('Rechercher', 'Tapez un ou plusieurs mots : seules les notes qui les contiennent restent affichées.', '', 'label');
    if (e.matches('.cn-filtre')) return out('Dossier affiché', 'N’affiche que les notes d’un dossier (Santé, Logement, Impôts…).', '', 'label');
    if (e.matches('.cn-item')) return out(e.querySelector('b').textContent, 'Ouvre cette note.', '', 'label');
    if (e.matches('.cn-titre')) return out('Titre de la note', 'Quelques mots pour retrouver la note.', '', 'label');
    if (e.matches('.cn-dossier')) return out('Dossier', 'Range la note dans un dossier, comme vos documents.', '', 'label');
    if (e.matches('.cn-texte')) return out('Texte de la note', 'Écrivez librement ; tout est gardé au fur et à mesure.', '', 'label');
    if (e.matches('.cn-coche')) return out('Fait', 'Cochez quand cet élément est fait.', '', 'label');
    if (e.matches('.cn-tache')) return out('Élément de la liste', 'Texte de cet élément ; Entrée ajoute l’élément suivant.', '', 'label');
    if (e.matches('.cn-retirer')) return out('Retirer', 'Retire cet élément de la liste.', '', 'label');
    if (e.matches('.cn-ajout-tache')) return out('Ajouter un élément', 'Ajoute une ligne à cocher (courses, papiers à rassembler…).', '', 'label');
    if (e.matches('.cn-document')) return out('En faire un document', 'Ouvre cette note comme un document Plume, à mettre en page, imprimer ou enregistrer.', '', 'label');
    if (e.matches('.cn-suppr')) return out('Supprimer la note', 'Efface cette note de cet appareil.', '', 'label');
    // V10-05 : visionneuse universelle
    if (e.matches('.vw-pdf')) return out('Convertir en PDF', 'Crée un fichier PDF à partir de ce que vous voyez, prêt à envoyer ou imprimer.', '', 'label');
    if (e.matches('.vw-doc')) return out('Ouvrir comme document', 'Reprend cet e-mail dans un document Plume, pour le modifier, l’imprimer ou l’enregistrer.', '', 'label');
    if (e.matches('.vw-ouvrir')) return out('Ouvrir ' + (ds.nom || ''), 'Affiche ce fichier (image, e-mail, archive) ou l’ouvre dans Plume (document, PDF).', '', 'label');
    if (e.matches('.vw-enregistrer')) return out('Enregistrer ' + (ds.nom || ''), 'Enregistre une copie de ce fichier sur votre appareil.', '', 'label');
    // libellés connus (écran Fichier, dialogues…)
    const vis = this.visibleText(e), lab = this.labelOf(e);
    const known = TIPS_LABEL[lab] || TIPS_LABEL[vis] || (e.placeholder && TIPS_LABEL[e.placeholder]) || TIPS_LABEL[(e.querySelector && e.querySelector('b') ? e.querySelector('b').textContent.trim() : '')];
    if (known) return out(lab || vis, known, '', 'label');
    if (e.matches('.bs-card, .tpl')) return out(vis.split(/(?<=[a-zé])(?=[A-Z])/)[0], e.matches('.tpl') ? `Crée un nouveau document à partir du modèle « ${vis} ».` : vis, '', 'label');
    if (e.matches('.rec')) return out(lab, 'Rouvre ce document gardé sur cet appareil.', '', 'label');
    if (e.matches('.rec .del, .del')) return out('Retirer de la liste', 'Supprime ce document de la liste des documents récents.', '', 'label');
    if (e.matches('.learn-step')) return out(e.querySelector('b') ? e.querySelector('b').textContent : vis, 'Montre où se trouve cette fonction dans Plume.', '', 'label');
    if (e.matches('.bs-privacy-mod')) return out('Modifier la copie de secours', 'Explique la copie de secours et permet de l’activer (ordinateur personnel) ou de la désactiver (ordinateur partagé).', '', 'label');
    if (e.matches('.np-item')) return out('', 'Va à cet endroit du document.', '', 'label');
    // repli : le libellé existant (title, aria-label, texte) devient une phrase
    if (!lab) return out('', '', '', 'none');
    if (e.matches('input[type=checkbox], input[type=radio]')) return out(lab, `Coche ou décoche : ${lab.replace(/[.:]$/, '')}.`, '', 'generic');
    if (e.matches('input[type=color]')) return out(lab, 'Choisit une couleur dans le nuancier.', '', 'generic');
    if (e.matches('select')) return out(lab, `Choisissez une option dans la liste : ${lab.replace(/[.:]$/, '')}.`, '', 'generic');
    if (e.matches('input, textarea')) return out(lab, `Saisissez une valeur : ${lab.replace(/[.:]$/, '')}.`, '', 'generic');
    const kbd = (lab.match(/\(([^()]*(?:Ctrl|Alt|Maj|F\d+)[^()]*)\)\s*$/) || [])[1] || '';
    const clean = lab.replace(/\s*\([^()]*(?:Ctrl|Alt|Maj|F\d+)[^()]*\)\s*$/, '').trim();
    return out(clean, `Cliquez pour : ${clean.charAt(0).toLowerCase() + clean.slice(1)}${/[.!?…]$/.test(clean) ? '' : '.'}`, kbd, 'generic');
  },

  /* ---------- Affichage ---------- */
  render(info) {
    const b = this.box;
    b.innerHTML = '';
    const head = info.title && info.title.toLowerCase().replace(/[.…]$/, '') !== info.desc.toLowerCase().replace(/[.…]$/, '') ? info.title : '';
    if (head || info.kbd) b.append(el('div', { class: 'pl-tip-t' }, [head ? el('span', {}, [head]) : null, info.kbd ? el('kbd', {}, [info.kbd]) : null]));
    if (info.desc) b.append(el('div', { class: 'pl-tip-d' }, [info.desc]));
  },
  show(e, how = 'mouse') {
    if (!e || !e.isConnected) return;
    this.adopt(e);
    const info = this.resolve(e);
    if (!info.desc && !info.title) return;
    this.hide(true);
    this.render(info);
    this.target = e;
    const prev = e.getAttribute('aria-describedby');
    if (!prev || !prev.split(/\s+/).includes('plTip')) { e.dataset.tipPrevDesc = prev == null ? '\u0000' : prev; e.setAttribute('aria-describedby', prev ? prev + ' plTip' : 'plTip'); }
    const b = this.box;
    b.classList.toggle('touch', how === 'touch');
    b.style.left = '0px'; b.style.top = '0px';
    b.classList.add('show'); b.setAttribute('aria-hidden', 'false');
    this.place(e);
  },
  place(e) {
    // r mesuré à l'écran, positions appliquées en px CSS : on divise par le zoom de l'interface (préférence « taille »)
    const b = this.box, z = uiZoom(), a = e.getBoundingClientRect(), m = 8;
    const r = { top: a.top / z, bottom: a.bottom / z, left: a.left / z, width: a.width / z };
    const w = b.offsetWidth, h = b.offsetHeight, W = document.documentElement.clientWidth, H = document.documentElement.clientHeight;
    let top = r.bottom + 8;
    if (top + h > H - m) top = r.top - h - 8;          // pas de place dessous : au-dessus
    if (top < m) top = Math.min(H - h - m, Math.max(m, r.bottom + 8));
    let left = r.left + r.width / 2 - w / 2;
    left = Math.max(m, Math.min(W - w - m, left));
    b.style.left = Math.round(left) + 'px'; b.style.top = Math.round(Math.max(m, top)) + 'px';
  },
  hide(keepWarm) {
    clearTimeout(this.timer); this.timer = null;
    clearTimeout(this._auto);
    if (!this.box) return;
    const t = this.target;
    if (t) {
      const prev = t.dataset.tipPrevDesc;
      if (prev === '\u0000') t.removeAttribute('aria-describedby'); else if (prev != null) t.setAttribute('aria-describedby', prev);
      delete t.dataset.tipPrevDesc;
      if (!keepWarm && this.box.classList.contains('show')) this.warmUntil = Date.now() + 300;
    }
    this.target = null; this._lpShown = false;
    this.box.classList.remove('show'); this.box.setAttribute('aria-hidden', 'true');
  },
  schedule(e, how) {
    clearTimeout(this.timer);
    this.adopt(e);   // le title natif disparaît tout de suite : pas de double bulle
    const delay = Date.now() < this.warmUntil || this.box.classList.contains('show') ? 0 : this.DELAY;
    this.timer = setTimeout(() => this.show(e, how), delay);
  },

  /* ---------- Événements ---------- */
  onOver(ev) {
    if (ev.pointerType === 'touch') return;
    const e = this.find(ev.target);
    if (!e) { if (this.target || this.timer) this.hide(); return; }
    if (e === this.target || e === this._pending) return;
    this._pending = e;
    this.schedule(e, 'mouse');
  },
  onOut(ev) {
    if (ev.pointerType === 'touch') return;
    const e = this._pending || this.target;
    if (!e) return;
    if (ev.relatedTarget && e.contains(ev.relatedTarget)) return;
    this._pending = null;
    this.hide();
  },
  onFocus(ev) {
    const e = this.find(ev.target);
    if (!e) return;
    let kb = false; try { kb = e.matches(':focus-visible'); } catch { }
    if (!kb) return;
    this._pending = e;
    this.schedule(e, 'focus');
  },
  onTouchStart(ev) {
    clearTimeout(this._lp);
    const e = this.find(ev.target);
    if (!e || ev.touches.length > 1) return;
    const t = ev.touches[0]; this._lpStart = [t.clientX, t.clientY];
    this._lp = setTimeout(() => {
      this.show(e, 'touch'); this._lpShown = true;
      if (navigator.vibrate) try { navigator.vibrate(8); } catch { }
      this._auto = setTimeout(() => this.hide(), 3500);
    }, this.LONG_PRESS);
  },
  onTouchMove(ev) {
    if (!this._lpStart) return;
    const t = ev.touches[0];
    if (Math.hypot(t.clientX - this._lpStart[0], t.clientY - this._lpStart[1]) > 10) clearTimeout(this._lp);
  },
  onTouchEnd(ev) {
    clearTimeout(this._lp);
    if (this._lpShown) { ev.preventDefault(); this._eatClick = Date.now(); this._lpShown = false; }
  },

  /* ---------- Contrôle (tests, audit) ---------- */
  /** Éléments interactifs visibles sous root */
  visible(root = document) {
    return $$(this.SEL, root).filter(e => {
      if (!this.find(e) || this.find(e) !== e) return false;
      if (e.closest('[hidden], [aria-hidden="true"]') && !e.closest('#plTip')) return false;
      const r = e.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      const cs = getComputedStyle(e);
      return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
    });
  },
  /** Liste des éléments sans aide spécifique (src generic / none) */
  audit(root = document) {
    return this.visible(root).map(e => ({ e, i: this.resolve(e) })).filter(x => !x.i.desc || x.i.src === 'none' || x.i.src === 'generic')
      .map(x => ({ html: x.e.outerHTML.slice(0, 160), src: x.i.src, title: x.i.title, desc: x.i.desc }));
  }
};
window.Tips = Tips;
