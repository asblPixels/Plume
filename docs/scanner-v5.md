# Scanner documentaire — préparation V5

Prototype isolé de la version publiée. Depuis la carte **Scanner un document** :

1. Importez des images JPEG/PNG, utilisez **Photo au smartphone** ou autorisez la caméra/webcam.
2. Sélectionnez une page. Faites glisser sur l’image, puis choisissez **Recadrer la sélection**. Les commandes permettent aussi de tourner la photo, passer en gris ou en noir et blanc et changer l’ordre des pages.
3. Choisissez un nom, puis **Créer le PDF**.
4. **Modifier dans Plume** ouvre le PDF dans l’éditeur existant. L’OCR est accessible ensuite dans **Outils → OCR**.
5. **Télécharger le PDF** enregistre une copie. **Partager / Envoyer** ouvre le partage du système lorsqu’il accepte les fichiers ; sinon, téléchargez et joignez le PDF à votre message.

## Données et limites

- Aucun envoi vers un serveur Plume. Les photos et le PDF restent en mémoire jusqu’au téléchargement, au partage volontaire ou à la fermeture.
- Autorisation de caméra nécessaire ; la caméra s’arrête à la fermeture, à l’ouverture du PDF et lorsque la page passe en arrière-plan.
- 25 pages maximum ; chaque image JPEG/PNG est limitée à 20 Mo et 60 mégapixels. Les copies de travail sont réduites à 2 200 pixels sur leur côté le plus long et réencodées en JPEG, sans reprendre les métadonnées EXIF.
- Les fichiers originaux ne sont pas modifiés. Les retouches du prototype n’ont pas encore leur propre historique d’annulation : conservez les originaux et réimportez-les si nécessaire.
- Recadrage rectangulaire manuel ; pas de détection automatique des bords ni de correction de perspective annoncée.
- Le partage n’est pas une synchronisation smartphone/PC et ne confirme pas la réception d’un message. Aucun transfert automatique entre appareils n’est inclus.
- Le PDF contient des images des pages ; utilisez ensuite l’OCR pour produire un texte recherchable. La qualité dépend de la photo.
- Caméra physique sur Windows, Android et iOS, gestion des permissions et partage natif à valider sur ces appareils avant publication V5.

## Validation du prototype

`tests/document_scanner.py` contrôle l’import de photos fictives, la rotation, le cadrage, les niveaux de gris, l’export PDF relu avec pypdf, l’appel du partage simulé, une prise de vue avec caméra simulée et l’arrêt de la caméra avant édition PDF. Ces simulations ne remplacent pas la recette sur appareils physiques.
