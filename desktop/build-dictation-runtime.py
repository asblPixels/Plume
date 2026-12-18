#!/usr/bin/env python3
"""Fabrique le runtime autonome Windows, Linux ou macOS sur sa cible native."""
import argparse
import hashlib
from importlib import metadata
import json
import os
from pathlib import Path
import platform
import shutil
import struct
import subprocess
import sys
import sysconfig
import tempfile

ROOT = Path(__file__).resolve().parent
LANGUAGES = ("fr", "nl", "en", "de")


def runtime_target():
    """Un exécutable doit être fabriqué et contrôlé sur sa plateforme réelle."""
    architecture = platform.machine().lower()
    if struct.calcsize("P") != 8:
        raise RuntimeError("Ce paquet autonome nécessite un Python 64 bits")
    if sys.platform == "darwin" and architecture in ("arm64", "aarch64"):
        return "macos-arm64", "plume-speech"
    if architecture in ("amd64", "x86_64"):
        if sys.platform == "win32":
            return "windows-x64", "plume-speech.exe"
        if sys.platform == "linux":
            return "linux-x64", "plume-speech"
        if sys.platform == "darwin":
            return "macos-x64", "plume-speech"
    raise RuntimeError("Plateforme ou architecture non prise en charge par ce fabricant")


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def inventory(directory):
    return [{"path": p.relative_to(directory).as_posix(), "size": p.stat().st_size,
             "sha256": sha256(p)}
            for p in sorted(directory.rglob("*")) if p.is_file()
            and p.relative_to(directory).as_posix() != "runtime-manifest.json"]


def probe(executable, models):
    # Le processus ne peut pas retrouver un Python de développement via PATH.
    env = {k: v for k, v in os.environ.items()
           if k.upper() not in ("PATH", "PYTHONPATH", "PYTHONHOME",
                                "LD_LIBRARY_PATH", "LD_PRELOAD", "DYLD_LIBRARY_PATH")}
    # Sous Linux, ldconfig reste disponible pour la bibliothèque audio du système.
    env["PATH"] = (str(Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32")
                   if sys.platform == "win32" else "/usr/sbin:/sbin")
    for lang in LANGUAGES:
        model = (models / lang).resolve()
        result = subprocess.run(
            [str(executable.resolve()), "--probe"],
            env={**env, "PLUME_SPEECH_LANG": lang, "PLUME_SPEECH_MODEL": str(model)},
            cwd=executable.parent, capture_output=True, text=True, encoding="utf-8",
            timeout=90, check=True)
        events = [json.loads(line) for line in result.stdout.splitlines() if line.strip()]
        if events != [{"kind": "ready", "value": lang}, {"kind": "end", "value": "probe"}]:
            raise RuntimeError(f"Le moteur autonome n'a pas validé {lang}: {events}")
        print(f"{lang}: exécutable autonome et modèle réel chargés")


def keep_licenses(output):
    """Conserve les métadonnées et licences livrées par les roues du build."""
    third = output / "third-party"
    third.mkdir()
    packages = []
    for dist in sorted(metadata.distributions(), key=lambda d: d.metadata["Name"].lower()):
        name = dist.metadata["Name"]
        if not name or not all(c.isascii() and (c.isalnum() or c in "._-") for c in name):
            raise ValueError("Nom de distribution inattendu")
        packages.append({"name": name, "version": dist.version})
        dest = third / name
        dest.mkdir(exist_ok=True)
        for file in dist.files or []:
            parts = file.parts
            if (not parts or ".dist-info" not in parts[0]
                    or any(p in (".", "..") for p in parts)):
                continue
            if file.name == "METADATA" or any(
                p.lower().startswith(("license", "copying", "notice", "copyright"))
                for p in parts[1:]
            ):
                target = dest.joinpath(*parts[1:])
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(dist.locate_file(file), target)
    candidates = (Path(sys.base_prefix) / "LICENSE.txt",
                  Path(sysconfig.get_path("stdlib")) / "LICENSE.txt")
    python_license = next((p for p in candidates if p.is_file()), None)
    if python_license is None:
        raise FileNotFoundError("Licence Python introuvable")
    shutil.copyfile(python_license, third / "Python-LICENSE.txt")
    return packages


def build(directory):
    target_platform, executable = runtime_target()
    directory = directory.resolve()
    target = directory / "runtime"
    if os.path.lexists(target):
        raise FileExistsError("Runtime déjà présent ; aucun écrasement")
    models = directory / "models"
    for lang in LANGUAGES:
        if not (models / lang / "conf" / "model.conf").is_file():
            raise FileNotFoundError(f"Modèle manquant : {lang}")
    with tempfile.TemporaryDirectory(prefix=".runtime-", dir=directory) as temp:
        stage = Path(temp)
        command = [
            sys.executable, "-m", "PyInstaller", "--onedir", "--console",
            "--name", "plume-speech", "--distpath", str(stage / "dist"),
            "--workpath", str(stage / "work"), "--specpath", str(stage),
            "--collect-all", "vosk", "--hidden-import", "_cffi_backend"
        ]
        if target_platform == "windows-x64" or target_platform.startswith("macos-"):
            command += ["--collect-all", "_sounddevice_data"]
        if target_platform.startswith("macos-"):
            command += ["--target-arch", "arm64" if target_platform.endswith("arm64") else "x86_64"]
        command.append(str(ROOT / "dictation-vosk.py"))
        subprocess.run(command, cwd=stage, check=True)
        output = stage / "dist" / "plume-speech"
        probe(output / executable, models)
        packages = keep_licenses(output)
        manifest = {"platform": target_platform, "python": sys.version.split()[0],
                    "packages": packages, "files": inventory(output)}
        if target_platform == "linux-x64":
            manifest["system_audio"] = "PortAudio (libportaudio.so.2)"
            manifest["libc"] = list(platform.libc_ver())
        if target_platform.startswith("macos-"):
            manifest["macos_build"] = platform.mac_ver()[0]
        (output / "runtime-manifest.json").write_text(
            json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        if os.path.lexists(target):
            raise FileExistsError("Runtime déjà présent ; aucun écrasement")
        output.rename(target)
    print("Paquet autonome préparé :", target)


def verify(directory):
    """Contrôle le paquet effectivement copié dans resources/dictation."""
    directory = directory.resolve()
    target_platform, executable = runtime_target()
    runtime = directory / "runtime"
    models = directory / "models"
    manifest = json.loads((runtime / "runtime-manifest.json").read_text(encoding="utf-8"))
    if (manifest.get("platform") != target_platform
            or manifest.get("files") != inventory(runtime)
            or not (runtime / executable).is_file()
            or (target_platform != "windows-x64" and not os.access(runtime / executable, os.X_OK))
            or not (runtime / "_internal").is_dir()):
        raise RuntimeError("Runtime distribué absent, incomplet ou modifié")
    for lang in LANGUAGES:
        model = models / lang
        if not all((model / name).is_file()
                   for name in ("conf/model.conf", "am/final.mdl", "plume-provenance.json")):
            raise RuntimeError(f"Modèle distribué incomplet : {lang}")
        provenance = json.loads((model / "plume-provenance.json").read_text(encoding="utf-8"))
        if provenance.get("language") != lang:
            raise RuntimeError(f"Provenance du modèle incorrecte : {lang}")
    probe(runtime / executable, models)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, required=True, help="Dossier contenant models/")
    parser.add_argument("--verify", action="store_true", help="Vérifier le paquet copié, sans le reconstruire")
    args = parser.parse_args()
    if args.verify:
        verify(args.directory)
    else:
        build(args.directory)


if __name__ == "__main__":
    main()
