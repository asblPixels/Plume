# Qualification P0 — Plume
Statut : candidat, non publié. Version stable inchangée.

| Domaine | Critère de validation |
| --- | --- |
| Sauvegarde | Création, remplacement, échec d'écriture et renommage ; original intact |
| IPC | Fenêtre principale autorisée ; iframe et origine externe refusées |
| Mise à jour | Rejet des chemins invalides, doublons, tailles et empreintes incorrectes |
| Conversion | DOCX, DOC, ODT, PDF, RTF ; échec et délai dépassé ; nettoyage |
| Windows | Fichier verrouillé, droits NTFS, lecteur réseau, chemins Unicode |
 
La CI PDS vérifie la syntaxe et les tests de sauvegarde sur Windows et Linux sans produire d'installateur. Les autres critères exigent encore des tests d'intégration.

## Risques résiduels
- Les manifestes ne sont pas signés : SHA-256 seul ne garantit pas leur provenance.
- Les profils temporaires LibreOffice ne constituent pas une sandbox OS.
- Les limites de taille ne bornent pas toutes les allocations réseau ou processus.
- La sauvegarde par renommage doit être qualifiée sur NTFS, notamment ACL, fichiers verrouillés et lecteurs réseau.
- Aucun changement de version avant validation.
