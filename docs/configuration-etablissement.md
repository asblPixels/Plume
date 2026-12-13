# Configuration centrale d’un établissement (plume-config.json)

Pour les écoles, CPAS, bibliothèques et espaces publics numériques (EPN) qui installent l’application Plume pour ordinateur sur plusieurs postes. Un seul fichier, `plume-config.json`, impose les réglages et distribue les modèles. **Plume Online (navigateur) et l’application pour téléphone ignorent ce fichier.**

## Où placer le fichier

Plume prend le premier fichier trouvé :

1. le chemin donné par la variable d’environnement `PLUME_CONFIG` ;
2. à côté du fichier `.AppImage` (Linux, AppImage) ;
3. à côté de `Plume.exe`, dans le dossier d’installation (Windows : souvent `C:\Program Files\Plume`) ;
4. dans le dossier `resources` de l’installation ;
5. dans un dossier commun : `C:\ProgramData\Plume\` (Windows), `/etc/plume/` (Linux), `/Library/Application Support/Plume/` (macOS).

Les chemins relatifs (modèles, logo) partent du dossier du fichier. Le fichier est lu au démarrage de Plume.

## Exemple

```json
{
  "copieDeSecours": false,
  "misesAJour": "manuel",
  "dossier": "D:\\Eleves",
  "etablissement": {
    "nom": "EPN de Boussu",
    "adresse": "Rue de l’Église 1\n7300 Boussu",
    "telephone": "065 00 00 00",
    "email": "epn@exemple.be",
    "site": "www.exemple.be",
    "pied": "Asbl — BCE 0000.000.000",
    "logo": "logo.png"
  },
  "modeles": [
    { "nom": "Courrier officiel", "fichier": "modeles/courrier.docx", "description": "Avec en-tête et signature" }
  ],
  "kiosque": false,
  "dossiersAutorises": ["D:\\Eleves", "E:\\"]
}
```

| Clé | Valeurs | Effet |
| --- | --- | --- |
| `copieDeSecours` | `true` / `false` | Copie de secours des documents sur le poste, imposée. |
| `misesAJour` | `"auto"` / `"manuel"` | Mises à jour automatiques ou seulement par « Mettre à jour maintenant ». |
| `dossier` | `"documents"`, `"bureau"`, `"dernier"` ou un chemin complet | Dossier proposé par « Enregistrer sous » (et pour les scans). |
| `etablissement` | `nom`, `adresse`, `telephone`, `email`, `site`, `pied`, `logo` (PNG, JPEG, GIF ou WebP, 2 Mo au plus) | « Courrier à en-tête » dans Fichier › Nouveau. |
| `modeles` | liste de `{ "nom", "fichier", "description" }` (.docx, .dotx, .odt, .ott, .rtf, .html, .md, .txt ; 10 Mo au plus) | Modèles proposés dans l’accueil et Fichier › Nouveau. Le modèle n’est jamais modifié : on enregistre une copie. |
| `kiosque` | `true` / `false` | Session d’invité (EPN) : rien n’est gardé, tout est effacé à la fermeture (documents récents, copies, nom, réglages, cache). |
| `dossiersAutorises` | liste de chemins complets | Enregistrement refusé en dehors de ces dossiers. |

Une valeur invalide est ignorée ; la liste des erreurs apparaît dans Fichier › Préférences › « Réglages de votre établissement ».
