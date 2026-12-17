"""Chargement réel des quatre modèles par Vosk et lecture locale d'un PCM silencieux."""
import argparse
import json
from pathlib import Path
from vosk import Model, KaldiRecognizer, SetLogLevel

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("directory", type=Path)
args = parser.parse_args()
SetLogLevel(-1)
for language in ("fr", "nl", "en", "de"):
    model_path = args.directory / "models" / language
    provenance = json.loads((model_path / "plume-provenance.json").read_text(encoding="utf-8"))
    assert provenance["language"] == language
    model = Model(model_path=str(model_path))
    recognizer = KaldiRecognizer(model, 16000)
    recognizer.AcceptWaveform(bytes(32000))
    assert json.loads(recognizer.FinalResult()).get("text") == ""
    print(f"{language}: modèle Vosk réel chargé, PCM silencieux traité")
    del recognizer, model
