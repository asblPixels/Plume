package be.asblpixels.plume;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.Locale;

@CapacitorPlugin(name = "PlumeSpeech", permissions = {
    @Permission(alias = "microphone", strings = {Manifest.permission.RECORD_AUDIO})
})
public class PlumeSpeechPlugin extends Plugin {
    private SpeechRecognizer recognizer;
    private String session;
    private PluginCall pending;
    private boolean configuring;

    private void event(String id, String kind, String value) {
        JSObject data = new JSObject();
        data.put("session", id);
        data.put("kind", kind);
        data.put("value", value);
        notifyListeners("speech", data);
    }
    private void resolve(PluginCall call, boolean started) {
        JSObject result = new JSObject();
        result.put("started", started);
        call.resolve(result);
    }
    private boolean current(String id) { return id != null && id.equals(session); }

    private void finish(String id, String kind, String value) {
        if (!current(id)) return;
        session = null;
        SpeechRecognizer old = recognizer;
        recognizer = null;
        if (old != null) {
            old.cancel();
            old.destroy();
        }
        PluginCall call = pending;
        pending = null;
        if (kind != null) event(id, kind, value);
        if (call != null) resolve(call, false);
    }

    // Configuration explicite : aucune session ni écoute audio démarrée.
    @PluginMethod
    public void configureMicrophone(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (session != null || configuring) { resolvePermission(call, false); return; }
            if (getPermissionState("microphone") == PermissionState.GRANTED) {
                resolvePermission(call, true); return;
            }
            configuring = true;
            try { requestPermissionForAlias("microphone", call, "configureMicrophoneResult"); }
            catch (RuntimeException error) { configuring = false; resolvePermission(call, false); }
        });
    }

    private void resolvePermission(PluginCall call, boolean granted) {
        JSObject result = new JSObject();
        result.put("granted", granted);
        call.resolve(result);
    }

    @PermissionCallback
    private void configureMicrophoneResult(PluginCall call) {
        configuring = false;
        resolvePermission(call, getPermissionState("microphone") == PermissionState.GRANTED);
    }

    @PluginMethod
    public void start(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String id = call.getString("session", "");
            String requested = call.getString("lang", "fr-BE");
            String lang = Locale.forLanguageTag(requested).getLanguage();
            if (id.isEmpty() || session != null || configuring) { resolve(call, false); return; }
            if (!lang.matches("fr|nl|en|de")) {
                event(id, "error", "language");
                resolve(call, false);
                return;
            }
            session = id;
            pending = call;
            try {
                if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
                    finish(id, "error", "offline");
                    return;
                }
                if (getPermissionState("microphone") != PermissionState.GRANTED) {
                    requestPermissionForAlias("microphone", call, "microphonePermission");
                } else begin(call);
            } catch (RuntimeException error) {
                finish(id, "error", "offline");
            }
        });
    }

    @PermissionCallback
    private void microphonePermission(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String id = call.getString("session");
            if (!current(id) || pending == null) return;
            if (getPermissionState("microphone") != PermissionState.GRANTED)
                finish(id, "error", "microphone");
            else begin(call);
        });
    }

    private void begin(PluginCall call) {
        String id = call.getString("session");
        String locale = Locale.forLanguageTag(call.getString("lang", "fr-BE")).toLanguageTag();
        if (!current(id)) return;
        try {
            // Le créateur standard peut utiliser un service distant : ne jamais l'appeler.
            recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) {
                    if (current(id)) event(id, "ready", locale);
                }
                @Override public void onResults(Bundle results) {
                    if (!current(id)) return;
                    ArrayList<String> text = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (text != null && !text.isEmpty() && !text.get(0).trim().isEmpty())
                        event(id, "text", text.get(0).trim());
                    finish(id, "end", "segment");
                }
                @Override public void onError(int error) {
                    if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
                        finish(id, "end", "silence");
                    } else {
                        String reason = error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "microphone" :
                            (error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED || error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE) ? "language" :
                            (error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) ? "offline" : "engine";
                        finish(id, "error", reason);
                    }
                }
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rmsdB) {}
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onPartialResults(Bundle partialResults) {}
                @Override public void onEvent(int eventType, Bundle params) {}
            });
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale);
            intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            recognizer.startListening(intent);
            pending = null;
            resolve(call, true);
        } catch (RuntimeException error) {
            finish(id, "error", "offline");
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            finish(call.getString("session"), null, "");
            call.resolve();
        });
    }
    @Override protected void handleOnPause() {
        // Une demande d'autorisation peut ouvrir un dialogue système : aucun micro n'est actif.
        if (recognizer != null) finish(session, "end", "background");
    }
    @Override protected void handleOnDestroy() {
        finish(session, null, "");
    }
}
