package io.github.fabb12.kairos;

import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Set;

/**
 * Ponte tra la pagina e il telefono (in JavaScript: window.KairosAndroid).
 * La WebView non ha la Web Speech API: qui il riconoscimento vocale (SpeechRecognizer) e la voce del
 * dispositivo (TextToSpeech) sono quelli di Android; js/android.js li presenta alla pagina con le stesse
 * interfacce del browser (SpeechRecognition e speechSynthesis), così il resto di Kairos non cambia.
 * Gli eventi tornano alla pagina come window.__kairosNative(tipo, dati).
 */
public class KairosBridge {
    private final MainActivity act;
    private final WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());

    private SpeechRecognizer rec;
    private int recId;           // sessione di ascolto attiva (gli eventi di quelle vecchie si ignorano)
    private boolean recEnded = true;

    private TextToSpeech tts;
    private boolean ttsReady;

    KairosBridge(MainActivity act, WebView web) {
        this.act = act;
        this.web = web;
        ui.post(this::initTts);
    }

    // ---------- verso la pagina ----------
    private void emit(String type, JSONObject data) {
        String js = "window.__kairosNative&&window.__kairosNative(" + JSONObject.quote(type) + "," + (data == null ? "{}" : data.toString()) + ")";
        ui.post(() -> web.evaluateJavascript(js, null));
    }

    private static JSONObject obj(Object... kv) {
        JSONObject o = new JSONObject();
        try { for (int i = 0; i + 1 < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); } catch (Exception ignored) {}
        return o;
    }

    @JavascriptInterface
    public int version() { return 1; }

    @JavascriptInterface
    public String appVersion() { return act.appVersion(); }

    // ---------- riconoscimento vocale ----------
    @JavascriptInterface
    public boolean srAvailable() { return SpeechRecognizer.isRecognitionAvailable(act); }

    @JavascriptInterface
    public void srStart(int id, String lang, boolean interim) {
        ui.post(() -> act.withMic(() -> startRec(id, lang, interim), () -> {
            emit("srerror", obj("id", id, "error", "not-allowed"));
            emit("srend", obj("id", id));
        }));
    }

    private void startRec(int id, String lang, boolean interim) {
        destroyRec();
        recId = id;
        recEnded = false;
        try {
            rec = SpeechRecognizer.createSpeechRecognizer(act);
        } catch (Exception e) {
            emit("srerror", obj("id", id, "error", "service-not-allowed"));
            emit("srend", obj("id", id));
            recEnded = true;
            return;
        }
        rec.setRecognitionListener(new RecognitionListener() {
            boolean speech;

            private boolean mine() { return id == recId && !recEnded; }

            private void finish() {
                if (!mine()) return;
                recEnded = true;
                emit("srend", obj("id", id));
            }

            @Override public void onReadyForSpeech(Bundle b) { if (mine()) emit("srstart", obj("id", id)); }

            @Override public void onBeginningOfSpeech() {
                if (!mine() || speech) return;
                speech = true;
                emit("srspeechstart", obj("id", id));
            }

            @Override public void onRmsChanged(float db) {}
            @Override public void onBufferReceived(byte[] buf) {}

            @Override public void onEndOfSpeech() { if (mine()) emit("srspeechend", obj("id", id)); }

            @Override public void onError(int err) {
                if (!mine()) return;
                emit("srerror", obj("id", id, "error", errName(err)));
                finish();
            }

            @Override public void onResults(Bundle b) {
                if (!mine()) return;
                String t = best(b);
                if (t.isEmpty()) emit("srerror", obj("id", id, "error", "no-speech"));
                else emit("srresult", obj("id", id, "text", t, "final", true, "conf", conf(b)));
                finish();
            }

            @Override public void onPartialResults(Bundle b) {
                if (!mine()) return;
                String t = best(b);
                if (!t.isEmpty()) emit("srresult", obj("id", id, "text", t, "final", false, "conf", 0));
            }

            @Override public void onEvent(int type, Bundle b) {}
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        String tag = lang == null || lang.isEmpty() ? "it-IT" : lang;
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, tag);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, tag);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, interim);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, act.getPackageName());
        try {
            rec.startListening(i);
        } catch (Exception e) {
            emit("srerror", obj("id", id, "error", "audio-capture"));
            recEnded = true;
            emit("srend", obj("id", id));
        }
    }

    private static String best(Bundle b) {
        ArrayList<String> r = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return r == null || r.isEmpty() || r.get(0) == null ? "" : r.get(0);
    }

    private static double conf(Bundle b) {
        float[] c = b == null ? null : b.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);
        return c == null || c.length == 0 || c[0] < 0 ? 0 : c[0];
    }

    // i codici di Android tradotti in quelli del browser, che Kairos già conosce
    private static String errName(int e) {
        switch (e) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: return "no-speech";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: return "not-allowed";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
            case SpeechRecognizer.ERROR_SERVER: return "network";
            case SpeechRecognizer.ERROR_AUDIO:
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY: return "audio-capture";
            case SpeechRecognizer.ERROR_CLIENT: return "aborted";
            default: return Build.VERSION.SDK_INT >= 31 && e == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED ? "language-not-supported" : "network";
        }
    }

    @JavascriptInterface
    public void srStop(int id) {
        ui.post(() -> { if (id == recId && rec != null && !recEnded) try { rec.stopListening(); } catch (Exception ignored) {} });
    }

    @JavascriptInterface
    public void srAbort(int id) {
        ui.post(() -> {
            if (id != recId) return;
            recEnded = true;   // la pagina chiude la sessione da sé: niente più eventi
            destroyRec();
        });
    }

    private void destroyRec() {
        if (rec == null) return;
        try { rec.cancel(); } catch (Exception ignored) {}
        try { rec.destroy(); } catch (Exception ignored) {}
        rec = null;
    }

    // ---------- voce del dispositivo ----------
    private void initTts() {
        tts = new TextToSpeech(act, status -> {
            ttsReady = status == TextToSpeech.SUCCESS;
            if (!ttsReady) return;
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { emit("ttsstart", obj("id", id)); }
                @Override public void onDone(String id) { emit("ttsend", obj("id", id)); }
                @Override @SuppressWarnings("deprecation") public void onError(String id) { emit("ttserror", obj("id", id)); }
                @Override public void onError(String id, int code) { emit("ttserror", obj("id", id)); }
                @Override public void onStop(String id, boolean interrupted) { emit("ttserror", obj("id", id, "error", "interrupted")); }
                @Override public void onRangeStart(String id, int start, int end, int frame) { emit("ttsboundary", obj("id", id, "charIndex", start)); }
            });
            emit("ttsvoices", null);
        });
    }

    @JavascriptInterface
    public boolean ttsReady() { return ttsReady; }

    @JavascriptInterface
    public String ttsVoices() {
        JSONArray a = new JSONArray();
        if (!ttsReady) return a.toString();
        try {
            Set<Voice> vs = tts.getVoices();
            Voice def = tts.getDefaultVoice();
            if (vs != null) for (Voice v : vs) {
                if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                JSONObject o = new JSONObject();
                o.put("name", v.getName());
                o.put("lang", v.getLocale().toLanguageTag());
                o.put("local", !v.isNetworkConnectionRequired());
                o.put("def", def != null && def.getName().equals(v.getName()));
                a.put(o);
            }
        } catch (Exception ignored) {}
        return a.toString();
    }

    @JavascriptInterface
    public void ttsSpeak(String id, String text, String lang, String voice, float rate, float pitch, float volume) {
        ui.post(() -> {
            if (!ttsReady) { emit("ttserror", obj("id", id, "error", "synthesis-unavailable")); return; }
            boolean set = false;
            if (voice != null && !voice.isEmpty()) {
                try {
                    for (Voice v : tts.getVoices()) if (v.getName().equals(voice)) { set = tts.setVoice(v) == TextToSpeech.SUCCESS; break; }
                } catch (Exception ignored) {}
            }
            if (!set && lang != null && !lang.isEmpty()) tts.setLanguage(Locale.forLanguageTag(lang));
            tts.setSpeechRate(rate > 0 ? rate : 1f);
            tts.setPitch(pitch > 0 ? pitch : 1f);
            Bundle p = new Bundle();
            p.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, Math.max(0f, Math.min(1f, volume)));
            if (tts.speak(text, TextToSpeech.QUEUE_ADD, p, id) != TextToSpeech.SUCCESS) emit("ttserror", obj("id", id, "error", "synthesis-failed"));
        });
    }

    @JavascriptInterface
    public void ttsCancel() { ui.post(() -> { if (tts != null) tts.stop(); }); }

    // ---------- altro ----------
    @JavascriptInterface
    public void keepAwake(boolean on) { act.keepAwake(on); }

    @JavascriptInterface
    public void openSettings() { ui.post(act::openAppSettings); }

    @JavascriptInterface
    public void openUrl(String url) { ui.post(() -> act.openExternal(Uri.parse(url))); }

    /** Salva un file creato dalla pagina (es. un documento Word) nella cartella Download/Kairos. */
    @JavascriptInterface
    public boolean saveFile(String name, String mime, String b64) {
        try {
            byte[] data = Base64.decode(b64, Base64.DEFAULT);
            String safe = name == null || name.isEmpty() ? "kairos-file" : name.replaceAll("[\\\\/:*?\"<>|]", "_");
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
                v.put(MediaStore.MediaColumns.MIME_TYPE, mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Kairos");
                Uri u = act.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) throw new Exception("insert");
                try (OutputStream o = act.getContentResolver().openOutputStream(u)) { o.write(data); }
                act.toast("Salvato in Download/Kairos: " + safe);
            } else {
                File dir = act.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                File f = new File(dir, safe);
                try (FileOutputStream o = new FileOutputStream(f)) { o.write(data); }
                act.toast("Salvato in " + f.getAbsolutePath());
            }
            return true;
        } catch (Exception e) {
            act.toast("Non riesco a salvare il file.");
            return false;
        }
    }

    // ---------- ciclo di vita ----------
    void pause() {
        ui.post(() -> {
            if (rec != null && !recEnded) { recEnded = true; destroyRec(); emit("srerror", obj("id", recId, "error", "aborted")); emit("srend", obj("id", recId)); }
            if (tts != null) tts.stop();
        });
    }

    void destroy() {
        destroyRec();
        if (tts != null) { tts.stop(); tts.shutdown(); tts = null; }
    }
}
