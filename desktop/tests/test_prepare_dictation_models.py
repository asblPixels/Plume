"""Tests de la préparation des modèles, sans réseau ni gros fichiers."""
import hashlib
import importlib.util
import json
from pathlib import Path
import stat
import tempfile
import unittest
from unittest.mock import patch
import zipfile

spec = importlib.util.spec_from_file_location(
    "prepare_models", Path(__file__).resolve().parents[1] / "prepare-dictation-models.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class PrepareTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.archives = self.root / "archives"
        self.archives.mkdir()
        self.destination = self.root / "dictation"

    def archive(self, lang, extra=None):
        name = "model-" + lang
        archive = self.archives / (name + ".zip")
        with zipfile.ZipFile(archive, "w") as out:
            out.writestr(name + "/conf/model.conf", "config")
            out.writestr(name + "/am/final.mdl", "fixture")
            if extra:
                out.writestr(*extra)
        return name, hashlib.sha256(archive.read_bytes()).hexdigest()

    def test_four_models_and_provenance(self):
        specs = {lang: self.archive(lang) for lang in module.MODELS}
        with patch.object(module, "fetch", side_effect=AssertionError("aucun réseau")):
            module.prepare(self.destination, self.archives, list(specs), specs)
        for lang, (name, sha) in specs.items():
            dest = self.destination / "models" / lang
            self.assertEqual((dest / "am/final.mdl").read_text(), "fixture")
            self.assertEqual(json.loads((dest / "plume-provenance.json").read_text())["archive_sha256"], sha)

    def test_hash_mismatch_does_not_publish_any_model(self):
        first = self.archive("fr")
        name, _ = self.archive("nl")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            module.prepare(self.destination, self.archives, ["fr", "nl"],
                           {"fr": first, "nl": (name, "0" * 64)})
        self.assertEqual(list((self.destination / "models").iterdir()), [])

    def test_no_overwrite(self):
        installed = self.destination / "models" / "fr"
        installed.mkdir(parents=True)
        (installed / "original").write_text("à préserver", encoding="utf-8")
        with self.assertRaises(FileExistsError):
            module.prepare(self.destination, self.archives, ["fr"], {"fr": self.archive("fr")})
        self.assertEqual((installed / "original").read_text(encoding="utf-8"), "à préserver")

    def test_unsafe_archive_paths(self):
        for name in ("model-fr/../../outside", "model-fr/conf/CON", "model-fr/conf\\escape", "model-fr/CONF/MODEL.CONF"):
            with self.subTest(name=name):
                spec = self.archive("fr", (name, "bad"))
                with self.assertRaises(ValueError):
                    module.prepare(self.destination, self.archives, ["fr"], {"fr": spec})
                self.assertEqual(list((self.destination / "models").iterdir()), [])

    def test_symlink_and_expanded_limit(self):
        info = zipfile.ZipInfo("model-fr/link")
        info.create_system = 3
        info.external_attr = (stat.S_IFLNK | 0o777) << 16
        spec = self.archive("fr", (info, "../outside"))
        with self.assertRaises(ValueError):
            module.prepare(self.destination, self.archives, ["fr"], {"fr": spec})
        spec = self.archive("fr")
        with patch.object(module, "MAX_EXPANDED", 1), self.assertRaises(ValueError):
            module.prepare(self.destination, self.archives, ["fr"], {"fr": spec})


if __name__ == "__main__":
    unittest.main()
