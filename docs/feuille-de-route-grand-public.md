# Plume V6 — feuille de route « grand public »

Établie le 11 décembre 2026, en complément de la [feuille de route V6 technique](feuille-de-route-v6.md).
Objectif : qu’une personne qui « n’y connaît rien » réussisse du premier coup, et revienne.
Ordre de réalisation : bloc 1 → bloc 3 (bords et photo automatique) → bloc 2 → le reste.
Une case cochée = livrée et couverte par un test ; les remarques en italique disent ce qui manque encore.

## 1. Indispensable : « je n’y connais rien »

- [x] **GP-01 — Accueil à trois gros boutons** : Écrire une lettre · Modifier un PDF · Scanner un papier ; document vierge et ouverture en dessous, modèles plus bas. *(Les options avancées repliables du ruban restent à faire avec V6-12.)*
- [x] **GP-02 — Courriers prêts à remplir** : réclamation, résiliation, attestation sur l’honneur, CV, courrier à la commune, courrier à la mutuelle, lettre libre. On remplit des cases, Plume met en page (`js/modeles.js`). Saisie échappée, rien n’est envoyé.
- [x] **GP-03 — Sauvegarde visible** : « ✓ Enregistré il y a 10 s » / « ✓ Copie de secours à l’instant », mis à jour en continu. Copie de secours **activée par défaut dans l’application installée** (ordinateur ou téléphone personnel), désactivée par défaut dans le navigateur (Plume Online, écoles) ; un choix fait sur l’accueil est toujours respecté.
- [x] **GP-04 — Document qui revient après une coupure** : dans l’application installée (ou copie de secours activée), un document non enregistré est proposé au redémarrage (« Le récupérer »), jamais rouvert d’office.
- [x] **GP-05 — Bouton « Envoyer »** (barre d’accès rapide) : PDF nommé d’après le titre et la date (« Lettre-mutuelle-2026-12-11.pdf »), partage système s’il existe, sinon téléchargement prêt à joindre.
- [x] **GP-06 — Historique lisible** : « Revenir à 14 h 32 min 05 s », avec le nombre de mots de chaque étape ; Rétablir annule le retour. *(Pour le texte ; l’éditeur PDF a son propre historique.)*

## 2. Très utile au quotidien

- [x] **GP-07 — Relecture grammaticale locale avec explications** : Révision → Grammaire ; une vingtaine de fautes courantes (s’il, quand même, en fait, quel que soit, ça va, à partir de, mot répété, majuscule, espaces…), chacune expliquée en une phrase, Corriger ou Ignorer, annulable. *Liste de règles, pas un analyseur complet : un moteur type LanguageTool hors ligne (Java, ~200 Mo) reste à étudier comme composant facultatif (V6-13).*
- [x] **GP-08 — « Lis-moi ce texte »** : bouton dans la barre d’accès rapide (et Révision → Voix) ; lit la sélection ou tout le document, un second clic arrête.
- [x] **GP-09 — Remplir un formulaire PDF reçu, même scanné** : formulaires interactifs pris en charge ; pour un PDF sans cases, Plume propose « Trouver les cases à remplir » (lignes même un peu inclinées, cadres avec un peu de bruit, cases à cocher), on vérifie puis on tape dedans. *Sur un scan, les noms des champs sont génériques tant que la page n’a pas été passée à l’OCR.*
- [x] **GP-10 — Signer en deux clics** : signature mémorisable sur l’appareil (facultatif) et réutilisée, Plume précise qu’il ne s’agit pas d’une signature numérique à certificat.
- [x] **GP-11 — « Taille e-mail (moins de 5 Mo) »** : premier choix, par défaut, de PDF → Compresser ; Plume dit si l’objectif est atteint.
- [x] **GP-12 — Fusionner les papiers d’un dossier** : éditeur PDF → onglet Pages → Fusionner (choisir, ordonner, un seul PDF).

## 3. Le scanner « marche tout seul »

- [x] **GP-13 — Détection automatique des bords (V6-07)** : coins proposés après chaque photo et sur « Régler la perspective » ; rien n’est appliqué sans « Appliquer le redressement ». *Méthode simple (feuille claire sur fond plus sombre) : un fond clair n’est pas détecté, la pose manuelle reste disponible.*
- [x] **GP-14 — Photo prise toute seule quand c’est net (V6-08)** : case « Photo automatique » ; déclenche quand l’image est immobile, nette et qu’une feuille est visible ; il faut tourner la page avant la suivante. *Seuils à calibrer sur webcams et téléphones réels (V6-02).*
- [x] **GP-15 — Mode « dossier »** : plusieurs pages dans un seul PDF nommé (jusqu’à 25) ; avec la photo automatique, il suffit de tourner les pages.
- [ ] **GP-16 — « Rendre lisible »** : un bouton qui enchaîne redressement, noir et blanc net et OCR.

## 4. Le petit plus qui distingue Plume

- [ ] **GP-17 — « Explique-moi ce courrier »** : résumé en langage clair, en local, à partir du projet de décodeur de courrier. *Sans envoi de données ; pas de dossier médical.*
- [ ] **GP-18 — Mode école** : règle de lecture, gros boutons, profil élève sans réglages. Polices scolaires : déjà présentes.
- [ ] **GP-19 — Aide intégrée** : « ? » par outil avec mini-animation et première visite en quatre étapes. Aujourd’hui : info-bulles partout et guide « Découvrir Plume » en six étapes.

## 5. Un seul écran de réglages, en clair

- [ ] **GP-20** — Taille de l’interface (normale, grande, très grande) ; thème clair/sombre (déjà présent dans la barre de titre).
- [ ] **GP-21** — Dossier et format d’enregistrement par défaut (Word, PDF ou les deux).
- [ ] **GP-22** — Langue de l’OCR et du correcteur.
- [ ] **GP-23** — Ordinateur partagé : effacer l’historique et les copies en sortant. Aujourd’hui : mode confidentiel par défaut et « Tout effacer de cet appareil » sur l’accueil.
- [ ] **GP-24** — Mises à jour automatiques ou manuelles.

## Tests

`python3 tests/grand_public.py` (accueil, courriers, Envoyer, historique, sauvegarde visible, récupération) et
`node tests/scanner_geometry.js` (bords, netteté, mouvement), `node tests/grammaire.js` (fautes trouvées, phrases justes intactes).
