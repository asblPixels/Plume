# Dictée locale Vosk (FR, NL, EN, DE)

Plume bureau privilégie Vosk si le module et le modèle correspondant à la langue
du document sont présents. Sous Windows, System.Speech reste le moteur de secours
local. Aucun lancement de reconnaissance web dans Plume bureau. La version web et
les versions mobiles ne disposent pas de ce module.

## Préparation des ressources (atelier, une fois)

Le code de dictée est intégré ; le runtime Python reste à préparer spécifiquement pour chaque système.
Utiliser un interpréteur Python compatible avec les roues Vosk/sounddevice
(Python 3.11 recommandé pour la recette ; selon la plateforme, PortAudio est requis).
Le chemin de base est le dossier `dictation` dans le dossier utilisateur de
Plume (Electron `app.getPath('userData')`).

- Windows : en général `%APPDATA%\Plume\dictation`.
- Linux : en général `~/.config/Plume/dictation` (dépend de XDG_CONFIG_HOME).
- macOS : en général `~/Library/Application Support/Plume/dictation`.

L'atelier prépare la structure suivante, avec les dépendances Python de
`desktop/requirements-dictation.txt` dans l'environnement virtuel :

```
dictation/
  venv/
    Scripts/python.exe   (Windows)
    bin/python          (Linux/macOS)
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

Pour préparer les dépendances Python hors réseau, utiliser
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
