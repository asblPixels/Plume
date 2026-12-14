# Recette en atelier de Plume 8.0.0

Fiche à imprimer et à cocher, sur du matériel réel. Elle couvre ce que les tests automatiques ne peuvent pas vérifier : vrais PC, vrais scanners, vraies webcams, téléphones, lecteurs d'écran.

Pour chaque essai : cocher **OK** ou **Problème**, et noter en quelques mots ce qui s'est passé (message affiché, étape bloquée, photo d'écran si possible). Un problème noté avec précision se corrige vite ; « ça ne marche pas » ne suffit pas.

Fichiers à utiliser : la page [Plume 8.0.0](https://github.com/asblPixels/Plume/releases/tag/v8.0.0) (installateur `Plume-Setup-8.0.0-x64.exe` et version portable `Plume-8.0.0-x64-portable.zip`) et Plume en ligne.

| Date | Machine (marque, modèle, processeur, mémoire) | Système | Testeur |
|---|---|---|---|
| | | | |

---

## 1. Installation et mise à jour (Windows)

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 1.1 | Sur un PC où Plume 7.5.1 est installé, lancer `Plume-Setup-8.0.0-x64.exe` | L'installation se termine ; Plume s'ouvre en 8.0.0 (Fichier › À propos) | ☐ | ☐ | |
| 1.2 | Après 1.1, ouvrir les documents récents | Les documents récents et les réglages de la 7.5.1 sont toujours là | ☐ | ☐ | |
| 1.3 | Premier lancement de l'installateur téléchargé | Windows affiche « Windows a protégé votre ordinateur » ; « Informations complémentaires » puis « Exécuter quand même » permet d'installer | ☐ | ☐ | |
| 1.4 | Installation sur un PC qui n'a jamais eu Plume | Raccourci sur le bureau et dans le menu Démarrer ; Plume s'ouvre | ☐ | ☐ | |
| 1.5 | Double-cliquer sur un fichier .docx, puis sur un .pdf | Le fichier s'ouvre dans Plume si Plume a été choisi comme programme | ☐ | ☐ | |
| 1.6 | Désinstaller Plume (Paramètres › Applications) | Plume disparaît proprement, sans message d'erreur | ☐ | ☐ | |
| 1.7 | Vérifier une empreinte : `certutil -hashfile Plume-Setup-8.0.0-x64.exe SHA256` | Le résultat est identique à la ligne du fichier `SHA256SUMS.txt` | ☐ | ☐ | |

## 2. Version portable (clé USB)

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 2.1 | Décompresser `Plume-8.0.0-x64-portable.zip` sur une clé USB, lancer `Plume.exe` | Plume s'ouvre sans installation | ☐ | ☐ | |
| 2.2 | Écrire un document, l'enregistrer, fermer Plume | Un dossier `Donnees-Plume` apparaît à côté de `Plume.exe` | ☐ | ☐ | |
| 2.3 | Brancher la clé sur un autre PC et relancer `Plume.exe` | Réglages et documents récents retrouvés | ☐ | ☐ | |
| 2.4 | Sur un PC où Plume est aussi installé | La version portable et la version installée ne se mélangent pas leurs réglages | ☐ | ☐ | |

## 3. Anciens PC

À faire sur au moins un PC de plus de 8 ans (par exemple Core i3 de 2e génération, 4 à 6 Go de mémoire, disque SSD ou mécanique).

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 3.1 | Temps entre le double-clic et l'éditeur prêt à écrire (chronomètre) | Moins de 5 secondes avec SSD ; noter le temps exact | ☐ | ☐ | Temps : |
| 3.2 | Taper un texte de deux pages au clavier | Aucun retard visible à la frappe | ☐ | ☐ | |
| 3.3 | Ouvrir un PDF de 50 pages, faire défiler | Les pages s'affichent sans blocage de plus de 2 secondes | ☐ | ☐ | |
| 3.4 | Reconnaissance du texte (OCR) sur une page scannée | Terminé en moins d'une minute ; noter le temps | ☐ | ☐ | Temps : |
| 3.5 | Windows 10 (pas seulement Windows 11) | Tout fonctionne comme sur Windows 11 | ☐ | ☐ | |

## 4. Scanners et webcams

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 4.1 | Scanner une feuille avec un scanner à plat (noter la marque) | La page arrive dans Plume, droite et lisible | ☐ | ☐ | Modèle : |
| 4.2 | Scanner plusieurs feuilles avec un chargeur, recto-verso si possible | Toutes les pages, dans le bon ordre | ☐ | ☐ | Modèle : |
| 4.3 | Scanner avec la webcam intégrée d'un portable | Les bords de la feuille sont détectés ; le document est redressé | ☐ | ☐ | |
| 4.4 | Même essai avec une webcam USB | Idem ; on peut choisir la webcam si plusieurs sont branchées | ☐ | ☐ | Modèle : |
| 4.5 | Refuser l'accès à la caméra quand Windows le demande | Message clair dans Plume, pas d'écran figé | ☐ | ☐ | |
| 4.6 | Photo d'une feuille dans une pièce sombre, puis avec un reflet de lampe | Noter si le résultat reste lisible ; sert à régler la capture guidée (V8-11) | ☐ | ☐ | |

## 5. Téléphones (Plume en ligne ou application)

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 5.1 | Android : ouvrir Plume en ligne, écrire un court texte, l'enregistrer | Le fichier est enregistré dans Téléchargements | ☐ | ☐ | Modèle : |
| 5.2 | Android : scanner une feuille avec l'appareil photo | Page redressée, PDF créé | ☐ | ☐ | |
| 5.3 | Android : refuser l'appareil photo | Message clair, l'application reste utilisable | ☐ | ☐ | |
| 5.4 | iPhone : mêmes essais 5.1 à 5.3 | Mêmes résultats | ☐ | ☐ | Modèle : |
| 5.5 | Tourner le téléphone (portrait, paysage) | L'interface reste lisible, rien n'est coupé | ☐ | ☐ | |

## 6. Sans Internet

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 6.1 | Couper le Wi-Fi et le câble, puis lancer Plume (version installée) | Plume s'ouvre et tout fonctionne | ☐ | ☐ | |
| 6.2 | Plume en ligne déjà ouvert une fois, puis réseau coupé et page rechargée | La page se recharge et fonctionne hors ligne | ☐ | ☐ | |
| 6.3 | Hors ligne : OCR, export PDF, ouverture d'un .docx | Tout fonctionne sans Internet | ☐ | ☐ | |

## 7. Arrêt brutal et kiosque

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 7.1 | Écrire un texte sans enregistrer, puis couper le courant (ou arrêt forcé) | Au redémarrage, Plume propose de récupérer le texte | ☐ | ☐ | |
| 7.2 | Mode kiosque ou établissement, puis arrêt forcé | Au redémarrage, Plume revient dans le même mode, sans données du précédent utilisateur | ☐ | ☐ | |

## 8. Lecteurs d'écran

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 8.1 | NVDA : parcourir le ruban avec Tab et les flèches | Chaque bouton est annoncé par son nom | ☐ | ☐ | |
| 8.2 | NVDA : écrire et relire un paragraphe | Le texte tapé est lu correctement | ☐ | ☐ | |
| 8.3 | Narrateur de Windows : ouvrir Fichier › Ouvrir et choisir un document | Le parcours est possible sans souris | ☐ | ☐ | |
| 8.4 | Android TalkBack : ouvrir un document dans Plume en ligne | Les boutons principaux sont annoncés | ☐ | ☐ | |

## 9. Allers-retours avec Word

À faire avec de vrais documents (courrier, CV, document avec tableau et image, document avec en-tête et numéros de page).

| # | Essai | Résultat attendu | OK | Problème | Remarques |
|---|---|---|---|---|---|
| 9.1 | Ouvrir dans Plume un .docx créé avec Word | Mise en page proche de Word : polices, marges, tableaux, images | ☐ | ☐ | |
| 9.2 | Modifier dans Plume, enregistrer en .docx, rouvrir dans Word | Word ouvre sans réparation ; les modifications sont là | ☐ | ☐ | |
| 9.3 | En-têtes, pieds de page et numéros de page | Conservés dans les deux sens | ☐ | ☐ | |
| 9.4 | Ancien fichier .doc (Word 97-2003) | Ouvert dans Plume, texte complet | ☐ | ☐ | |
| 9.5 | Exporter en PDF depuis Plume et comparer avec Word | Même nombre de pages, même mise en page | ☐ | ☐ | |

---

## Après la recette

Renvoyer la fiche remplie (ou ses photos) avec les fichiers qui ont posé problème, quand ils ne contiennent rien de personnel. Chaque problème devient une correction ; les essais réussis permettent de cocher dans la [feuille de route](feuille-de-route-v8-v10.md) les points V8-15 (scanners), V8-24 (recette physique), V9-10 (lecteurs d'écran) et V9-26 (banc de test en atelier).
