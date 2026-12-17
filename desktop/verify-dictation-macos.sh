#!/usr/bin/env bash
# Vérifie le contenu du DMG monté en lecture seule, sans installer Plume.
set -euo pipefail
cd "$(dirname "$0")"
shopt -s nullglob
dmgs=(dist/*.dmg)
[[ ${#dmgs[@]} == 1 ]] || { echo "DMG manquant ou ambigu" >&2; exit 1; }
dmg="$PWD/${dmgs[0]}"
hdiutil verify "$dmg"
mountpoint=$(mktemp -d)
cleanup() {
  hdiutil detach "$mountpoint" >/dev/null 2>&1 || true
  rmdir "$mountpoint" 2>/dev/null || true
}
trap cleanup EXIT
hdiutil attach -readonly -nobrowse -mountpoint "$mountpoint" "$dmg" >/dev/null
python build-dictation-runtime.py --directory "$mountpoint/Plume.app/Contents/Resources/dictation" --verify
