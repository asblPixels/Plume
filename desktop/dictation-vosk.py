"""Dictée locale Vosk : le modèle existe déjà sur le disque, aucun téléchargement."""
import json
import os
import queue
import sys
import threading
import time


def publish(kind, value):
    print(json.dumps({"kind": kind, "value": value}, ensure_ascii=True), flush=True)


def run(probe=False):
    language = os.environ.get("PLUME_SPEECH_LANG", "")
    model_path = os.environ.get("PLUME_SPEECH_MODEL", "")
    if language not in {"fr", "nl", "en", "de"} or not os.path.isfile(
        os.path.join(model_path, "conf", "model.conf")
    ):
        publish("error", "language")
        return
    try:
        import sounddevice as sd
        from vosk import Model, KaldiRecognizer, SetLogLevel
    except (ImportError, OSError):
        publish("error", "offline")
        return

    # Jamais Model(lang=...) : ce mode pourrait rechercher/télécharger un modèle.
    try:
        SetLogLevel(-1)
        model = Model(model_path=model_path)
    except Exception:
        publish("error", "language")
        return

    # La qualification du paquet charge Vosk et PortAudio sans ouvrir le micro.
    if probe:
        try:
            recognizer = KaldiRecognizer(model, 16000)
            recognizer.AcceptWaveform(bytes(32000))
            if json.loads(recognizer.FinalResult()).get("text") != "":
                raise RuntimeError("Résultat PCM inattendu")
            publish("ready", language)
            publish("end", "probe")
        except Exception:
            publish("error", "engine")
        return

    audio = queue.Queue(maxsize=32)
    overflow = threading.Event()

    def capture(indata, frames, clock, status):
        if status:
            overflow.set()
            return
        try:
            audio.put_nowait(bytes(indata))
        except queue.Full:
            overflow.set()

    def deliver(recognition):
        text = json.loads(recognition).get("text", "").strip()
        if text:
            publish("text", text)
        return bool(text)

    failure = "microphone"
    try:
        rate = int(sd.query_devices(kind="input")["default_samplerate"])
        with sd.RawInputStream(samplerate=rate, blocksize=max(1, rate // 10),
                               dtype="int16", channels=1, callback=capture):
            failure = "engine"
            recognizer = KaldiRecognizer(model, rate)
            publish("ready", language)
            last_activity = time.monotonic()
            partial = ""
            while time.monotonic() - last_activity < 45:
                if overflow.is_set():
                    publish("error", "microphone")
                    return
                try:
                    data = audio.get(timeout=0.25)
                except queue.Empty:
                    continue
                if recognizer.AcceptWaveform(data):
                    if deliver(recognizer.Result()):
                        last_activity = time.monotonic()
                    partial = ""
                else:
                    next_partial = json.loads(recognizer.PartialResult()).get("partial", "")
                    if next_partial and next_partial != partial:
                        last_activity = time.monotonic()
                    partial = next_partial
            deliver(recognizer.FinalResult())
            publish("end", "silence")
    except Exception:
        publish("error", failure)


if __name__ == "__main__":
    run(sys.argv[1:] == ["--probe"])
