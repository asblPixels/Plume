#!/usr/bin/env bash
# Contrôle les deux paquets Linux, sans les installer.
set -euo pipefail
cd "$(dirname "$0")"
shopt -s nullglob
debs=(dist/*.deb)
rpms=(dist/*.rpm)
[[ ${#debs[@]} == 1 && ${#rpms[@]} == 1 ]] || { echo "Paquets DEB/RPM manquants ou ambigus" >&2; exit 1; }
dpkg-deb -f "${debs[0]}" Depends | grep -F 'libportaudio2'
rpm -qpR "${rpms[0]}" | grep -F 'libportaudio.so.2()(64bit)'
python build-dictation-runtime.py --directory dist/linux-unpacked/resources/dictation --verify
# Vérifier le paquet réellement extrait, y compris les permissions de l'exécutable.
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
builder="$PWD/build-dictation-runtime.py"
mkdir "$temp/deb" "$temp/rpm"
dpkg-deb -x "${debs[0]}" "$temp/deb"
rpm_path="$PWD/${rpms[0]}"
(cd "$temp/rpm" && rpm2cpio "$rpm_path" | cpio -idm --quiet)
for kind in deb rpm; do
  mapfile -t roots < <(find "$temp/$kind" -type d -path '*/resources/dictation')
  [[ ${#roots[@]} == 1 ]] || { echo "Ressources dictée $kind absentes ou ambiguës" >&2; exit 1; }
  python "$builder" --directory "${roots[0]}" --verify
done
