# Signature Windows de Plume

Objectif : supprimer l'avertissement SmartScreen « Windows a protégé votre ordinateur » à l'installation de Plume.

La signature est gratuite grâce au programme open source de la **SignPath Foundation**. La compilation (`.github/workflows/build.yml`) est déjà prête : elle signe automatiquement dès que le secret `SIGNPATH_API_TOKEN` est présent. Sans ce secret, tout continue de fonctionner, sans signature.

## Ce qui est signé

1. `Plume.exe` (l'application), **avant** d'être placé dans l'installateur et dans la version portable.
2. `Plume-Setup-x.y.z-x64.exe` (l'installateur).

Après chaque signature, la compilation vérifie que la signature est valide. Sinon, elle s'arrête.

## Mise en place (une seule fois)

1. **Demande** : remplir le formulaire de la SignPath Foundation (https://signpath.org) pour le projet `asblPixels/Plume` (licence MIT, compilé par GitHub Actions).
2. **Après acceptation**, dans SignPath :
   - connecter le dépôt GitHub (*Trusted Build System* : GitHub.com) ;
   - créer le projet `plume` avec la politique de signature `release-signing` ;
   - créer les deux configurations d'artefact ci-dessous, avec les slugs `application` et `installateur`.
3. **Dans GitHub** (Settings → Secrets and variables → Actions) :
   - secret `SIGNPATH_API_TOKEN` : jeton API d'un utilisateur CI SignPath (rôle *Submitter*) ;
   - variable `SIGNPATH_ORGANIZATION_ID` : identifiant de l'organisation SignPath ;
   - facultatif : `SIGNPATH_PROJECT_SLUG` et `SIGNPATH_POLICY_SLUG`, si d'autres noms que `plume` et `release-signing` ont été choisis.
4. Publier une version (tag `v*`) : chaque demande de signature doit être approuvée dans SignPath par un approbateur.

### Configuration d'artefact `application`

```xml
<?xml version="1.0" encoding="utf-8"?>
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <zip-file>
    <pe-file path="Plume.exe">
      <authenticode-sign/>
    </pe-file>
  </zip-file>
</artifact-configuration>
```

### Configuration d'artefact `installateur`

```xml
<?xml version="1.0" encoding="utf-8"?>
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <zip-file>
    <pe-file-set>
      <include path="Plume-Setup-*-x64.exe"/>
      <for-each>
        <authenticode-sign/>
      </for-each>
    </pe-file-set>
  </zip-file>
</artifact-configuration>
```

## Bon à savoir

- Même signé, un nouveau logiciel peut encore afficher SmartScreen pendant quelques jours, le temps que sa réputation se construise. L'avertissement disparaît ensuite.
- La SignPath Foundation exige la mention de la politique de signature dans le README (section « Signature du code »).
