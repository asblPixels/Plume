# Scanner documentaire de Plume 5.5

Depuis la carte **Scanner un document** :

1. Importez des images JPEG/PNG, utilisez **Photo au smartphone** ou autorisez la caméra/webcam.
2. Sélectionnez une page. Faites glisser sur l’image, puis choisissez **Recadrer la sélection**. Les champs en pourcentage permettent aussi un cadrage précis au clavier. Pour une photo prise en biais, choisissez **Régler la perspective**, placez les coins 1 à 4 dans l’ordre indiqué et appliquez le redressement. Les curseurs de luminosité et contraste disposent d’un aperçu ; **Appliquer les réglages** les valide. Les commandes permettent aussi de tourner la photo, passer en gris ou en noir et blanc et changer l’ordre des pages.
3. Choisissez un nom, le format **A4** ou **Lettre**, et la qualité **Équilibré** ou **Compact**, puis **Créer le PDF**. Compact réduit les images à 1 600 pixels avec une compression JPEG plus forte ; vérifiez les petits caractères.
4. **Modifier dans Plume** ouvre le PDF dans l’éditeur existant. **Modifier et reconnaître le texte** ouvre directement les réglages OCR. Choisissez les pages et la langue, puis lancez la reconnaissance.
5. **Télécharger le PDF** enregistre une copie. **Partager / Envoyer** ouvre le partage du système lorsqu’il accepte les fichiers ; sinon, téléchargez et joignez le PDF à votre message.

## Données et limites

- Aucun envoi vers un serveur Plume. Les photos et le PDF restent en mémoire jusqu’au téléchargement, au partage volontaire ou à la fermeture.
- Autorisation de caméra nécessaire ; la caméra s’arrête à la fermeture, à l’ouverture du PDF et lorsque la page passe en arrière-plan.
- Budget de 80 Mo pour les copies JPEG, leurs originaux de travail et l’historique ; 25 pages maximum ; chaque image JPEG/PNG est limitée à 20 Mo et 60 mégapixels. Les copies de travail sont réduites à 2 200 pixels sur leur côté le plus long et réencodées en JPEG, sans reprendre les métadonnées EXIF.
- Les fichiers originaux ne sont pas modifiés. Les huit dernières opérations peuvent être annulées et rétablies. **Photo originale** restaure la copie de travail avant retouches ; le fichier source reste inchangé.
- Recadrage rectangulaire et correction manuelle de perspective à quatre coins. Les coins sont vérifiés avant traitement ; aucune détection automatique des bords n’est annoncée.
- Le partage n’est pas une synchronisation smartphone/PC et ne confirme pas la réception d’un message. Aucun transfert automatique entre appareils n’est inclus.
- **Annuler le traitement** interrompt import, redressement ou création PDF aux points d’annulation. Le décodage d’une photo déjà commencé peut devoir se terminer avant l’arrêt. Les pages sont conservées et aucun PDF incomplet n’est proposé.
- Le PDF contient des images des pages ; utilisez ensuite l’OCR pour produire un texte recherchable. La qualité dépend de la photo.
- Les tests de cette livraison simulent la caméra et le partage. La compatibilité matérielle avec chaque webcam, smartphone et application de partage n’est pas démontrée par ces tests ; utilisez l’import et le téléchargement si une API est indisponible.

## Validation

`tests/document_scanner.py` contrôle l’import de photos fictives, la rotation, le cadrage, les niveaux de gris, annuler/rétablir, l’export PDF relu avec pypdf, l’appel du partage simulé, une prise de vue avec caméra simulée et l’arrêt de la caméra avant édition PDF. Ces simulations ne remplacent pas la recette sur appareils physiques.

Les tests `scanner_geometry.js` et `scanner_55.py` vérifient le calcul de perspective, des pixels de sortie, les réglages image, les coins invalides, l’historique, les formats PDF, la réduction des images et les annulations.
