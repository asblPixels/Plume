#!/usr/bin/env bash
# Contrôle du Snap livré, sans installation ni accès au microphone.
set -euo pipefail
cd "$(dirname "$0")"
shopt -s nullglob
snaps=(dist/*.snap)
[[ ${#snaps[@]} == 1 ]] || { echo "Paquet Snap manquant ou ambigu" >&2; exit 1; }
snap="${snaps[0]}"
unsquashfs -s "$snap"
metadata=$(unsquashfs -cat "$snap" meta/snap.yaml)
grep -Eq '^name: plume[[:space:]]*$' <<< "$metadata"
grep -Eq '^[[:space:]]*-[[:space:]]*audio-record[[:space:]]*$' <<< "$metadata"
# Inspecter le contenu de l'image sans exécuter le paquet ni l'installer.
files=$(unsquashfs -ll "$snap")
grep -F '/resources/dictation/runtime/plume-speech' <<< "$files"
for language in fr nl en de; do
  grep -F "/resources/dictation/models/$language/am/final.mdl" <<< "$files"
done
grep -F '/libportaudio.so.2' <<< "$files"
echo "Snap : image lisible, microphone déclaré, moteur, quatre modèles et PortAudio présents."
