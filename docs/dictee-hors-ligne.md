# Dictée locale Vosk (FR, NL, EN, DE)

Plume bureau privilégie Vosk si le module et le modèle correspondant à la langue
du document sont présents. Sous Windows, System.Speech reste le moteur de secours
local. Aucun lancement de reconnaissance web dans Plume bureau. La version web ne dispose pas de ce moteur. Les versions mobiles ont un pont natif distinct, en cours de qualification : [guide mobile](dictee-mobile.md).

## Préparation des ressources (atelier, une fois)

Le code de dictée est intégré. Les quatre runtimes autonomes ont été qualifiés par la CI de la PR 116 : Windows x64 (dans `resources/dictation` de l’application empaquetée), Linux x64, macOS Intel et Apple Silicon (archives extraites et quatre modèles chargés). La chaîne de fabrication des distributions Linux et macOS prépare maintenant ces ressources sur les architectures natives ; la nouvelle qualification des paquets DEB/RPM et DMG reste à confirmer. Le moteur Linux utilise PortAudio du système (`libportaudio.so.2`). Les quatre modèles sont utilisés localement, sans Python à installer.
Le chemin de base est le dossier `dictation` dans le dossier utilisateur de
Plume (Electron `app.getPath('userData')`).

- Windows : en général `%APPDATA%\Plume\dictation`.
- Linux : en général `~/.config/Plume/dictation` (dépend de XDG_CONFIG_HOME).
- macOS : en général `~/Library/Application Support/Plume/dictation`.

Le paquet de test `plume-dictation-offline-windows-x64` produit par GitHub Actions
contient le moteur autonome `runtime/plume-speech.exe`, ses bibliothèques et
les quatre modèles. Il est prioritaire sur le venv. Sur Windows x64, lorsque
la qualification réussit, le dossier complet de l'artefact peut être placé dans
`dictation` sans installer Python sur le PC. Il ne faut pas copier seulement l'EXE
ni écraser une installation existante. Il s'agit d'un artefact de recette,
pas d'une release ni d'un installateur. Le même processus de préparation est utilisé par le build Windows ; la CI de dictée vérifie aussi le contenu de l’application empaquetée, sans générer d’installateur. Le manifeste `runtime/runtime-manifest.json`
énumère les composants, tailles et SHA-256 du runtime ; les modèles conservent
leurs provenances. La CI teste les quatre langues via l'EXE avec PATH isolé,
sans micro, avant publication de l'artefact. Les licences et métadonnées des
roues de construction sont conservées dans `runtime/third-party/`.
La signature des binaires et la recette de l’installateur Windows sur un PC réel restent ouvertes.

Plume empaqueté reconnaît également un paquet complet fourni dans le dossier
`resources/dictation` de l'application. Pour la langue choisie, il privilégie ce
paquet si le moteur, le manifeste de runtime, les fichiers du modèle et sa
provenance sont présents. Un paquet absent ou incomplet laisse fonctionner les
moteurs existants dans le dossier utilisateur. Le contrôle de présence n'est pas
une signature cryptographique : la préparation et la distribution du paquet
restent de la responsabilité du processus de publication. Le build Windows copie le dossier complet dans les ressources de Plume, sans changer le script de l’installateur. Il échoue si le contrôle du paquet ou le chargement d’une des quatre langues échoue.

L’artefact de recette `plume-dictation-offline-linux-x64` contient une archive
`.tar.gz` qui préserve les permissions exécutables et les liens du runtime. La CI
Ubuntu 22.04 x64 construit le moteur, le teste après extraction de l'archive
et publie l'archive seulement en cas de succès. Le manifeste indique la
plateforme, la version de libc du build et la dépendance PortAudio.
Cette recette ne valide ni les autres distributions, ni la prise de son réelle,
ni l'intégration dans les paquets Linux de Plume.
Les deux CI macOS construisent et vérifient indépendamment les archives
`plume-dictation-offline-macos-x64` et `plume-dictation-offline-macos-arm64`.
Les archives macOS et Linux ont été publiées après succès de leurs contrôles.
Les builds Linux et macOS intègrent désormais les ressources vocales dans
`resources/dictation` (sur Mac : `Plume.app/Contents/Resources/dictation`).
La CI de distribution vérifie le moteur et les quatre langues après extraction
des DEB et RPM et après montage en lecture seule des DMG natifs Intel/ARM64.
Les DEB et RPM déclarent la dépendance PortAudio ; le Snap déclare la permission
`audio-record` et la bibliothèque à embarquer. AppImage dépend toujours de
PortAudio sur le système ; Flatpak dispose de la permission audio, mais sa
bibliothèque dans le bac à sable reste à qualifier. Les essais réels AppImage,
Snap et Flatpak, la signature/notarisation macOS et la recette micro restent
ouverts. Les nouveaux paquets ne sont pas déclarés livrés avant leur CI.

Structure attendue (le venv est une solution de secours) :

```
dictation/
  runtime/
    plume-speech.exe    (Windows x64, avec _internal/)
    plume-speech        (Linux x64 / macOS, avec _internal/)
    runtime-manifest.json
  venv/                 (facultatif, si runtime absent)
    Scripts/python.exe
    bin/python
  models/
    fr/conf/model.conf
    nl/conf/model.conf
    en/conf/model.conf
    de/conf/model.conf
```

Chaque dossier de langue doit contenir l'intégralité du modèle décompressé, et
non seulement le fichier de configuration indiqué. Modèles légers conseillés
(Apache-2.0 selon leur catalogue) :

| Français | Néerlandais | Anglais | Allemand |
|---|---|---|---|
| vosk-model-small-fr-0.22 | vosk-model-small-nl-0.22 | vosk-model-small-en-us-0.15 | vosk-model-small-de-0.15 |

Sources : [catalogue des modèles Vosk](https://alphacephei.com/vosk/models),
[API Vosk](https://github.com/alphacep/vosk-api), [sounddevice](https://pypi.org/project/sounddevice/).
Le script `desktop/prepare-dictation-models.py` automatise la préparation des quatre
modèles sans modifier les installateurs. Depuis le dépôt (Python 3.11 ou plus récent) :

```sh
python desktop/prepare-dictation-models.py --directory "<dossier-dictation>" --download
```

Cette commande utilise le réseau explicitement à la préparation, jamais lors de la
dictée. Pour un atelier hors réseau, remplacer `--download` par `--archives "<dossier-des-ZIP>"`.
On peut préparer une seule langue avec `--languages nl`. Un modèle déjà présent n'est
jamais écrasé. Les ZIP sont téléchargés uniquement depuis Alpha Cephei, vérifiés
avant extraction par SHA-256, et les chemins et tailles d'extraction sont contrôlés.
Le fichier `plume-provenance.json` conserve le nom du modèle, sa licence et son
empreinte d'origine.

Les empreintes épinglées concordent avec les copies publiées par
[LocalStack](https://huggingface.co/localstack/vosk-models/tree/main) et les
[archives VoskModels](https://github.com/BartekReterski/VoskModels/releases/tag/v1).
Ce sont deux sources secondaires de contrôle d'intégrité, non des signatures
de l'auteur. La CI dédiée télécharge depuis l'auteur, charge chaque modèle
dans Vosk et traite du PCM silencieux avant de publier les modèles en artefact
`plume-dictation-models-fr-nl-en-de` (rétention 7 jours). Cette CI ne remplace
pas un essai microphone et ne distribue pas l'environnement Python.

Pour préparer les dépendances Python hors réseau en l'absence de runtime autonome, utiliser
les roues compatibles et leurs dépendances conservées localement :
`python -m pip install --no-index --find-links <dossier-roues> -r desktop/requirements-dictation.txt`
dans le venv du dossier de dictée. Les modèles ne sont jamais téléchargés par Plume.

## Utilisation

Dans un document, choisir la langue souhaitée, cliquer sur Dicter et autoriser
le microphone si demandé. Les mots reconnus sont insérés au curseur, les commandes
isolées de ponctuation suivent la langue du modèle. Après une pause entre les
phrases, les segments finalisés sont insérés. Arrêter en cliquant à nouveau.
Le flux de son reste en mémoire sur l'appareil ; aucun enregistrement audio
ni requête réseau de la part de ce module. Le micro s'arrête aussi au changement
de fenêtre ou de document. L'arrêt ne transmet pas les segments non finalisés.

## Recette à effectuer

- Windows 10/11, Linux, macOS : avec modèles et runtime réels, connexion coupée.
- Pour chaque langue, dicter du texte accentué, des commandes isolées, arrêter
  puis reprendre ; refuser le micro et retirer un modèle pour contrôler les erreurs.
- Mesurer la qualité des textes et la latence sur un PC modeste ; vérifier que le
  processus libère le micro à l'arrêt.
- Les tests unitaires simulent le flux audio et le protocole. La CI de modèles charge les quatre modèles réels et traite du silence ; elle ne prouve pas la qualité acoustique ni la disponibilité sur chaque architecture.
