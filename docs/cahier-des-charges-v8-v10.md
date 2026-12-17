# Cahier des charges Plume V8 → V10

Ce cahier des charges fixe **comment** les chantiers de la [feuille de route V8 → V10](feuille-de-route-v8-v10.md) doivent être réalisés et **à quoi on reconnaît qu’ils sont réussis**. Chaque exigence porte un identifiant (`CDC-…`), un critère d’acceptation vérifiable et, quand c’est utile, les chantiers de la feuille de route concernés.

Une exigence n’est satisfaite que si son critère est vérifié : par un test automatisé dans la CI quand c’est possible, sinon par la recette sur appareils réels (V8-24).

**Décision de périmètre du 17 décembre 2026.** Les cinq exigences suivantes ne conditionnent plus l’achèvement ni le calcul d’avancement de la V8 :

- V8-03 — Mode école
- V8-04 — Aide intégrée et visite guidée
- V8-11 — Capture automatique et contrôle de qualité
- V8-18 — Signatures numériques avancées
- V8-23 — Transfert smartphone–PC

Les fonctionnalités, le code, les tests et l’historique correspondants restent conservés. Une exigence retirée ne devient pas une exigence validée. Les versions antérieures à la V7 restent des archives ; aucun chantier de ces versions n’est rouvert. Les exigences V9 et V10 restent documentées séparément et ne comptent pas dans le bilan V8.

**Priorités et exclusions provisoires :** V8-15 (WIA/TWAIN et scanners matériels Windows) est reporté ; V8-24 (recette physique) est confié à Pixels et exclu du calcul actuel jusqu’à son retour, sans être validé. V8-22 est la priorité immédiate : simplification des tâches, options avancées repliables, retour central, navigation clavier et tactile, parcours en trois clics. La dictée locale reste essentielle. Le travail avance par lots de cinq étapes cohérentes. La signature de l’EXE Windows n’est pas obligatoire pour la V8 ; publication officielle et contrôle SHA-256 restent exigés.

---

## 1. Les six promesses de Plume

Toutes les versions doivent les tenir ; une fonction qui en casse une n’est pas publiée.

1. **Opérationnel tout de suite** : on arrive avec un problème de document, on repart avec la solution, sans chercher.
2. **Tout dans Plume** : aucun site ni logiciel tiers à aller chercher pour les tâches courantes.
3. **Simple et beau** : peu de choix visibles à la fois, une présentation soignée, l’esthétique sobre d’une application Windows moderne.
4. **Sans faute** : textes justes, cohérents et en bon français.
5. **Rapide et fluide** : chaque action répond immédiatement, même sur un vieux PC.
6. **Sûr et privé** : traitement local, rien n’est envoyé sans accord, aucune porte ouverte.

---

## 2. Simplicité et parcours

| ID | Exigence | Critère d’acceptation | Feuille de route |
|---|---|---|---|
| CDC-P01 | **Trois clics au plus** pour chaque tâche courante : écrire et enregistrer un courrier, remplir et signer un PDF, scanner une feuille, convertir Word ↔ PDF, réduire un PDF pour l’e-mail. | Parcours chronométrés dans un test automatisé : nombre de clics compté pour chaque tâche. | V8-22 |
| CDC-P02 | **Accueil par besoin** et non par outil : *Écrire un courrier*, *Remplir et signer*, *Envoyer un PDF par e-mail*, *Numériser*, *Convertir*. | Cinq personnes qui n’ont jamais vu Plume réussissent les cinq tâches sans aide. | V8-22 |
| CDC-P03 | **Barre « Que voulez-vous faire ? »** : on tape un mot (« réduire », « signer », « Word ») et l’action s’ouvre. | 30 requêtes usuelles trouvent la bonne action en premier résultat. | V8-22 |
| CDC-P04 | **Plume propose au bon moment** : PDF scanné → « Rendre le texte sélectionnable » ; fichier trop lourd → « Réduire pour l’e-mail » ; formulaire → « Remplir ». | Chaque cas déclenche la proposition dans un test ; aucune proposition n’apparaît deux fois si elle est refusée. | V8-01, V8-12 |
| CDC-P05 | **Un seul chemin par action** : les doublons de menus sont fusionnés ou cachés. | Inventaire des commandes sans doublon visible. | V8-22, V8-28 |
| CDC-P06 | **Bons réglages par défaut** : aucun réglage n’est nécessaire pour obtenir un résultat correct. | Les parcours CDC-P01 réussissent sur une installation neuve sans toucher aux préférences. | V8-06, V8-07 |
| CDC-P07 | **Scanner sans effort** : conserver Scan express et le mode manuel (caméra, redressement, enregistrement direct). La photo automatique et le flash existants sont conservés. | Une page capturée devient un PDF enregistré avec le parcours existant ; vérifier le cadrage et le traitement par lots. La fiabilisation spécifique du déclenchement automatique et du contrôle qualité (V8-11) est hors périmètre V8. | V8-10, V8-13, V8-24 |

## 3. Présentation et esthétique

| ID | Exigence | Critère d’acceptation | Feuille de route |
|---|---|---|---|
| CDC-E01 | **Base Windows 11** : police Segoe UI Variable, coins arrondis de 8 px, ombres légères, barres de défilement fines, barre de titre et raccourcis standards (Ctrl+S, Ctrl+P, F1…). | Revue visuelle sur Windows 10 et 11 ; liste des raccourcis vérifiée par test. | V8-22 |
| CDC-E02 | **Rien qui rappelle un environnement technique** : aucun nom d’outil (qpdf, LibreOffice, Tesseract, pdf.js) en dehors de « À propos », aucun chemin avec `/`, aucun message d’erreur brut. | Recherche automatique dans les textes de l’interface : zéro occurrence hors « À propos ». | V8-26, V8-28 |
| CDC-E03 | **Une seule couleur d’accent**, des gris doux, au plus trois tailles de texte, une grille de 8 px. | Feuille de style centralisée (variables) ; aucune couleur codée en dur hors de la palette. | V8-22 |
| CDC-E04 | **Boutons dans l’ordre Windows** : action principale puis « Annuler », alignés à droite ; action principale toujours visible et unique par fenêtre. | Test parcourant toutes les fenêtres de dialogue. | V8-22 |
| CDC-E05 | **Mouvements doux** de 150 à 250 ms, désactivés si le système demande moins d’animations. | Vérification des durées et de `prefers-reduced-motion` par test. | V8-22 |
| CDC-E06 | **L’interface s’adapte à la taille de la fenêtre** : rien ne disparaît, tout rétrécit ; les onglets restent visibles et s’abrègent, le ruban passe en icônes, le reste défile. | `tests/redimension.py` de 420 à 1400 px. *Livré pour l’éditeur de texte ; à étendre à l’éditeur PDF et au menu Fichier.* | V8-05, V8-22 |
| CDC-E07 | **Icônes d’un seul style** (trait fin, régulier) dans toute l’interface ; l’icône de l’application reste celle de Plume. | Inventaire des icônes : une seule famille. | V8-22 |
| CDC-E08 | **Thèmes clair et sombre** soignés, contraste suffisant partout. | Contraste ≥ 4,5:1 sur tous les textes, mesuré par test. | V9-10 |

## 4. Textes et langue

| ID | Exigence | Critère d’acceptation | Feuille de route |
|---|---|---|---|
| CDC-T01 | **Tous les textes de l’interface dans des fichiers de langue** séparés du code. | Plus aucun texte affiché codé en dur ; extraction automatique. | V9-08 |
| CDC-T02 | **Glossaire unique** : « Enregistrer » (jamais « Sauvegarder »), « document », « PDF », « numériser »… | Test qui refuse les termes bannis. | V8-28 |
| CDC-T03 | **Vouvoiement partout** et phrases courtes. | Relecture humaine complète du fichier de langue avant chaque version majeure. | V8-28 |
| CDC-T04 | **Typographie française** : apostrophe courbe (’), espace insécable avant « : ; ? ! », guillemets « ». | Test automatique sur le fichier de langue. | V8-28 |
| CDC-T05 | **Une infobulle par bouton**, en une phrase. | `tests/infobulles.py` : zéro élément sans aide. *Livré.* | V8-31 |
| CDC-T06 | **Messages d’erreur utiles** : ce qui s’est passé, ce que l’on peut faire, et la garantie que le travail n’est pas perdu. | Revue de tous les messages d’erreur ; aucun code technique affiché. | V8-28 |
| CDC-T07 | **Langues** : français et néerlandais en V9, allemand et anglais ensuite, avec la même relecture. | Interface complète dans chaque langue ; aucune chaîne manquante. | V9-08 |

## 5. Rapidité et fluidité

| ID | Exigence | Critère d’acceptation | Feuille de route |
|---|---|---|---|
| CDC-R01 | **Démarrage** de l’application jusqu’à l’accueil : < 1 s sur un PC récent, < 3 s sur un PC de 2015. | Mesure automatisée à chaque version, publiée dans les notes. | V9-28 |
| CDC-R02 | **Réaction à un clic** : changement visible en moins de 100 ms. | Mesure sur les commandes du ruban. | V8-25 |
| CDC-R03 | **Ouverture** d’un document Word de 10 pages en moins de 2 s. | Corpus de référence, mesure automatisée. | V8-21, V8-25 |
| CDC-R04 | **Tâche longue** (OCR, conversion, compression) : barre de progression **et** bouton Annuler, interface jamais figée. | Test : annulation possible à tout moment, aucune perte. | V8-25 |
| CDC-R05 | **Chargement à la demande** : OCR, PDF avancé et dictée ne sont chargés qu’au premier usage. | Poids chargé au démarrage mesuré et plafonné. | V8-25 |
| CDC-R06 | **PC modestes** : fonctionnement sans plantage avec 4 Go de RAM en V8, 2 Go en V10. | Corpus de référence passé sur le banc de test de l’atelier. | V8-25, V10-27 |

## 6. Sécurité et vie privée

| ID | Exigence | Critère d’acceptation | Feuille de route |
|---|---|---|---|
| CDC-S01 | **Traitement local par défaut** ; aucune donnée de document ne quitte l’appareil sans action explicite. | Test réseau : aucun envoi pendant les parcours CDC-P01. | — |
| CDC-S02 | **Documents piégés neutralisés** : aucun script, cadre ou lien dangereux n’est exécuté, quel que soit le format ouvert. | `tests/securite.py`. *Livré en 7.0.1.* | — |
| CDC-S03 | **Application de bureau verrouillée** : écriture seulement dans les fichiers choisis par l’utilisateur (et Documents\Plume pour le scan), permissions minimales, politique de sécurité du contenu. | Tests bureau et sécurité dans la CI. *Livré en 7.0.1.* | — |
| CDC-S04 | **Distribution vérifiable** : provenance officielle et sommes SHA-256 publiées ; signature de l’EXE facultative pour la V8 (exigence future V10-21 inchangée). | Vérifier les SHA-256 de la distribution. Noter les éventuels avertissements lors de la recette Windows ; ne pas prétendre qu’un EXE non signé est signé. | V8-27, V10-21 |
| CDC-S05 | **Mises à jour signées** : l’application vérifie la signature de Pixel’s ASBL avant toute installation. | Test : une mise à jour non signée ou modifiée est refusée. | V8-09, V9-23 |
| CDC-S06 | **Dépendances surveillées** : alertes de sécurité traitées avant chaque version ; nomenclature publiée. | Aucune alerte critique ou haute ouverte à la publication. | V9-27 |
| CDC-S07 | **Ordinateur partagé** : effacement des traces en quittant, mode kiosque pour les EPN. | Test : aucune donnée retrouvable après fermeture. *Effacement livré (V8-08) ; kiosque en V9.* | V8-08, V9-19 |
| CDC-S08 | **Audit externe** publié en V10, points relevés corrigés. | Rapport publié. | V10-19 |

## 7. Tout dans Plume

Les recherches les plus fréquentes sur Internet doivent trouver leur réponse dans Plume, et être visibles depuis l’accueil ou la barre « Que voulez-vous faire ? ».

| ID | Besoin | Version | Feuille de route |
|---|---|---|---|
| CDC-I01 | Fusionner, séparer, tourner, réordonner des pages PDF | déjà là, à rendre visible | V8-22 |
| CDC-I02 | Word ↔ PDF, images → PDF | déjà là, à rendre visible | V8-22 |
| CDC-I03 | Remplir et signer un PDF | déjà là ; eID en V9, eIDAS en V10 | V9-02, V10-16 |
| CDC-I04 | Réduire un PDF pour l’e-mail, en un clic | V8 | V8-22 |
| CDC-I05 | Rendre un scan lisible et cherchable (OCR) | V8 | V8-01, V8-12 |
| CDC-I06 | Comprendre un courrier administratif | V8 | V8-02 |
| CDC-I07 | Courriers types belges | V9 | V9-01 |
| CDC-I08 | Comparer deux documents | V9 | V9-07 |
| CDC-I09 | Traduire un document, hors ligne | V9 | V9-12 |
| CDC-I10 | Tableur, présentations, notes | V10 | V10-01 à V10-03 |
| CDC-I11 | Ouvrir un e-mail, une archive, une image et en faire un PDF | V10 | V10-05 |

## 8. Ce que livre chaque version

### V8 — « Plume pour tout le monde »
Toutes les exigences des sections 2 à 6 retenues dans le périmètre actif V8 de la feuille de route ; en priorité CDC-P01 à P07, CDC-E01 à E06, CDC-T02 à T06, CDC-R02 à R05, CDC-S04 et S05.
**Recette** : les cinq tâches de CDC-P02 réussies par cinq personnes débutantes ; banc de test de l’atelier (PC de 4 Go, webcams, Android et iPhone) conduit par Pixels, suivi séparément du bilan actuel jusqu’à son retour.

### V9 — « Plume au service des démarches et des organisations »
CDC-T01 et T07 (langues), CDC-E08 (contraste et lecteurs d’écran), CDC-R01 (démarrage < 3 s sur PC de 2015), CDC-S06 et S07 (nomenclature, kiosque), CDC-I07 à I09.
**Recette** : trois établissements pilotes ; interface en français et en néerlandais relue par des locuteurs natifs.

### V10 — « Plume, suite complète, sûre et autonome »
CDC-R06 (2 Go de RAM), CDC-S08 (audit externe), CDC-I10 et I11, signature du code sur toutes les plateformes.
**Recette** : démarches courantes réalisées sans autre logiciel ; audits de sécurité et d’accessibilité publiés.

## 9. Méthode de validation

- **Tests automatisés** dans la CI pour chaque exigence qui peut l’être ; un test qui échoue bloque la publication.
- **Test des cinq personnes** à chaque version majeure : on observe sans aider, chaque hésitation devient un défaut à corriger.
- **Banc de l’atelier** : PC anciens et récents, Windows 10 et 11, plusieurs webcams, téléphones Android et iPhone.
- **Relecture humaine** complète des textes avant chaque version majeure.
- **Notes de version** : chaque exigence livrée y est citée avec son identifiant.
