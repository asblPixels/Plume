# Préparer une diffusion séparée de Plume

Cette configuration reste inactive jusqu'à un déploiement volontaire sur un domaine dédié. Elle ne modifie ni GitHub Pages, ni les téléchargements, ni la licence MIT. Le dépôt public reste clonable. Les clients reçoivent toujours le JavaScript nécessaire à l’application.

## Vérification hors production

Dans une copie propre du dépôt avec Node 24, exécuter les commandes suivantes.

```sh
node outils/version.js --check
node --test tests/diffusion.test.js
node diffusion/preparer.cjs
node diffusion/verifier.cjs
```

La préparation crée un nouveau dossier diffusion/dist et refuse d'écraser un dossier existant. Seuls les fichiers du manifeste vérifiés par taille et SHA-256, le manifeste et sw.js sont copiés. Le manifeste ne prouve pas l'authenticité d'une version. Les notes et licences publiées dans docs restent accessibles. Ne pas publier la racine du dépôt.

Le vérificateur recrée une référence temporaire depuis le dépôt et compare chaque fichier, y compris sw.js et version.json. Il refuse les ajouts, omissions, liens et modifications. Wrangler lance ce contrôle depuis le dossier diffusion avant compilation. Lancer Wrangler depuis ce dossier. Pour reprendre après une erreur, conserver le dossier refusé à part et préparer une nouvelle distribution dans une copie propre.

Le Worker vérifie aussi chaque chemin demandé contre le manifeste embarqué. Cette vérification protège uniquement la future origine dédiée. Un fichier JavaScript légitimement distribué reste lisible par son destinataire.

## Préproduction

- Utiliser un domaine de test distinct à la racine, sans trafic des utilisateurs. Configurer la route Cloudflare Workers pour ce domaine et vérifier que l'identifiant 82741 est libre sur le compte. Ne pas modifier le site de l'association.
- Publier uniquement le Worker et ses assets avec la configuration wrangler.json de ce dossier. Le Worker doit précéder les assets pour toutes les routes. Ne pas exposer une seconde origine statique sans filtre.
- Vérifier le chargement à froid, la vidéo avec Range, le parcours hors ligne, l'installation, les mises à jour et les liens QR. Tester un client déclaré GPTBot sur /js/app.js (403), un navigateur sur / (200) et /robots.txt (200).
- Le seuil initial est de 15 000 requêtes par minute par IP et par point de présence. C'est une limite approximative pour les rafales, à calibrer avec plusieurs classes partageant la même IP. Un robot peut masquer son identité ou ralentir. Le filtre ne donne aucune garantie de confidentialité.
- Conserver les liens actuels avant la bascule. Recenser les URL GitHub Pages et Releases dans le bureau, les applications mobiles, les QR, le site et les versions déjà installées. Préparer un canal public pour les installateurs et publier une version de transition avec les nouvelles URL. Prévoir un parcours de récupération des documents locaux avant tout changement d'origine web.
- Tester la transition depuis une ancienne installation et depuis un profil web disposant de documents. Garder les anciennes adresses et la dernière distribution vérifiée comme solution de repli.
- Après accord explicite, réserver les futures sources à un dépôt privé, limiter les accès nominatifs et séparer les artefacts distribués. Les copies et forks existants ne sont pas repris.

## BLA

L'outil Blind LLM Agents ne contrôle pas les accès GitHub. Seule une prévisualisation facultative est prévue. Utiliser une installation locale contrôlée de bla-agents 3.10.12 sur une machine isolée et sans secrets. Depuis la racine, après préparation de la distribution, lancer `node diffusion/apercu-bla.cjs`. Le script transmet une copie temporaire de la distribution à la CLI, sans déployer de résultat. Il n'installe aucun paquet. Ne pas intégrer les transformations de BLA dans les téléchargements ou les mises à jour.

Références : [BLA](https://github.com/qybaihe/bla), [limitation Cloudflare](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/), [visibilité GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility).
