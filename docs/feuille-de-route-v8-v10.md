# Feuille de route Plume V8 → V10

Plume 8.2.0 est la version du code en cours. Cette feuille de route suit les chantiers encore ouverts de la V8, puis la V9 et la V10. Elle décrit des travaux proposés : rien n’est livré tant que la case n’est pas cochée et que le critère n’est pas vérifié.

Principes valables pour chaque version : traitement local par défaut, aucune régression sur l’ouverture et l’enregistrement des documents, tests automatisés pour chaque fonction, recette sur appareils réels avant publication, licences et crédits tenus à jour.

Exigences de qualité et critères d’acceptation : [cahier des charges V8 → V10](cahier-des-charges-v8-v10.md).

Les identifiants d’origine des anciens points sont indiqués entre parenthèses.

---

## V8 — « Plume pour tout le monde » : périmètre actif

Décision du 17 décembre 2026 : 19 exigences validées sur 25 retenues, soit 76 % (contre 19 sur 32 avant révision). Cinq exigences sont retirées, V8-15 est reportée et V8-24 attend la recette de Pixels : ces sept exigences ne sont pas comptées et ne sont pas validées. Aucune fonctionnalité n’est supprimée. Ce bilan daté ne constitue pas une nouvelle validation technique. Les versions antérieures à la V7 sont des archives : aucun chantier ni branche de ces versions ne doit être rouvert. Les identifiants historiques ci-dessous restent des références, et seuls les objectifs retenus à partir de la V7 sont actifs. La V9 et la V10 sont distinctes et ne comptent pas dans ce bilan V8.

**Priorité immédiate : V8-22 (ergonomie par tâche).** Lots de cinq étapes concrètes, sans régression de la dictée locale ni des parcours en trois clics. La qualification technique de la dictée hors ligne reste un objectif essentiel. Les essais physiques sont à la charge de Pixels et seront réintégrés au bilan après son retour. La signature de l’EXE Windows n’est plus un critère V8 ; la vérification des empreintes et de l’origine officielle reste exigée.

### Grand public

- [x] **V8-01 — « Rendre lisible »** (GP-16) : un bouton enchaîne redressement, noir et blanc net et OCR. Critère : une photo de courrier devient un PDF lisible et cherchable en un clic. *Livré : bouton « ✨ Rendre lisible » du scanner : chaque page est redressée si ses bords sont trouvés, passée en noir et blanc net par un seuil adaptatif (les ombres ne noircissent plus la page), puis le PDF s’ouvre et la reconnaissance du texte démarre. `tests/rendre_lisible.py`.*
- [x] **V8-02 — « Explique-moi ce courrier »** (GP-17) : résumé en langage clair calculé sur l’appareil, sans envoi de données. Critère : dix courriers types résumés correctement, avertissement « vérifiez l’original » toujours affiché. *Livré : Révision › Comprendre › « Explique-moi ce courrier » et, dans l’éditeur PDF, Reconnaissance › Expliquer. Règles locales vérifiables (pas d’IA) : expéditeur (CPAS, ONEM, SPF Finances, mutuelle, commune, huissier, école, propriétaire, énergie…), type de courrier, objet, demandes, dates limites et délais, montants, IBAN et communication structurée, références. `tests/courrier.test.js` (dix courriers types) et `tests/explique.py`.*
- [x] **V8-05 — Taille de l’interface** (GP-20) : normale, grande, très grande. Critère : aucune fenêtre coupée en « très grande » sur un écran 1366×768. *Livré : Fichier › Préférences ; `tests/preferences.py` ouvre chaque écran Fichier, onglet, menu et fenêtre en « très grande » sur 1366×768 (aucun élément coupé), et vérifie le placement des menus, infobulles et clics dans un PDF.*
- [x] **V8-06 — Format et dossier d’enregistrement par défaut** (GP-21) : Word, PDF ou les deux. *Livré : un nouveau document s’enregistre (Ctrl+S) en Word, en PDF ou les deux côte à côte ; dans l’application de bureau, la fenêtre s’ouvre sur Documents, le Bureau ou le dernier dossier utilisé. Un fichier ouvert garde son format.*
- [x] **V8-07 — Langue de l’OCR et du correcteur** (GP-22) : réglage unique et mémorisé. *Livré : français, anglais ou les deux (par défaut, comme avant) ; repris par le correcteur et proposé par l’outil OCR.*
- [x] **V8-08 — Ordinateur partagé** (GP-23) : effacer historique, documents récents et copies en quittant. *Livré : case « Effacer mes traces en quittant Plume » et bouton « Effacer maintenant ». Si la fenêtre est fermée brutalement, l’effacement a lieu au démarrage suivant ; la récupération après plantage est alors désactivée, volontairement.*
- [x] **V8-09 — Mises à jour automatiques ou manuelles** (GP-24), avec le canal choisi. *Livré : Fichier › Préférences › Mises à jour, « Automatiques (recommandé) » ou « Manuelles », et bouton « Mettre à jour maintenant » comme dans Office (application pour ordinateur et téléphone ; la version en ligne se met à jour seule). En manuel, l’application pour ordinateur ne vérifie rien au démarrage. Le canal reste « versions publiées » : pas de canal d’essai tant qu’aucune version d’essai n’est publiée. `tests/mises_a_jour.py`.*

### Scanner

- [ ] **V8-10 — Bords et cadrage automatiques fiabilisés** (V6-07) : détection mesurée sur un corpus de photos réelles. Critère : coins justes sur au moins 80 % du corpus, correction manuelle toujours possible.
- [x] **V8-12 — OCR guidé** (V6-09) : orientation automatique, nettoyage adapté, choix des pages et zones incertaines à relire. *Fait : nettoyage de l’image lue, pages à l’envers redressées (rotation 180°, texte invisible dans le bon sens), mots mal assurés listés par page avec « Aller à la page ». `tests/ocr_guide.py` (OCR local réel, quelques secondes, dans la CI) : page à l’envers redressée, page droite laissée telle quelle, dialogue des mots à relire. L’ancien test se bloquait car il attendait la promesse de `PdfEd.run('po.ocr')`, qui ne se termine qu’à la fin de l’OCR.*
- [x] **V8-13 — Lots, recto-verso et dossiers** (V6-10) : plusieurs documents d’un coup, séparation, ordre, noms cohérents, export individuel ou groupé. *Livré : « Recto-verso : remettre dans l’ordre » (tous les rectos puis tous les versos), « Nouveau document à partir de cette page » (vignettes « Page n · Doc k »), « Un PDF par document » nommés « Nom - 1.pdf »… (Documents › Plume sur Windows, un .zip dans le navigateur) ; « Créer le PDF » garde l’export groupé. `tests/scanner_lots.py`.*
- [x] **V8-14 — Récupération de session scanner** (V6-03) : conservation locale sur consentement, durée limitée, effacement explicite. *Livré : case « Garder les pages 24 h si le scanner se ferme par erreur » (décochée par défaut, choix mémorisé) ; au retour, « Reprendre » ou « Effacer » ; pages effacées dès que le PDF est terminé, à la fermeture confirmée, après 24 h et par « Effacer mes traces ». `tests/scanner_reprise.py`.*

### PDF et documents

- [x] **V8-16 — Contre-expertise PDF sensible** (V6-04) : masquage, chiffrement et export vérifiés sur un corpus avec objets, couches, formulaires, pièces jointes. *Fait : corpus généré `tests/fixtures/pdf/sensible.pdf` (`generer-pdf.py sensible`, 15 secrets : texte à caviarder, calque OCG éteint, champ de formulaire avec apparence et script, pièces jointes document et annotation, Info et XMP, scripts nommé / ouverture / page / lien, commentaire, signet, miniature). `tests/pdf_sensible.py` (CI, ≈ 30 s) : « Masquer », « Assainir », « Protéger » et la chaîne des trois ; recherche par extraction pypdf et dans les octets, tous les flux décompressés et tous les objets (même orphelins, après déchiffrement), en ASCII, hexadécimal et UTF-16. Fuites corrigées : texte d’un calque masqué réinjecté en texte invisible lors du masquage, objets détachés (XMP, fichiers joints, anciennes apparences) laissés dans le fichier, scripts des liens et des champs, valeur et apparence des champs, calques masqués (nouvelle case dans « Assainir »).*
- [ ] **V8-17 — PDF/A et accessibilité PDF** (V6-15) : validation réelle, balises, ordre de lecture, textes alternatifs. *En partie : contrôles de base faits, validation veraPDF à faire. `tests/pdfa_controle.py` (CI, ≈ 15 s) vérifie le fichier final : XMP pdfaid 1/B, titre et date XMP identiques à l’Info, OutputIntent GTS_PDFA1 avec profil ICC valide, /ID, ni chiffrement, ni flux d’objets, ni JavaScript, ni fichiers joints, ni transparence, en-tête binaire. Corrigés : date XMP désynchronisée à l’enregistrement et flux d’objets (interdits en PDF/A-1). Les polices non incorporées sont désormais listées par leur nom dans l’avertissement (Plume ne les incorpore pas). En 8.1, précontrôle de balisage, structure, langue, titre et alternatives des figures ; ordre de lecture, pertinence et certification restent à vérifier.*
- [ ] **V8-19 — Édition PDF approfondie** (V6-17) : texte multiligne, polices, paragraphes, images et tableaux, sans abîmer le contenu non modifié.
- [x] **V8-20 — Documents pratiques** (V6-18) : tickets, factures, formulaires ; extraction locale structurée, modèles et export CSV. *Fait : `js/pratiques.js`, éditeur PDF › Outils › « Ticket / facture » (texte du PDF ou de l’OCR) : fournisseur, date, numéro, total, TVA, IBAN et communication structurée (contrôles modulo 97), valeurs modifiables et « À vérifier », liste locale et export CSV Excel (« ; », UTF-8 BOM). Tests : `tests/pratiques.test.js`, `tests/pratiques.py`. Formulaires : non couverts ici (voir l’atelier Formulaires).*
- [x] **V8-21 — Corpus Word mesurable** (V6-11) : styles, listes, sections, en-têtes et pieds, tableaux, champs, graphiques ; taux de fidélité publié. *Fait : corpus généré `tests/fixtures/corpus/word/` (8 documents, `tests/fixtures/genere_corpus.py`), outil `tests/fidelite_word.py` (CI, ≈ 18 s) : aller-retour .docx dans Plume et comparaison de 12 catégories structurelles ; taux publié dans `docs/fidelite-word.md` (86,5 % à la première mesure, 100 % après correction des en-têtes « première page différente », des en-têtes hérités entre sections et des champs DATE/AUTHOR/TITLE). Graphiques Word non générables par python-docx : couverts par `tests/ilots.py`, hors taux.*

### Ergonomie, appareils et diffusion

- [ ] **V8-22 — Ergonomie par tâche** (V6-12) : Rédiger / PDF / Scanner, options avancées repliables, retour central, clavier et tactile. *En partie : barre « Que voulez-vous faire ? » (`js/que-faire.js`) dans la barre du haut, sur l’accueil et dans l’éditeur PDF, synonymes simples, sans accents, clavier (Alt+Q, flèches, Entrée, Échap) et toucher, de 420 à 1400 px ; `tests/que_faire.py` : 48 requêtes usuelles, toutes trouvent la bonne action en premier (CDC-P03). Accueil : tâches courantes à un clic (remplir et signer, réduire pour l’e-mail, convertir en PDF, PDF en Word) ; « Créer et enregistrer » dans le formulaire de courrier ; `tests/trois_clics.py` compte les clics : courrier 3, remplir et signer 3, scanner 3, Word → PDF 1, PDF → Word 1, réduire 3 (CDC-P01, hors choix du fichier dans la fenêtre du système). Fenêtres : boutons dans l’ordre Windows pour toutes les fenêtres de `dialog()` (principale, autres, puis Annuler / Fermer, à droite) ; mouvements ramenés à 180 ms et coupés si le système demande moins d’animations ; `tests/fenetres.py` parcourt 57 fenêtres (CDC-E04, E05). Lot 1 : options avancées repliables dans cinq fenêtres PDF (OCR, compression, export d’images, images vers PDF, impression), réglages par défaut conservés, ouverture clavier sans validation involontaire. `tests/pdf_outils.py` contrôle l’ouverture et la fermeture. Reste : étendre aux autres fenêtres pertinentes, retour central, recette avec cinq débutants (CDC-P02).*
- [x] **V8-25 — Ressources mesurées** (V6-06) : limites de décodage, annulation et traitement par pages sur PC modestes (4 Go de RAM). Critère : aucun plantage sur le corpus de référence. *Fait : corpus généré à la demande `tests/fixtures/generer_gros.py` (PDF de 300 pages, image 8000 × 8000 en PNG 88 Mo et JPEG, .docx de 500 pages, PNG de 20000 × 20000). Nouveau `js/ressources.js` : ouverture refusée au-delà de 400 Mo avant lecture, image refusée au-delà de 100 mégapixels (dimensions lues dans l’en-tête, sans décodage), image réduite à 4000 px au-delà (document, image posée sur un PDF, « Images vers PDF »), chaque fois avec un message clair. `tests/ressources.py` (≈ 35 s + génération, hors CI) : 18 vérifications, aucun plantage ; export en images et OCR de 300 pages annulés en cours sans modifier le fichier ; tas JavaScript maximal mesuré 196 Mo (plafond du test 1 Go). Mesure faite sur une machine de 16 Go : pas encore rejouée sur un vrai PC de 4 Go.*
- [ ] **V8-26 — Composants externes maîtrisés** (V6-13) : détection et installation guidée des moteurs nécessaires, dont qpdf. *En partie : « Vérifier la structure du PDF » n’apparaît que dans l’application pour ordinateur, détecte le composant avant usage et explique simplement son absence, sans nom d’outil ; verdict en clair, détail technique replié. `desktop/tests/qpdf.test.js`. En 8.1 : composant qpdf 12.2.0 sélectionnable dans l’installeur, archive vérifiée par SHA-256, licence et provenance jointes ; runtime Visual C++ x64 requis séparément. Autres moteurs et recette PC vierge restent à faire.*
- [ ] **V8-27 — Distribution vérifiable** (V6-05) : installateur Windows issu de la publication officielle, sommes SHA-256 publiées et vérifiées, procédure documentée ; signature de l’EXE facultative. Les éventuels avertissements Windows sont signalés, sans prétendre à une signature.

### Qualité et nettoyage

- [x] **V8-28** — Harmoniser les documents contradictoires et les termes « complet », « intégral », « conforme ». *Livré : `tests/vocabulaire.test.js` refuse toute promesse absolue (« 100 % compatible », « conforme PDF/A »…) dans l’interface, le README et les notes de version.*
- [x] **V8-29** — Fixtures de test reproductibles dans le dépôt (plus aucun fichier d’exemple externe, ex. `complexe.docx`). *Livré : `tests/fixtures/genere_corpus.py` génère `tests/fixtures/corpus/fmt/` (docx, odt, rtf, md, html), lu par défaut par les tests.*
- [x] **V8-30** — Consolider les parcours PDF existants avant de retirer un moteur encore chargé. *Fait : « Convertir en document texte » (fenêtre d’ouverture et éditeur PDF) convertit vraiment le PDF en document Plume au lieu d’ouvrir l’ancienne visionneuse, sans réécrire le PDF d’origine ; l’aperçu PDF d’un ancien format s’ouvre dans l’éditeur Plume PDF. L’ancienne visionneuse et les appels résiduels à son API ont été retirés. `tests/parcours_pdf.py`.*
- [x] **V8-31** — Aides manquantes de `tests/infobulles.py` complétées (objectif : zéro élément sans aide). *Livré : zéro élément sans aide ; le test tourne désormais dans la CI.*
- [x] **V8-32** — Préserver licences, crédits, releases et données de référence. *Livré : `tests/licences.test.js` vérifie qu’aucune police ni bibliothèque n’est distribuée sans licence ni crédit.*

**Critère de sortie V8** : toutes les cases ci-dessus cochées ou explicitement reportées, recette physique V8-24 réussie.

### Exigences retirées du périmètre V8 — décision du 17 décembre 2026

Ces exigences ne sont ni ouvertes ni validées : leurs critères ne conditionnent plus l’achèvement de la V8. Leurs fonctionnalités, leur code, leurs tests et leur historique sont conservés sans changement.

- **V8-03 — Mode école** (GP-18) : règle de lecture, gros boutons, profil élève sans réglages, polices scolaires par défaut. Critère : validé en classe à l’École Saint-Charles. *Fait, reste la validation en classe : Fichier › Préférences › « Activer le mode école » (code enseignant à 4 chiffres facultatif) : interface au moins « grande », nouveaux documents en Andika 14 pt aux lignes aérées, réglages remplacés par un écran verrouillé, sortie protégée par le code. Affichage › « Règle de lecture » pour tous. `tests/mode_ecole.py`.*

- **V8-04 — Aide intégrée** (GP-19) : un « ? » par outil avec mini-animation, première visite en quatre étapes. Critère : chaque outil a son aide ; une personne débutante termine la visite seule. *Fait, reste l’essai avec une personne débutante : visite guidée en quatre étapes à la première ouverture (Fichier, ruban, recherche, Aide ; aussi dans Aide › Visite guidée), « ? » sur chacun des 44 groupes du ruban (et F1, comme Office) qui explique chaque bouton et le fait clignoter à sa place avec « Montrer ». `tests/aide.py`.*

- **V8-11 — Capture guidée** (V6-08) : netteté, exposition, reflets, ombres, stabilité ; déclenchement automatique réglé sur appareils réels. *En partie livré (7.0.1) : Scan express avec flash, photo automatique tolérante et redressement ; reste le réglage sur appareils réels.*

- **V8-18 — Signatures numériques par certificat** (V6-16) : signature et validation avec des bibliothèques éprouvées ; gestion des modifications après signature. *En 8.1 : signature locale PKCS#12 RSA/SHA-256 et contrôle d’intégrité avec tests indépendants Poppler. Copies distinctes, refus des PDF déjà signés et détection des ajouts. La confiance, la révocation, l’horodatage et la qualification ne sont pas validés.*

- **V8-23 — Transfert smartphone → PC** (V6-14) : appairage explicite par QR temporaire, expiration, confirmation du destinataire, sans cloud.

### Exigence reportée — hors périmètre actuel

- **V8-15 — Scanners matériels Windows** (V6-19) : WIA/TWAIN et chargeurs recto-verso, testés sur matériel réel. Reportée sur décision de Pixels ; aucun développement dédié pour l’instant, sans suppression du scanner existant.

### Validation physique confiée à Pixels — en attente de retour

- **V8-24 — Recette physique** (V6-02) : Windows 10/11, plusieurs webcams, Android et iPhone, permissions acceptées ou refusées, réseau coupé. *Fiche à cocher prête : [recette-atelier.md](recette-atelier.md).* Aucun essai physique n’est réputé réussi. Hors calcul d’avancement actuel, les résultats seront réintégrés après le retour de Pixels.

---

## V9 — « Plume au service des démarches et des organisations »

### Démarches belges et quotidien

- [x] **V9-01 — Bibliothèque de courriers belges** : CPAS, mutuelle, ONEM, SPF Finances, commune, propriétaire, fournisseur d’énergie, école ; mise à jour sans nouvelle version. Fait : neuf courriers dans « Écrire une lettre » (section « Démarches en Belgique »), données dans `js/modeles-courriers.json` relues sur le site au démarrage (version plus récente gardée sur l’appareil, copie embarquée sinon) ; tests `tests/courriers-be.test.js` et `tests/demarches.py`.
- [ ] **V9-02 — Signature avec la carte d’identité belge (eID)** : lecteur de carte, signature qualifiée d’un PDF, vérification. Critère : signature reconnue par les validateurs officiels.
- [x] **V9-03 — Pense-bête des démarches** : échéances extraites des courriers (date limite de réponse), rappel local, sans compte. Fait : Révision › Pense-bête (et éditeur PDF) : dates limites et délais repérés dans le document ouvert, liste gardée sur l’appareil, rappel au démarrage (bandeau et accueil) ; tests `tests/pense-bete.test.js` et `tests/demarches.py`.
- [x] **V9-04 — Classement automatique** : dossiers « Santé », « Logement », « Impôts », « École »… proposés à partir du contenu, toujours modifiables. Fait : dossier proposé par mots-clés à chaque copie de secours, affiché dans les documents récents et dans Fichier › Informations, modifiable d’un clic (un choix manuel n’est jamais remplacé) ; tests `tests/classement.test.js` et `tests/demarches.py`.
- [x] **V9-05 — Publipostage** : une lettre, une liste (CSV ou tableur), autant de documents ou un seul PDF. Fait : onglet Publipostage complété : champs tapés dans le texte (`{Nom}` ou `«Nom»`) reconnus, « Fusionner » propose un seul document, un seul PDF ou un .docx par destinataire (dans un .zip) ; tests `tests/publipostage.test.js` et `tests/demarches.py`.
- [x] **V9-06 — Formulaires PDF créés dans Plume** : cases, cases à cocher, listes, signature ; export d’un PDF remplissable. Fait : Insertion › Créer un formulaire PDF ouvre le document dans l’éditeur PDF, onglet Formulaires (champs texte, date, case à cocher, bouton radio, liste, menu déroulant, bouton, signature ; nom, obligatoire, choix de la liste dans le panneau Champs) ; PDF enregistré avec de vrais champs AcroForm (pdf-lib) ; Formulaires › Vérifier relit le PDF et contrôle chaque champ et son type ; tests `tests/formulaire_cree.py` et `tests/pdf_formulaires.py` (relecture pypdf).
- [x] **V9-07 — Comparaison de documents** : Word ou PDF, différences surlignées, export du rapport. Fait : `js/comparer.js` ; tests `tests/comparer.test.js` et `tests/demarches.py`.

### Accessibilité et langues

- [x] **V9-08 — Interface multilingue** : français, néerlandais, allemand, anglais ; textes dans des fichiers séparés. *Fait : `js/langue.js` + `lang/nl.json`, `lang/de.json`, `lang/en.json` (texte français exact → traduction) ; textes, title, placeholder, aria-label et info-bulles de l’interface traduits, y compris ce qui apparaît ensuite (MutationObserver), jamais le document ni les pages PDF ; choix dans Fichier › Options (par défaut langue du navigateur si nl/de/en, sinon français) ; ruban, menu Fichier et accueil entièrement traduits ; `node outils/langues.js --check` liste les textes sans traduction (autres fenêtres encore en partie en français) ; `tests/langues.test.js`, `tests/langues.py`.*
- [ ] **V9-09 — Dictée vocale hors ligne** : reconnaissance locale (modèle léger), ponctuation à la voix. *En partie : System.Speech sous Windows et moteur Vosk local sur ordinateur (FR/NL/EN/DE), avec commandes isolées selon la langue. La CI PR 116 a qualifié le moteur Windows empaqueté et les archives Linux x64/macOS Intel/Apple Silicon avec les quatre modèles réels et publié les quatre artefacts. La chaîne de distribution Linux et macOS embarque maintenant le moteur ; qualification DEB/RPM/DMG après extraction ou montage à confirmer. Ponts Android/iOS locaux sans repli réseau intégrés par PR 117, compilation et disponibilité des langues sur appareils à confirmer. Reste : recette micro réelle hors réseau, qualification AppImage/Snap/Flatpak, distribution et signature/notarisation macOS, recette des installateurs et qualité acoustique. [Guide bureau](dictee-hors-ligne.md) · [Guide mobile](dictee-mobile.md).*
- [ ] **V9-10 — Lecteurs d’écran** : NVDA, Narrateur, TalkBack ; audit WCAG 2.1 AA de l’interface.
- [x] **V9-11 — Lecture facilitée** : syllabes colorées, espacement réglable, masque de lecture, police dyslexie par défaut au choix. *Fait : Affichage › Lecture facilitée (police OpenDyslexic, Andika, Atkinson ou Lexend, espacement large ou très large, syllabes colorées sans toucher au texte, règle d’une ou trois lignes), mémorisé sur l’appareil, jamais dans le fichier exporté ni imprimé ; `tests/lecture_facilitee.py`.*
- [ ] **V9-12 — Traduction locale** d’un document (langues de base), sans service en ligne.

### Organisations (base des éditions commerciales)

- [ ] **V9-13 — Éditions Plume, Pro et Établissement** dans un même programme ; fonctions débloquées par fichier de licence.
- [ ] **V9-14 — Fichier de licence signé** vérifié hors ligne (Ed25519), expiration douce : les documents restent toujours ouvrables.
- [ ] **V9-15 — Installateur MSI** et installation silencieuse ; déploiement par stratégie de groupe (GPO) ou Intune.
- [x] **V9-16 — Configuration centrale** : un fichier impose copie de secours, mises à jour, modèles, dossier d’enregistrement. *Fait : `plume-config.json` à côté de Plume.exe ou dans un dossier commun (`desktop/config.js`, `js/config.js`), réglages verrouillés et expliqués dans les Préférences, ignoré en ligne ; `docs/configuration-etablissement.md`, `desktop/tests/config.test.js`, `tests/etablissement.py`.*
- [ ] **V9-17 — Canal stable** : une version validée par trimestre pour les établissements, correctifs de sécurité seuls entre deux.
- [x] **V9-18 — Modèles d’établissement** : en-tête, logo et courriers partagés, distribués avec la configuration. *Fait : « Courrier à en-tête » (logo, nom, adresse, pied) et modèles distribués dans l’accueil et Fichier › Nouveau ; le modèle n’est jamais écrasé.*
- [x] **V9-19 — Mode kiosque EPN** : session d’invité, effacement total à la fermeture, accès limité aux dossiers. *Fait : `"kiosque": true` : aucune copie, repère « Session d’invité », effacement des documents, du nom, des réglages et du cache au démarrage et à la fermeture, enregistrement limité à `dossiersAutorises`.*

### Plateformes et diffusion

- [ ] **V9-20 — Publication Android et iOS** dans les boutiques officielles.
- [ ] **V9-21 — Publication Linux** sur Flathub et Snap Store, mises à jour suivies.
- [ ] **V9-22 — Microsoft Store** pour Windows.
- [ ] **V9-23 — Mise à jour en un clic** sur toutes les plateformes, avec retour arrière possible.
- [ ] **V9-24 — Rapports d’erreur volontaires** : envoyés seulement si l’utilisateur accepte, sans contenu de document.

### Qualité

- [ ] **V9-25 — Fidélité Word ≥ 90 %** sur le corpus de référence V8-21.
- [ ] **V9-26 — Banc de test sur appareils réels** à l’atelier (PC anciens, smartphones, webcams).
- [x] **V9-27 — Nomenclature des composants (SBOM)** publiée à chaque version. *Fait : `outils/sbom.js` produit un SBOM CycloneDX 1.5 (vendor/, polices, données OCR, icônes, Electron) joint à chaque release (`Plume-<version>-sbom.cdx.json`) ; `--check` en CI, `tests/sbom.test.js`.*
- [x] **V9-28 — Temps de démarrage** mesuré et inférieur à 3 s sur un PC de 2015. *Fait : `tests/temps_demarrage.py` (CI) mesure l’éditeur prêt avec le processeur ralenti 4× (CDP), seuil 3 s : médiane ≈ 0,8 s, aucune optimisation nécessaire. À confirmer sur un vrai PC de 2015 (recette V8-24).*

**Critère de sortie V9** : éditions et déploiement testés chez au moins trois établissements pilotes ; interface disponible en français et néerlandais.

---

## V10 — « Plume, suite complète, sûre et autonome »

### Suite bureautique légère

- [ ] **V10-01 — Tableur simple** : budget, liste, calculs courants, ouverture et enregistrement .xlsx et .ods.
- [ ] **V10-02 — Présentations simples** : diapositives, modèles, export PDF, ouverture .pptx et .odp de base.
- [x] **V10-03 — Prise de notes et carnet** : notes rapides, listes à cocher, recherche, rangement par dossier. Fait : `js/carnet.js` (carte « Carnet de notes » de l’accueil) : notes et listes à cocher, recherche sans accents, dossiers du classement V9-04, gardé sur l’appareil (IndexedDB, rien sur un ordinateur partagé), « En faire un document » ; tests `tests/carnet.test.js` et `tests/carnet.py`.
- [x] **V10-04 — Agenda des démarches** relié au pense-bête V9-03, export vers les agendas du téléphone. Fait : `js/agenda.js` (bouton « Agenda et téléphone » du pense-bête) : vue du mois, export .ics d’une démarche ou de toutes avec rappel la veille (RFC 5545 : CRLF, pliage à 75 octets, échappement), import .ics ; tests `tests/agenda.test.js` et `tests/agenda.py`.
- [x] **V10-05 — Visionneuse universelle** : images, e-mails .eml et .msg, archives, avec conversion en PDF. Fait : `js/visionneuse.js`, branchée sur « Ouvrir » (Formats) : images JPG, PNG, WebP, GIF, BMP et TIFF (non compressé, PackBits, LZW), e-mails .eml (MIME, en-têtes encodés, HTML assaini dans un cadre isolé sans script ni ressource distante, pièces jointes ouvrables) et .msg Outlook (conteneur OLE lu par `legacy.js`), archives .zip (liste, ouverture d’un fichier, extraction limitée contre les archives piégées), « Convertir en PDF » et « Ouvrir comme document » ; tests `tests/visionneuse.test.js` et `tests/visionneuse.py`.

### Assistant local

- [ ] **V10-06 — Assistant de rédaction local** : reformuler, raccourcir, rendre plus poli, corriger le ton ; modèle exécuté sur l’appareil (WebGPU ou Ollama), jamais obligatoire.
- [ ] **V10-07 — Questions sur un document** : « Quelle est la date limite ? », réponses citant le passage, en local.
- [ ] **V10-08 — Remplissage assisté de formulaires** à partir d’une fiche personnelle gardée sur l’appareil, avec validation de chaque case.
- [ ] **V10-09 — Écriture manuscrite** : reconnaissance des formulaires remplis à la main.
- [ ] **V10-10 — Description d’images** pour l’accessibilité (texte alternatif proposé).

### Travail à plusieurs, sans cloud imposé

- [ ] **V10-11 — Synchronisation chiffrée de bout en bout** entre les appareils d’une même personne, via un serveur auto-hébergé ou un dossier partagé.
- [ ] **V10-12 — Collaboration sur le réseau local** : deux personnes sur le même document en classe ou au bureau, sans Internet.
- [ ] **V10-13 — Serveur Plume Établissement** : modèles, configurations et licences distribués depuis un petit serveur interne.
- [ ] **V10-14 — Espace classe** : l’enseignant distribue un document, les élèves le rendent, le tout en local.
- [ ] **V10-15 — Commentaires et suivi des modifications** compatibles Word, en aller-retour complet.

### Confiance, droit et archivage

- [ ] **V10-16 — Signature qualifiée eIDAS** par prestataire agréé (en plus de l’eID), horodatage qualifié.
- [ ] **V10-17 — Archivage à valeur probante** : PDF/A-3, empreinte, horodatage, registre local des documents signés.
- [ ] **V10-18 — PDF/UA** : PDF accessibles validés.
- [ ] **V10-19 — Audit de sécurité externe** publié, correction des points relevés.
- [ ] **V10-20 — Compilations reproductibles** : n’importe qui peut vérifier qu’un installateur correspond au code publié.
- [ ] **V10-21 — Signature du code sur toutes les plateformes** (Windows, macOS, Android, Linux).

### Écosystème

- [ ] **V10-22 — Extensions** : système de modules ajoutés par Pixel’s ou des partenaires, signés.
- [ ] **V10-23 — Catalogue de modèles** : modèles partagés par la communauté, relus avant publication.
- [ ] **V10-24 — Outil en ligne de commande** : conversion, OCR, assemblage PDF par lots, pour les établissements.
- [ ] **V10-25 — Interface de programmation (API)** pour intégrer Plume à d’autres logiciels (licence commerciale).
- [ ] **V10-26 — ChromeOS et tablettes** : interface tactile complète.
- [ ] **V10-27 — Mode très basse consommation** pour PC de plus de 10 ans (2 Go de RAM).
- [ ] **V10-28 — Programme de partenaires** : installateurs et formateurs agréés, avec formation et label « Partenaire Plume ».

### Qualité

- [ ] **V10-29 — Fidélité Word ≥ 95 %** et fidélité PDF mesurée publiquement.
- [ ] **V10-30 — Certification d’accessibilité** de l’interface par un organisme reconnu.

**Critère de sortie V10** : suite utilisable sans autre logiciel pour les démarches courantes, audits de sécurité et d’accessibilité publiés.
