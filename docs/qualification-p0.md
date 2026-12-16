# Qualification P0 — Plume V8.2 candidate

Version stable : 8.1.0. Aucun changement de version ni publication dans cette PR.

| Domaine | Contrôles écrits | Qualification restante |
| --- | --- | --- |
| Sauvegarde | Création, remplacement, erreurs simulées | NTFS, ACL, fichiers verrouillés, réseau |
| IPC | Origines autorisées et refusées | Electron réel, iframe, navigation, permissions |
| Manifeste | Chemins, tailles, doublons, empreintes | Corpus réel, arborescence et fichiers non listés |
| Signature | Ed25519, altération, mauvaise clé | Provisionnement, publication et démarrage signés |
| Activation | Corruption, interruption, restauration | Redémarrage réel, concurrence, panne disque |
| Téléchargement | Limites, hash, nettoyage | Electron net.fetch, délais, coupure réseau |
| Historique | Ordre numérique, persistance, corruption | Cohérence activation/historique, suppression locale |
| Conversion | Profil temporaire, délai, taille | LibreOffice réel, formats, documents malveillants |

## Portes de sortie
- CI PDS Windows/Linux verte sur le dernier commit.
- Suite Online complète verte ; dernier échec connu à diagnostiquer.
- Tests manuels Windows et validation de la récupération.
- Revue du code et des fichiers réellement embarqués.
- Clé publique et publication signée qualifiées avant toute revendication de sécurité cryptographique active.
- Construction finale sur demande, vérification de l'installateur, puis publication.

## Risques résiduels
La clé de production est absente. Le mode transitoire reste non authentifié. Le seuil local ne résiste pas à la suppression de son fichier par un administrateur. Les profils LibreOffice ne constituent pas une sandbox OS. Les limites réseau ne remplacent pas des délais globaux. Les signatures de manifestes ne remplacent pas Authenticode. Les tests unitaires ne certifient pas le comportement réel.
