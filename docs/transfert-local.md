# Échanger un document entre deux appareils

Ouvrez **Fichier → Accueil → Échanger entre deux appareils**, ou cherchez « transfert » dans « Que voulez-vous faire ? ». Dans l’atelier PDF, le même outil se trouve dans **Outils → Échanger**.

## Du téléphone vers le PC

1. Connectez les deux appareils au même réseau Wi-Fi. Ils doivent pouvoir ouvrir Plume.
2. Sur le PC, choisissez **Recevoir un document** : un QR apparaît.
3. Scannez ce QR avec le téléphone et ouvrez le lien officiel Plume. Le téléphone affiche un QR de réponse.
4. Sur le PC, choisissez **Scanner le QR de l’autre appareil** et montrez le QR du téléphone à la webcam. Vous pouvez aussi choisir une image du QR depuis l’explorateur. Une saisie du lien est disponible dans les options avancées.
5. Comparez les **six chiffres** affichés sur les deux appareils et confirmez sur chacun, uniquement s’ils sont identiques.
6. Sur le téléphone, choisissez le document dans l’explorateur, puis **Envoyer le document choisi**.
7. Sur le PC, vérifiez le nom et la taille, cliquez sur **Accepter**, puis **Enregistrer le fichier vérifié** après réception.

Pour le sens inverse, choisissez **Envoyer un document** sur le PC. Le choix du fichier n’apparaît que sur l’appareil qui doit envoyer.

## Ce qui est vérifié

La connexion est chiffrée et directe entre les appareils, sans serveur relais configuré par Plume. Les deux QR échangent les données de connexion ; aucun contenu de document ni nom de fichier n’est dans le QR. Le lien temporaire utilise le fragment de l’adresse, puis Plume le retire de l’historique à l’ouverture.

La transmission commence après la confirmation du code sur les deux appareils **et** l’acceptation du fichier par le destinataire. Un contrôle d’intégrité vérifie le fichier reçu avant de proposer le téléchargement. Elle vérifie l’intégrité du transfert, sans certifier l’auteur ni le contenu du document. La réception n’ouvre pas le fichier automatiquement et n’écrase pas un document Plume.

## Limites et solutions de repli

- Un document par connexion, jusqu’à **32 Mio**. PDF, DOCX, DOCM, ODT, RTF, TXT, CSV, Markdown, PNG, JPEG et WebP.
- Le QR et la connexion expirent après environ cinq minutes. Après réception vérifiée, gardez la fenêtre ouverte jusqu’à l’enregistrement de la copie.
- Il faut des navigateurs compatibles avec le transfert direct et un réseau qui permet aux deux appareils de communiquer. Un Wi-Fi invité, une isolation des appareils, un VPN ou un pare-feu peuvent empêcher la connexion.
- La caméra est demandée uniquement par le bouton de lecture du QR, sans microphone. Elle s’arrête à la fermeture ou au passage en arrière-plan.
- L’import d’une image du QR est limité à 10 Mo et 12 mégapixels, contrôlés avant décodage. Choisissez une capture cadrée sur le code.
- Le premier chargement de Plume Online nécessite Internet. L’usage hors ligne suppose que Plume soit déjà disponible sur les deux appareils.
- Si la connexion échoue, fermez la fenêtre et utilisez **Télécharger / Partager** ou une clé USB. Les fichiers d’origine restent sur les appareils.
