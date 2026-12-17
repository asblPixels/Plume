# Recette en atelier de Plume

Fiche à imprimer et à cocher, sur du matériel réel. Elle couvre ce que les tests automatiques ne peuvent pas vérifier : vrais PC, vrais scanners, vraies webcams, téléphones, lecteurs d'écran.

La recette physique V8-24 est confiée à Pixels ; cette fiche est conservée pour son retour. Les essais WIA/TWAIN (V8-15) sont reportés et ne bloquent pas le périmètre V8 actuel. Aucun essai n’est considéré comme réussi par défaut. La signature de l’EXE Windows est facultative ; relever les avertissements et vérifier les empreintes officielles.

Pour chaque essai : cocher **OK** ou **Problème**, et noter en quelques mots ce qui s'est passé (message affiché, étape bloquée, photo d'écran si possible). Un problème noté avec précision se corrige vite ; « ça ne marche pas » ne suffit pas.

Fichiers à utiliser : l’installateur Windows de la version à qualifier (artefact de compilation ou [publication officielle](https://github.com/asblPixels/Plume/releases/latest)) et Plume Online. Noter la version exacte, l’empreinte et la provenance dans la fiche. La distribution Windows utilise uniquement l’installateur.

| Date | Machine (marque, modèle, processeur, mémoire) | Système | Testeur |
|---|---|---|---|
| | | | |

---

## 1. Installation et mise à jour (Windows)

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 1.1 | Sur un PC où une version antérieure est installée, lancer l’installateur à qualifier | L'installation se termine ; Plume affiche la version attendue dans Fichier › À propos | ☐ | ☐ | |
| 1.2 | Après 1.1, ouvrir les documents récents | Les documents récents et les réglages de la version précédente sont toujours là | ☐ | ☐ | |
| 1.3 | Premier lancement de l'installateur téléchargé | Vérifier l’origine officielle et l’empreinte ; consigner l’état de signature et tout avertissement Windows | ☐ | ☐ | |
| 1.4 | Installation sur un PC qui n'a jamais eu Plume | Raccourci sur le bureau et dans le menu Démarrer ; Plume s'ouvre | ☐ | ☐ | |
| 1.5 | Double-cliquer sur un fichier .docx, puis sur un .pdf | Le fichier s'ouvre dans Plume si Plume a été choisi comme programme | ☐ | ☐ | |
| 1.6 | Désinstaller Plume (Paramètres › Applications) | Plume disparaît proprement, sans message d'erreur | ☐ | ☐ | |
| 1.7 | Vérifier une empreinte : `certutil -hashfile Plume-Setup-VERSION-x64.exe SHA256` | Le résultat est identique à la ligne du fichier `SHA256SUMS.txt` | ☐ | ☐ | |

## 2. Anciens PC

À faire sur au moins un PC de plus de 8 ans (par exemple Core i3 de 2e génération, 4 à 6 Go de mémoire, disque SSD ou mécanique).

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 2.1 | Temps entre le double-clic et l'éditeur prêt à écrire (chronomètre) | Moins de 5 secondes avec SSD ; noter le temps exact | ☐ | ☐ | Temps : |
| 2.2 | Taper un texte de deux pages au clavier | Aucun retard visible à la frappe | ☐ | ☐ | |
| 2.3 | Ouvrir un PDF de 50 pages, faire défiler | Les pages s'affichent sans blocage de plus de 2 secondes | ☐ | ☐ | |
| 2.4 | Reconnaissance du texte (OCR) sur une page scannée | Terminé en moins d'une minute ; noter le temps | ☐ | ☐ | Temps : |
| 2.5 | Windows 10 (pas seulement Windows 11) | Tout fonctionne comme sur Windows 11 | ☐ | ☐ | |

## 3. Scanners et webcams

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 3.1 | Scanner une feuille avec un scanner à plat (noter la marque) | La page arrive dans Plume, droite et lisible | ☐ | ☐ | Modèle : |
| 3.2 | Scanner plusieurs feuilles avec un chargeur, recto-verso si possible | Toutes les pages, dans le bon ordre | ☐ | ☐ | Modèle : |
| 3.3 | Scanner avec la webcam intégrée d'un portable | Les bords de la feuille sont détectés ; le document est redressé | ☐ | ☐ | |
| 3.4 | Même essai avec une webcam USB | Idem ; on peut choisir la webcam si plusieurs sont branchées | ☐ | ☐ | Modèle : |
| 3.5 | Refuser l'accès à la caméra quand Windows le demande | Message clair dans Plume, pas d'écran figé | ☐ | ☐ | |
| 3.6 | Photo d'une feuille dans une pièce sombre, puis avec un reflet de lampe | Noter si le résultat reste lisible lors de la recette ; contrôler le cadrage (V8-10, V8-24) | ☐ | ☐ | |

## 4. Téléphones (Plume en ligne ou application)

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 4.1 | Android : ouvrir Plume en ligne, écrire un court texte, l'enregistrer | Le fichier est enregistré dans Téléchargements | ☐ | ☐ | Modèle : |
| 4.2 | Android : scanner une feuille avec l'appareil photo | Page redressée, PDF créé | ☐ | ☐ | |
| 4.3 | Android : refuser l'appareil photo | Message clair, l'application reste utilisable | ☐ | ☐ | |
| 4.4 | iPhone : mêmes essais 5.1 à 5.3 | Mêmes résultats | ☐ | ☐ | Modèle : |
| 4.5 | Tourner le téléphone (portrait, paysage) | L'interface reste lisible, rien n'est coupé | ☐ | ☐ | |

## 5. Sans Internet

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 5.1 | Couper le Wi-Fi et le câble, puis lancer Plume (version installée) | Plume s'ouvre et tout fonctionne | ☐ | ☐ | |
| 5.2 | Plume en ligne déjà ouvert une fois, puis réseau coupé et page rechargée | La page se recharge et fonctionne hors ligne | ☐ | ☐ | |
| 5.3 | Hors ligne : OCR, export PDF, ouverture d'un .docx | Tout fonctionne sans Internet | ☐ | ☐ | |

## 6. Arrêt brutal et kiosque

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 6.1 | Écrire un texte sans enregistrer, puis couper le courant (ou arrêt forcé) | Au redémarrage, Plume propose de récupérer le texte | ☐ | ☐ | |
| 6.2 | Mode kiosque ou établissement, puis arrêt forcé | Au redémarrage, Plume revient dans le même mode, sans données du précédent utilisateur | ☐ | ☐ | |

## 7. Lecteurs d'écran

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 7.1 | NVDA : parcourir le ruban avec Tab et les flèches | Chaque bouton est annoncé par son nom | ☐ | ☐ | |
| 7.2 | NVDA : écrire et relire un paragraphe | Le texte tapé est lu correctement | ☐ | ☐ | |
| 7.3 | Narrateur de Windows : ouvrir Fichier › Ouvrir et choisir un document | Le parcours est possible sans souris | ☐ | ☐ | |
| 7.4 | Android TalkBack : ouvrir un document dans Plume en ligne | Les boutons principaux sont annoncés | ☐ | ☐ | |

## 8. Allers-retours avec Word

À faire avec de vrais documents (courrier, CV, document avec tableau et image, document avec en-tête et numéros de page).

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 8.1 | Ouvrir dans Plume un .docx créé avec Word | Mise en page proche de Word : polices, marges, tableaux, images | ☐ | ☐ | |
| 8.2 | Modifier dans Plume, enregistrer en .docx, rouvrir dans Word | Word ouvre sans réparation ; les modifications sont là | ☐ | ☐ | |
| 8.3 | En-têtes, pieds de page et numéros de page | Conservés dans les deux sens | ☐ | ☐ | |
| 8.4 | Ancien fichier .doc (Word 97-2003) | Ouvert dans Plume, texte complet | ☐ | ☐ | |
| 8.5 | Exporter en PDF depuis Plume et comparer avec Word | Même nombre de pages, même mise en page | ☐ | ☐ | |

---

## Après la recette

Renvoyer la fiche remplie (ou ses photos) avec les fichiers qui ont posé problème, quand ils ne contiennent rien de personnel. Chaque problème devient une correction ; les essais réussis permettent de documenter puis valider dans la [feuille de route](feuille-de-route-v8-v10.md) la recette V8-24. V8-15 est reporté ; V9-10 (lecteurs d'écran) et V9-26 (banc de test en atelier) restent distincts.
