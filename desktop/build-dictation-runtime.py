#!/usr/bin/env python3
"""Fabrique le runtime autonome de dictée Windows x64, sans installer Plume."""
import argparse
import hashlib
from importlib import metadata
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent
LANGUAGES = ("fr", "nl", "en", "de")


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def inventory(directory):
    return [{"path": p.relative_to(directory).as_posix(), "size": p.stat().st_size,
             "sha256": sha256(p)}
            for p in sorted(directory.rglob("*")) if p.is_file()
            and p.relative_to(directory).as_posix() != "runtime-manifest.json"]


def probe(executable, models):
    # Le processus ne peut pas retrouver un Python de développement via PATH.
    env = {k: v for k, v in os.environ.items()
           if k.upper() not in ("PATH", "PYTHONPATH", "PYTHONHOME")}
    env["PATH"] = str(Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32")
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
    python_license = Path(sys.base_prefix) / "LICENSE.txt"
    if not python_license.is_file():
        raise FileNotFoundError("Licence Python introuvable")
    shutil.copyfile(python_license, third / "Python-LICENSE.txt")
    return packages


def build(directory):
    if sys.platform != "win32" or struct.calcsize("P") != 8:
        raise RuntimeError("Ce premier paquet autonome cible Windows x64")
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
        subprocess.run([
            sys.executable, "-m", "PyInstaller", "--onedir", "--console",
            "--name", "plume-speech", "--distpath", str(stage / "dist"),
            "--workpath", str(stage / "work"), "--specpath", str(stage),
            "--collect-all", "vosk", "--collect-all", "_sounddevice_data",
            "--hidden-import", "_cffi_backend", str(ROOT / "dictation-vosk.py")
        ], cwd=stage, check=True)
        output = stage / "dist" / "plume-speech"
        probe(output / "plume-speech.exe", models)
        packages = keep_licenses(output)
        manifest = {"platform": "windows-x64", "python": sys.version.split()[0],
                    "packages": packages, "files": inventory(output)}
        (output / "runtime-manifest.json").write_text(
            json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        if os.path.lexists(target):
            raise FileExistsError("Runtime déjà présent ; aucun écrasement")
        output.rename(target)
    print("Paquet autonome préparé :", target)


def verify(directory):
    """Contrôle le paquet effectivement copié dans resources/dictation."""
    directory = directory.resolve()
    runtime = directory / "runtime"
    models = directory / "models"
    manifest = json.loads((runtime / "runtime-manifest.json").read_text(encoding="utf-8"))
    if (manifest.get("platform") != "windows-x64"
            or manifest.get("files") != inventory(runtime)
            or not (runtime / "plume-speech.exe").is_file()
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
    probe(runtime / "plume-speech.exe", models)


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
