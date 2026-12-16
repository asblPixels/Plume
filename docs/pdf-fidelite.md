# PDF dans Plume — fidélité et limites de l'édition

## Ouverture sans dégradation

Un PDF est affiché par PDF.js à partir de ses propres instructions : pages, polices, positions, dessins et images d'origine. Plume n'en reconstruit pas les paragraphes. Un PDF enregistré sans modification garde son contenu d'origine.

## Trois actions différentes, à ne pas confondre

| Action | Ce que fait Plume | Ce qui reste dans le fichier | À utiliser pour |
|---|---|---|---|
| **Modifier le texte** (retouche visuelle) | L'ancien texte est recouvert d'un rectangle de la couleur du fond, puis le nouveau texte est écrit par-dessus avec la police la plus proche. La page reste vectorielle. | **L'ancien texte reste présent** sous le nouveau : il peut être retrouvé par recherche, copie ou extraction. | Corriger une faute, une date ou un nom sur un document non confidentiel. |
| **Masquer** (masquage définitif, caviardage) | Les pages touchées sont converties en image (environ 200 ppp) ; le texte hors des zones masquées est remis en texte invisible pour la recherche. Un élément de texte qui touche une zone masquée est retiré en entier. | Rien de ce qui était sous les zones masquées. Les pages touchées ne sont plus vectorielles et le fichier peut grossir. | Retirer définitivement une information avant de partager le document. |
| **Assainir** (informations cachées) | Retire auteur, historique, métadonnées, scripts et pièces jointes. | Le contenu visible des pages, inchangé. | Compléter un masquage, ou nettoyer un document avant envoi. |

Avant de diffuser un document confidentiel : utilisez **Masquer** (jamais la simple modification du texte), puis **Assainir**, et vérifiez le fichier exporté par une recherche et une copie de texte.

## Autres effets d'une modification

- Une signature numérique (par certificat) n'est plus valable après toute modification du PDF.
- Les annotations ajoutées (surlignage, notes, formes, signature visuelle) sont des objets PDF ; les pages non touchées ne sont pas transformées en image.
- Les annotations déjà présentes, créées par un autre logiciel, sont affichées mais pas modifiables. Les PDF protégés par mot de passe ne sont pas modifiables.
- La conformité complète PDF/A ou PDF/UA n'est pas garantie.

## Confidentialité

Le PDF reste sur l'appareil : il n'est envoyé à aucun serveur. pdf-lib (MIT) et PDF.js (Apache 2.0) sont embarqués et fonctionnent hors ligne.

Détails techniques et API d'extension : [pdf-api.md](pdf-api.md).

## Signature par certificat et précontrôle d’accessibilité (8.1)

Dans **Outils → Certificat**, choisissez « Signer une copie » et un fichier PKCS#12 (.p12 ou .pfx), puis saisissez son mot de passe. Le résultat est téléchargé sous un autre nom, sans remplacer le PDF ouvert. Calcul isolé dans un worker annulable, interrompu après 45 secondes. RSA de 2 048 à 8 192 bits, SHA-256, certificat dans sa période de validité ; PDF limité à 32 Mo, PKCS#12 à 4 Mo. Le mot de passe et la clé ne sont pas enregistrés par Plume.

« Vérifier le PDF ouvert » examine le fichier importé, avant les modifications en attente. L’intégrité vérifiée n’atteste ni l’identité du signataire, ni la confiance de la chaîne, ni l’absence de révocation, ni une qualification eIDAS. Les modifications ajoutées après signature sont signalées ; les PDF déjà signés ne sont pas resignés (signature incrémentale indisponible). Les algorithmes non pris en charge restent non vérifiés.

**Outils → Accessibilité** repère titre, langue, déclaration de balisage, structure et alternatives des figures balisées. Il ne repère pas toutes les images non balisées et n’évalue pas la pertinence des textes, les contrastes ou l’ordre de lecture. Ce précontrôle ne certifie pas la conformité PDF/UA ou PDF/A.

## Corrections guidées d’accessibilité (8.2)

**Outils → Accessibilité** propose le titre, la langue et les descriptions des figures déjà présentes dans le balisage. Les descriptions sont paginées par dix ; les corrections passent par l’historique et sont annulables. Enregistrez une copie après modification.

Un document signé ne peut pas être corrigé par cet outil. Sur une structure partielle ou cyclique, seules les corrections de titre et de langue restent proposées ; les descriptions sont bloquées pour ne pas modifier la mauvaise figure. Les textes ActualText, les objets inconnus et les métadonnées XMP existantes sont conservés. Une alternative présente ne garantit pas sa pertinence ; les images non balisées et l’ordre de lecture ne sont pas corrigés automatiquement.
