#!/usr/bin/env python3
"""Préparation explicite, vérifiée et non destructive des modèles Vosk de Plume."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import tempfile
import urllib.request
from urllib.parse import urlparse
import zipfile

SOURCE = "https://alphacephei.com/vosk/models/"
# SHA-256 concordants du miroir LocalStack et des assets GitHub VoskModels.
# Les téléchargements utilisent uniquement le site de l'auteur des modèles.
MODELS = {
    "fr": ("vosk-model-small-fr-0.22", "cabf6180e177eb9b3a9a9d43a437bd5e549f3a7d09525e5d69a3fed787be12ad"),
    "nl": ("vosk-model-small-nl-0.22", "039811c3b829de64e4f123a9f684a53784005b212a346ac0b899dc7efce2ed0a"),
    "en": ("vosk-model-small-en-us-0.15", "30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498"),
    "de": ("vosk-model-small-de-0.15", "b7e53c90b1f0a38456f4cd62b366ecd58803cd97cd42b06438e2c131713d5e43"),
}
MAX_ARCHIVE = 128 * 1024 * 1024
MAX_EXPANDED = 512 * 1024 * 1024


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


class SameOrigin(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        url = urlparse(newurl)
        if url.scheme != "https" or url.netloc != "alphacephei.com":
            raise ValueError("Redirection hors de la source officielle refusée")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(name, target):
    opener = urllib.request.build_opener(SameOrigin())
    with opener.open(SOURCE + name + ".zip", timeout=60) as response, target.open("xb") as out:
        total = 0
        while chunk := response.read(1024 * 1024):
            total += len(chunk)
            if total > MAX_ARCHIVE:
                raise ValueError("Archive trop volumineuse")
            out.write(chunk)


def safe_part(part):
    stem = part.split(".")[0].upper()
    reserved = {"CON", "PRN", "AUX", "NUL"} | {
        prefix + str(n) for prefix in ("COM", "LPT") for n in range(1, 10)
    }
    return (bool(part) and part not in (".", "..") and not part.endswith((".", " "))
            and not any(ord(c) < 32 or c in '<>:"|?*\\' for c in part)
            and stem not in reserved)


def extract(archive, name, output):
    output.mkdir()
    with zipfile.ZipFile(archive) as source:
        entries = source.infolist()
        if len(entries) > 2048 or sum(entry.file_size for entry in entries) > MAX_EXPANDED:
            raise ValueError("Archive décompressée trop volumineuse")
        seen = set()
        for entry in entries:
            parts = entry.filename.rstrip("/").split("/")
            kind = stat.S_IFMT(entry.external_attr >> 16)
            if (not all(safe_part(part) for part in parts) or parts[0] != name
                    or kind not in (0, stat.S_IFREG, stat.S_IFDIR)
                    or (kind == stat.S_IFDIR and not entry.is_dir())):
                raise ValueError("Chemin ou type de fichier refusé dans le modèle")
            if len(parts) == 1:
                if not entry.is_dir():
                    raise ValueError("Racine du modèle invalide")
                continue
            key = "/".join(parts[1:]).casefold()
            if key in seen:
                raise ValueError("Chemin dupliqué dans le modèle")
            seen.add(key)
            target = output.joinpath(*parts[1:])
            if entry.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                with source.open(entry) as inp, target.open("xb") as out:
                    shutil.copyfileobj(inp, out, length=1024 * 1024)
    if not all((output / p).is_file() for p in ("conf/model.conf", "am/final.mdl")):
        raise ValueError("Modèle incomplet")


def prepare(directory, archives, languages, specs=MODELS):
    models = directory / "models"
    models.mkdir(parents=True, exist_ok=True)
    if models.is_symlink():
        raise ValueError("Dossier models symbolique refusé")
    # Une préparation à la fois, sans écrasement des modèles installés.
    lock = models / ".plume-prepare.lock"
    with lock.open("x"):
        pass
    try:
        for lang in languages:
            if os.path.lexists(models / lang):
                raise FileExistsError(f"Modèle {lang} déjà présent ; aucun écrasement")
        with tempfile.TemporaryDirectory(prefix=".prepare-", dir=models) as temp:
            stage = Path(temp)
            for lang in languages:
                name, sha256 = specs[lang]
                original = (archives / (name + ".zip")) if archives else (stage / (name + ".zip"))
                if archives is None:
                    fetch(name, original)
                # Copie bornée pour figer l'archive importée avant vérification/extraction.
                if archives is not None:
                    archive = stage / (name + ".zip")
                    with original.open("rb") as inp, archive.open("xb") as out:
                        total = 0
                        while chunk := inp.read(1024 * 1024):
                            total += len(chunk)
                            if total > MAX_ARCHIVE:
                                raise ValueError("Archive trop volumineuse")
                            out.write(chunk)
                else:
                    archive = original
                if archive.stat().st_size > MAX_ARCHIVE or digest(archive) != sha256:
                    raise ValueError(f"Empreinte SHA-256 incorrecte : {lang}")
                output = stage / lang
                extract(archive, name, output)
                provenance = {"language": lang, "model": name, "source": SOURCE + name + ".zip",
                              "archive_sha256": sha256, "license": "Apache-2.0"}
                (output / "plume-provenance.json").write_text(
                    json.dumps(provenance, indent=2) + "\n", encoding="utf-8")
            # Tous les modèles demandés sont vérifiés avant de publier le premier.
            for lang in languages:
                if os.path.lexists(models / lang):
                    raise FileExistsError(f"Modèle {lang} déjà présent ; aucun écrasement")
                (stage / lang).rename(models / lang)
                print(f"{lang}: {specs[lang][0]} — SHA-256 vérifié")
    finally:
        lock.unlink()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, required=True, help="Dossier dictation")
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--archives", type=Path, help="Importer les ZIP d'origine hors réseau")
    source.add_argument("--download", action="store_true", help="Télécharger explicitement les ZIP officiels")
    parser.add_argument("--languages", nargs="+", choices=MODELS, default=list(MODELS))
    args = parser.parse_args()
    try:
        prepare(args.directory, args.archives, list(dict.fromkeys(args.languages)))
    except (OSError, ValueError, zipfile.BadZipFile, RuntimeError) as exc:
        parser.exit(1, f"Préparation interrompue : {exc}\n")


if __name__ == "__main__":
    main()
