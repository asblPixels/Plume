# Plume V6 — feuille de route proposée

Établie le 11 décembre 2026 depuis la V5.5.0. Il s’agit d’un backlog proposé, pas de fonctions déjà développées ni d’une promesse de tout livrer dans une seule version. La version publiée reste la 5.5.0. Priorité : Online et Windows ; autres plateformes au rythme mensuel.

## Références de comparaison

Microsoft Word pour le traitement de texte et l’interopérabilité, Adobe Acrobat Pro pour le PDF professionnel, et la famille des applications de numérisation pour le scanner. Les éditions commerciales, systèmes et licences font varier leurs capacités. Ce tableau mesure les points à approfondir dans Plume, pas des absences prétendues chez tous les concurrents.

| Domaine | Déjà présent dans Plume 5.5 | Écart ou vérification à traiter |
|---|---|---|
| Rédaction | Styles, tableaux, images, sections, colonnes, notes, commentaires, suivi et publipostage | Fidélité des documents complexes et des allers-retours ; profondeur des révisions de format et des objets |
| Word/OOXML | Import/export, îlots et conservation d’éléments d’origine | Corpus reproductible et recette Word/LibreOffice, absence de pertes silencieuses, polices et champs complexes |
| PDF | Annotations, pages, formulaires, retouches, OCR, compression et protection | Réédition avancée des paragraphes, polices complexes, signatures numériques, accessibilité et conformité validée |
| Masquage | Traitement dédié des pages concernées | Contrôle indépendant du contenu résiduel, des objets, métadonnées et pièces jointes |
| Archivage | Préparation PDF/A basique | Validation formelle avec un moteur reconnu, rapport et blocage de l’étiquette « conforme » en cas d’échec |
| Signature | Signature visuelle | Signature et validation par certificat ; une signature dessinée n’est pas une signature qualifiée |
| Scanner | Photo/webcam, cadrage, quatre coins, réglages, PDF et OCR | Détection automatique des bords, prise automatique, netteté/reflets, recto-verso et matériel physique |
| Partage | Téléchargement et partage système lorsqu’il est disponible | Transfert consenti smartphone/PC, destinataires et confirmation de transfert ; pas de synchronisation implicite |
| Fiabilité | Tests ciblés, protections de fermeture et budgets de travail | Recette physique, reprise après incident, gros documents, mémoire réelle et performance |

## P0 — fiabilité et sécurité, avant toute course aux fonctions

- [x] **V6-01 — Installation sans perte.** *(fait : demande de fermeture normale, Réessayer/Annuler avant toute modification ; recette Windows réelle à faire dans V6-02)* Remplacer `taskkill /F` dans l’installeur et le désinstalleur par un contrôle d’application ouverte et une fermeture normale/annulation. Critère : un document modifié ne disparaît pas lors d’une mise à niveau ; refus d’installer possible sans modifier l’installation.
- [ ] **V6-02 — Recette physique.** Windows 10/11, plusieurs webcams, Android/iPhone, permissions acceptées/refusées, partage et réseau absent. Critère : matrice datée, scénarios reproductibles et solutions de repli vérifiées.
- [ ] **V6-03 — Récupération de session scanner facultative.** Conservation locale sur consentement, durée limitée, effacement explicite et mode ordinateur partagé. Critère : récupération après fermeture anormale sans téléversement et suppression vérifiable.
- [ ] **V6-04 — Contre-expertise PDF sensible.** Masquage, chiffrement et export sur corpus comportant objets, couches, formulaires, pièces jointes et métadonnées. Critère : lecture/extraction indépendante et rapport des limites, sans qualification « certifié » injustifiée.
- [ ] **V6-05 — Distribution vérifiable.** *(en partie : une mise à jour téléchargée altérée sur le disque n’est plus servie, retour à la version installée ; manifeste signé à étudier)* Signature des exécutables lorsqu’elle est configurée et étude de manifestes de mise à jour signés. Critère : identité de l’éditeur et intégrité contrôlées, refus d’un fichier altéré, retour à une version utilisable.
- [ ] **V6-06 — Ressources mesurées.** Limites de décodage, annulation et traitement par pages sur appareils modestes. Critère : mesures de pic mémoire/temps publiées ; ne pas confondre budget des copies et RAM totale.

## P1 — cœur fonctionnel de la V6

- [ ] **V6-07 — Bords et cadrage automatiques.** Proposition locale de quatre coins avec correction manuelle toujours disponible. Critère : corpus incluant fonds clairs/sombres, tickets, documents inclinés et absence de document ; aucun cadrage imposé sans contrôle.
- [ ] **V6-08 — Capture guidée.** Netteté, exposition, reflets, ombres et stabilité ; capture automatique activable et déclenchement manuel conservé. Critère : refuser une fausse certitude de qualité et expliquer simplement quoi corriger.
- [ ] **V6-09 — OCR guidé.** Orientation automatique, nettoyage adapté, choix de langue/pages et affichage des zones incertaines à relire. Critère : précision mesurée sur corpus français/anglais avec noms, accents, montants et tableaux ; source conservée.
- [ ] **V6-10 — Lots, recto-verso et dossiers.** Plusieurs documents, séparation, ordre, noms cohérents et export individuel/groupé. Critère : reprise et annulation sans mélanger ni écraser les documents.
- [ ] **V6-11 — Corpus Word mesurable.** Compléter la qualification des styles, listes, sections, en-têtes/pieds, tableaux, champs, graphiques, équations, révisions de texte/format/collage et îlots. Critère : documents de test légaux, audit OOXML et recette manuelle Word/LibreOffice ; toute limite affichée.
- [ ] **V6-12 — Ergonomie par tâche.** Rédiger / PDF / Scanner ; options avancées repliables, retour central, clavier et tactile. Critère : parcours observés sur écrans étroits et grands écrans, libellés compréhensibles et absence d’actions sans effet.
- [ ] **V6-13 — Composants externes maîtrisés.** Détection et choix d’installation des moteurs réellement nécessaires, dont qpdf lorsque pertinent. Critère : provenance, empreinte/signature, licence, annulation, espace disque et état final vérifiés ; aucune intégration annoncée seulement parce qu’un exécutable existe.

## P2 — extension professionnelle après stabilisation

- [ ] **V6-14 — Transfert smartphone/PC.** Appairage explicite, QR temporaire, expiration et confirmation du destinataire ; architecture locale ou relayée à étudier. Critère : aucune publication publique implicite ; exigences réseau et traitement des données expliqués.
- [ ] **V6-15 — PDF/A et accessibilité PDF.** Validation réelle PDF/A, analyse des balises, ordre de lecture, alternatives et critères PDF/UA pris en charge. Critère : rapport de validation par fichier ; jamais « conforme » sur simple ajout de métadonnées.
- [ ] **V6-16 — Signatures numériques.** Signature/validation par certificat avec bibliothèques éprouvées, gestion des modifications invalidantes et des informations de confiance. Critère : contre-vérification indépendante ; ne pas revendiquer une signature qualifiée sans infrastructure et conditions requises.
- [ ] **V6-17 — Édition PDF approfondie.** Texte multiligne, polices, paragraphes, images et tableaux ; préserver le contenu non modifié. Critère : résultats comparés à un corpus et opérations non prises en charge signalées.
- [ ] **V6-18 — Documents pratiques.** Tickets/factures/formulaires, extraction locale structurée, modèles et export CSV. Critère : valeurs incertaines à confirmer ; aucune donnée sensible envoyée sans choix explicite.
- [ ] **V6-19 — Scanner matériel Windows.** Étudier WIA/TWAIN et chargeurs recto-verso. Critère : matériel réel, pilotes et annulation testés ; distinguer webcam et scanner physique.

## Différenciation utile

L’objectif est de réunir rédaction, numérisation, OCR et PDF dans un parcours simple, local et accessible, avec les usages scolaires de Plume. Word et Acrobat disposent eux aussi de fonctions locales ; l’avantage ne doit pas reposer sur une comparaison inexacte. La profondeur, la fidélité et l’ergonomie doivent être démontrées par des cas d’usage.

## Nettoyage associé

- [x] Retirer les ressources saisonnières inutilisées après vérification des références. *(`docs/noel.png` retiré ; le thème de fin d’année du démarrage reste volontaire)*
- [ ] Harmoniser les documents contradictoires, les niveaux de compatibilité et les termes « complet », « intégral », « conforme ».
- [ ] Remplacer les chemins personnels des tests par des fixtures reproductibles ; conserver les tests. *(chemins personnels remplacés par `$PLUME_TEST_DIR` ; le corpus lui-même reste à constituer)*
- [ ] Étudier la consolidation des parcours PDF existants avant de supprimer un moteur encore chargé.
- [ ] Préserver les licences, crédits, releases et données de référence.

## Règles de réalisation

Pas d’exécution automatique des macros. Pas de copie de ressources Microsoft/Adobe. Pas de suppression de fonctionnalité sans remplacement validé. Pas de promesse universelle ni de 100 % de fidélité. Chaque fonction annoncée doit indiquer son périmètre, ses dépendances et ses preuves. Les éléments non cochés restent à prévoir.

[Bilan historique et recommandations](bilan-plume-1.0-5.5.md) · [Feuille de route grand public](feuille-de-route-grand-public.md)
