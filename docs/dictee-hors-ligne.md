# Dictée locale Vosk (FR, NL, EN, DE)

Plume bureau privilégie Vosk si le module et le modèle correspondant à la langue
du document sont présents. Sous Windows, System.Speech reste le moteur de secours
local. Aucun lancement de reconnaissance web dans Plume bureau. La version web et
les versions mobiles ne disposent pas de ce module.

## Préparation des ressources (atelier, une fois)

Ce lot livre le code d'intégration, pas les binaires Python ni les modèles.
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
Préparer les roues et les modèles depuis ces sources en vérifiant leurs licences,
leur provenance et leurs empreintes avant distribution. Ne pas redistribuer de
binaires ou de modèles non vérifiés. Pour une préparation hors réseau, utiliser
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
- Les tests actuels simulent le flux audio et le protocole ; ils ne prouvent pas
  la qualité acoustique des modèles ni la disponibilité sur chaque architecture.
