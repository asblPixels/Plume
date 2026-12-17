"""Tests du worker, sans dépendance native, microphone ni modèle réel."""
import importlib.util
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch, Mock

spec = importlib.util.spec_from_file_location(
    "dictation_vosk", Path(__file__).resolve().parents[1] / "dictation-vosk.py"
)
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)


class WorkerTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.model = Path(tmp.name)
        (self.model / "conf").mkdir()
        (self.model / "conf" / "model.conf").touch()

    def test_four_languages(self):
        for language, phrase in [("fr", "École à Liège"), ("nl", "Goedemorgen"),
                                 ("en", "Good morning"), ("de", "Guten Morgen")]:
            with self.subTest(language=language):
                events = []
                vosk = Mock()
                recognized = vosk.KaldiRecognizer.return_value
                recognized.AcceptWaveform.return_value = True
                recognized.Result.return_value = worker.json.dumps({"text": phrase})
                recognized.FinalResult.return_value = '{"text": ""}'
                sd = Mock()
                sd.query_devices.return_value = {"default_samplerate": 16000}
                def open_stream(**kwargs):
                    kwargs["callback"](b"\x00\x01", 1, None, False)
                    return Mock(__enter__=Mock(), __exit__=Mock())
                sd.RawInputStream.side_effect = open_stream
                with patch.dict(os.environ, {"PLUME_SPEECH_LANG": language,
                                             "PLUME_SPEECH_MODEL": str(self.model)}), \
                     patch.dict("sys.modules", {"sounddevice": sd, "vosk": vosk}), \
                     patch.object(worker, "publish", side_effect=lambda *v: events.append(v)), \
                     patch.object(worker.time, "monotonic", side_effect=[0, 0, 1, 50]):
                    worker.run()
                vosk.Model.assert_called_once_with(model_path=str(self.model))
                recognized.AcceptWaveform.assert_called_once_with(b"\x00\x01")
                self.assertEqual(events, [("ready", language), ("text", phrase), ("end", "silence")])

    def test_probe_without_microphone(self):
        for language in ("fr", "nl", "en", "de"):
            with self.subTest(language=language):
                events = []
                vosk, sd = Mock(), Mock()
                recognized = vosk.KaldiRecognizer.return_value
                recognized.FinalResult.return_value = '{"text": ""}'
                with patch.dict(os.environ, {"PLUME_SPEECH_LANG": language,
                                             "PLUME_SPEECH_MODEL": str(self.model)}), \
                     patch.dict("sys.modules", {"sounddevice": sd, "vosk": vosk}), \
                     patch.object(worker, "publish", side_effect=lambda *v: events.append(v)):
                    worker.run(probe=True)
                self.assertEqual(events, [("ready", language), ("end", "probe")])
                sd.RawInputStream.assert_not_called()
                sd.query_devices.assert_not_called()
                recognized.AcceptWaveform.assert_called_once_with(bytes(32000))

    def test_missing_model(self):
        with patch.dict(os.environ, {"PLUME_SPEECH_LANG": "fr",
                                     "PLUME_SPEECH_MODEL": str(self.model / "missing")}), \
             patch.object(worker, "publish") as publish:
            worker.run()
        publish.assert_called_once_with("error", "language")

    def test_missing_runtime(self):
        with patch.dict(os.environ, {"PLUME_SPEECH_LANG": "fr",
                                     "PLUME_SPEECH_MODEL": str(self.model)}), \
             patch.dict("sys.modules", {"sounddevice": None}), \
             patch.object(worker, "publish") as publish:
            worker.run()
        publish.assert_called_once_with("error", "offline")

    def test_microphone_failure(self):
        vosk, sd = Mock(), Mock()
        sd.query_devices.side_effect = RuntimeError("no microphone")
        with patch.dict(os.environ, {"PLUME_SPEECH_LANG": "nl",
                                     "PLUME_SPEECH_MODEL": str(self.model)}), \
             patch.dict("sys.modules", {"vosk": vosk, "sounddevice": sd}), \
             patch.object(worker, "publish") as publish:
            worker.run()
        publish.assert_called_once_with("error", "microphone")


if __name__ == "__main__":
    unittest.main()
