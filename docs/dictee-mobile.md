# Dictée locale sur Android et iOS — recette

Le bouton Dicter de Plume mobile passe par un greffon natif, sans repli vers la
reconnaissance vocale du navigateur. Les langues ciblées sont le français, le
néerlandais, l’anglais et l’allemand, selon la langue du document.

- Android 12 (API 31) ou version ultérieure : moteur système reconnu comme
  local par `createOnDeviceSpeechRecognizer`. Aucun téléchargement de modèle
  n'est demandé par Plume. Si le service ou la langue est absent, la dictée se
  termine avec une erreur en clair.
- iOS : `SFSpeechRecognizer` uniquement quand la reconnaissance sur l'appareil
  est disponible pour la langue ; la requête impose `requiresOnDeviceRecognition`.
  Si le système ne sait pas traiter la langue localement, Plume ne démarre pas.
- Un segment à la fois, texte final seulement. Le micro s'arrête à la fin de la
  phrase, sur annulation, changement de zone ou mise en arrière-plan.
  Les mêmes commandes de ponctuation isolées que sur ordinateur sont appliquées.
- Les modèles mobiles sont ceux du système, **pas** les quatre modèles Vosk
  distribués avec le moteur bureau. Leur disponibilité varie selon l'appareil
  et la langue ; Plume n'envoie pas de requête de téléchargement de modèle.

## Validation

Les tests JavaScript contrôlent le pont, l’annulation, la protection contre les
événements tardifs, l'absence de repli navigateur et l'insertion idempotente
des greffons dans les projets Capacitor. La CI compile l'APK de recette et
l'IPA non signée. Le résultat de cette nouvelle CI reste à confirmer.
La compilation ne valide pas les quatre langues sur des téléphones réels.

Recette indispensable : sur Android 12+ et iPhone/iPad compatibles, couper
Internet, puis tester FR/NL/EN/DE, le refus du micro, le modèle indisponible,
l'arrêt pendant une autorisation, le changement de document et la mise en
arrière-plan. Vérifier le texte final, la latence et la libération du micro.
L'IPA non signée n'est pas directement installable sur un appareil iOS.
