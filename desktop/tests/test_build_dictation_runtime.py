"""Tests du contrôle de l'exécutable autonome sans construire de binaire."""
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch, Mock

spec = importlib.util.spec_from_file_location(
    "build_runtime", Path(__file__).resolve().parents[1] / "build-dictation-runtime.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class RuntimeTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        # Windows peut retourner un alias 8.3 (RUNNER~1) pour le dossier temporaire.
        self.root = Path(tmp.name).resolve()

    def test_inventory(self):
        (self.root / "plume-speech.exe").write_bytes(b"fixture")
        (self.root / "runtime-manifest.json").write_text("ancienne version")
        files = module.inventory(self.root)
        self.assertEqual(len(files), 1)
        self.assertEqual(files[0]["path"], "plume-speech.exe")
        self.assertEqual(files[0]["size"], 7)
        self.assertEqual(files[0]["sha256"], module.sha256(self.root / "plume-speech.exe"))

    def test_probe_four_languages_without_python_in_path(self):
        def launch(args, **kwargs):
            self.assertEqual(args, [str(self.root / "plume-speech.exe"), "--probe"])
            env = kwargs["env"]
            lang = env["PLUME_SPEECH_LANG"]
            self.assertEqual(env["PLUME_SPEECH_MODEL"], str(self.root / "models" / lang))
            self.assertNotIn("PYTHONPATH", env)
            self.assertNotIn("PYTHONHOME", env)
            self.assertNotIn("python-dev", env["PATH"])
            return Mock(stdout="\n".join(json.dumps(e) for e in [
                {"kind": "ready", "value": lang}, {"kind": "end", "value": "probe"}]))
        with patch.dict(os.environ, {"PATH": "python-dev", "PYTHONPATH": "python-dev"}), \
             patch.object(module.subprocess, "run", side_effect=launch) as run:
            module.probe(self.root / "plume-speech.exe", self.root / "models")
        self.assertEqual(run.call_count, 4)

    def test_probe_refuses_error(self):
        result = Mock(stdout='{"kind":"error","value":"offline"}\n')
        with patch.object(module.subprocess, "run", return_value=result), self.assertRaises(RuntimeError):
            module.probe(self.root / "plume-speech.exe", self.root / "models")

    def fixture_packet(self):
        runtime = self.root / "runtime"
        (runtime / "_internal").mkdir(parents=True)
        (runtime / "_internal" / "example.dll").write_bytes(b"fixture")
        target, executable = module.runtime_target()
        (runtime / executable).write_bytes(b"fixture")
        (runtime / executable).chmod(0o755)
        (runtime / "runtime-manifest.json").write_text(json.dumps({
            "platform": target, "files": module.inventory(runtime)
        }), encoding="utf-8")
        for lang in module.LANGUAGES:
            model = self.root / "models" / lang
            (model / "conf").mkdir(parents=True)
            (model / "am").mkdir()
            (model / "conf" / "model.conf").write_bytes(b"fixture")
            (model / "am" / "final.mdl").write_bytes(b"fixture")
            (model / "plume-provenance.json").write_text(
                json.dumps({"language": lang}), encoding="utf-8")

    def test_verify_packaged_runtime(self):
        self.fixture_packet()
        with patch.object(module, "probe") as probe:
            module.verify(self.root)
        probe.assert_called_once_with(self.root / "runtime" / module.runtime_target()[1],
                                      self.root / "models")

    def test_target_platforms_and_architecture(self):
        for system, machine, expected in (
                ("win32", "AMD64", ("windows-x64", "plume-speech.exe")),
                ("linux", "x86_64", ("linux-x64", "plume-speech")),
                ("darwin", "x86_64", ("macos-x64", "plume-speech")),
                ("darwin", "arm64", ("macos-arm64", "plume-speech"))):
            with patch.object(module.sys, "platform", system), \
                 patch.object(module.platform, "machine", return_value=machine), \
                 patch.object(module.struct, "calcsize", return_value=8):
                self.assertEqual(module.runtime_target(), expected)
        with patch.object(module.sys, "platform", "linux"), \
             patch.object(module.platform, "machine", return_value="aarch64"), \
             self.assertRaises(RuntimeError):
            module.runtime_target()

    def test_verify_refuses_wrong_platform(self):
        self.fixture_packet()
        manifest = self.root / "runtime" / "runtime-manifest.json"
        data = json.loads(manifest.read_text())
        data["platform"] = "foreign-platform"
        manifest.write_text(json.dumps(data))
        with patch.object(module, "probe") as probe, self.assertRaises(RuntimeError):
            module.verify(self.root)
        probe.assert_not_called()

    @unittest.skipUnless(module.sys.platform in ("linux", "darwin"), "permissions Unix")
    def test_verify_refuses_non_executable_unix(self):
        self.fixture_packet()
        (self.root / "runtime" / "plume-speech").chmod(0o644)
        with patch.object(module, "probe") as probe, self.assertRaises(RuntimeError):
            module.verify(self.root)
        probe.assert_not_called()

    def test_verify_refuses_modified_runtime(self):
        self.fixture_packet()
        (self.root / "runtime" / "_internal" / "example.dll").write_bytes(b"changed")
        with patch.object(module, "probe") as probe, self.assertRaises(RuntimeError):
            module.verify(self.root)
        probe.assert_not_called()

    def test_verify_refuses_missing_model(self):
        self.fixture_packet()
        (self.root / "models" / "nl" / "am" / "final.mdl").unlink()
        with patch.object(module, "probe") as probe, self.assertRaises(RuntimeError):
            module.verify(self.root)
        probe.assert_not_called()

    def test_verify_refuses_mislabelled_model(self):
        self.fixture_packet()
        (self.root / "models" / "de" / "plume-provenance.json").write_text(
            json.dumps({"language": "en"}), encoding="utf-8")
        with patch.object(module, "probe") as probe, self.assertRaises(RuntimeError):
            module.verify(self.root)
        probe.assert_not_called()


if __name__ == "__main__":
    unittest.main()
