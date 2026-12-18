#!/usr/bin/env bash
# Runner GitHub jetable : vérifier un vrai build core20 avant le paquet Plume.
set -euo pipefail
export PATH="/snap/bin:$PATH"
export SNAPCRAFT_BUILD_ENVIRONMENT=lxd
sudo apt-get update -qq
sudo apt-get install -y -qq snapd squashfs-tools
sudo systemctl start snapd.socket
timeout 180 sudo snap wait system seed.loaded
if snap list lxd >/dev/null 2>&1; then
  sudo snap refresh lxd --channel=5.21/stable
else
  sudo snap install lxd --channel=5.21/stable
fi
sudo groupadd --force --system lxd
sudo usermod --append --groups lxd "$(id -un)"
sudo /snap/bin/lxd init --auto
# Le runner hébergé contient Docker ; sa politique FORWARD bloque sinon le pont LXD.
sudo iptables -P FORWARD ACCEPT
if snap list snapcraft >/dev/null 2>&1; then
  sudo snap refresh snapcraft --channel=8.x/stable
else
  sudo snap install snapcraft --classic --channel=8.x/stable
fi
snapcraft_version="$(snapcraft --version)"
printf '%s\n' "$snapcraft_version"
grep -Eq '^snapcraft 8\.' <<< "$snapcraft_version"
echo /snap/bin >> "$GITHUB_PATH"
sg lxd -c 'lxc info >/dev/null'
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
cd "$work"
mkdir snap
cat > snap/snapcraft.yaml <<'YAML'
name: plume-ci-preflight
base: core20
version: '1'
summary: Plume build preflight
description: Verify the Snap provider and local audio dependency.
grade: devel
confinement: strict
parts:
  probe:
    plugin: nil
    stage-packages: [libportaudio2]
YAML
timeout 600 sg lxd -c 'snapcraft snap --output probe.snap'
test -s probe.snap
files="$(unsquashfs -ll probe.snap)"
grep -F '/libportaudio.so.2' <<< "$files"
echo "Précontrôle réel core20/LXD/PortAudio réussi."
