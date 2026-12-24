package io.github.fabb12.kairos;

import android.content.ComponentName;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.content.pm.ResolveInfo;
import android.media.AudioManager;
import android.provider.MediaStore;
import android.speech.RecognitionService;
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
import java.util.List;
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
    private MainActivity act;   // cambia se l'app viene chiusa e riaperta durante il simposio (la pagina resta la stessa)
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

    /** la nuova attività che mostra la stessa pagina (riaperta dopo una chiusura durante il simposio) */
    void attach(MainActivity a) { if (a != null) act = a; }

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

    @JavascriptInterface
    public int versionCode() { return act.versionCode(); }

    // ---------- riconoscimento vocale ----------
    /* Il riconoscimento vocale di Android cambia molto da telefono a telefono: il servizio predefinito a volte
       non è quello di Google (Samsung, Xiaomi…), a volte non ha la lingua, a volte cade. Si provano in ordine:
       Google, il servizio predefinito, gli altri servizi installati e (Android 12+) il riconoscimento sul
       dispositivo; quello che funziona viene ricordato. Gli errori "di servizio" prima che tu parli non
       arrivano alla pagina: si passa da soli al servizio successivo. */
    private static final String GOOGLE_PKG = "com.google.android.googlequicksearchbox";
    private static final Object DEFAULT_SVC = "default", ON_DEVICE = "ondevice";
    private List<Object> cands;
    private int cand = -1;          // servizio in uso (indice in cands)
    private Object recCand;         // servizio con cui è stato creato rec
    private int token;              // ogni tentativo ha il suo: gli eventi dei tentativi vecchi si ignorano
    private int tries;              // tentativi in questa sessione
    private boolean noLang;         // riprova senza indicare la lingua (servizio che non la conosce)
    private String lastLang = "it-IT";
    private boolean lastInterim;

    private List<Object> candidates() {
        if (cands != null) return cands;
        cands = new ArrayList<>();
        ComponentName google = null;
        List<ComponentName> others = new ArrayList<>();
        try {
            List<ResolveInfo> l = act.getPackageManager().queryIntentServices(new Intent(RecognitionService.SERVICE_INTERFACE), 0);
            for (ResolveInfo ri : l) {
                if (ri.serviceInfo == null) continue;
                ComponentName cn = new ComponentName(ri.serviceInfo.packageName, ri.serviceInfo.name);
                if (GOOGLE_PKG.equals(cn.getPackageName()) && google == null) google = cn; else others.add(cn);
            }
        } catch (Exception ignored) {}
        if (google != null) cands.add(google);
        if (SpeechRecognizer.isRecognitionAvailable(act)) cands.add(DEFAULT_SVC);
        cands.addAll(others);
        if (Build.VERSION.SDK_INT >= 31) {
            try { if (SpeechRecognizer.isOnDeviceRecognitionAvailable(act)) cands.add(ON_DEVICE); } catch (Exception ignored) {}
        }
        String saved = act.getSharedPreferences("kairos", 0).getString("srService", "");
        cand = 0;
        for (int k = 0; k < cands.size(); k++) if (label(cands.get(k)).equals(saved)) cand = k;
        return cands;
    }

    private static String label(Object c) {
        return c instanceof ComponentName ? ((ComponentName) c).flattenToShortString() : String.valueOf(c);
    }

    @JavascriptInterface
    public boolean srAvailable() { return !candidates().isEmpty(); }

    @JavascriptInterface
    public String srInfo() {
        List<Object> c = candidates();
        return c.isEmpty() ? "nessun servizio" : label(c.get(Math.max(0, cand))) + " (" + c.size() + " disponibili)";
    }

    @JavascriptInterface
    public void srStart(int id, String lang, boolean interim) {
        ui.post(() -> act.withMic(() -> {
            recId = id; recEnded = false; tries = 0; noLang = false;
            lastLang = lang == null || lang.isEmpty() ? "it-IT" : lang; lastInterim = interim;
            attempt(id);
        }, () -> {
            emit("srerror", obj("id", id, "error", "not-allowed"));
            emit("srend", obj("id", id));
        }));
    }

    private SpeechRecognizer create(Object c) {
        if (ON_DEVICE.equals(c) && Build.VERSION.SDK_INT >= 31) return SpeechRecognizer.createOnDeviceSpeechRecognizer(act);
        if (c instanceof ComponentName) return SpeechRecognizer.createSpeechRecognizer(act, (ComponentName) c);
        return SpeechRecognizer.createSpeechRecognizer(act);
    }

    private void attempt(int id) {
        if (id != recId || recEnded) return;
        List<Object> c = candidates();
        if (c.isEmpty()) { fail(id, "service-not-allowed", -1); return; }
        Object svc = c.get(cand);
        tries++;
        final int tok = ++token;
        try {
            if (rec == null || recCand != svc) { destroyRec(); rec = create(svc); recCand = svc; }
            else try { rec.cancel(); } catch (Exception ignored) {}
        } catch (Exception e) {
            destroyRec();
            if (!next(id, -1)) fail(id, "network", -1);
            return;
        }
        rec.setRecognitionListener(new RecognitionListener() {
            boolean speech, ready, partial;

            private boolean mine() { return tok == token && id == recId && !recEnded; }

            private void finish() {
                if (!mine()) return;
                recEnded = true;
                beepOn();
                emit("srend", obj("id", id));
            }

            private void works() {
                act.getSharedPreferences("kairos", 0).edit().putString("srService", label(svc)).apply();
            }

            @Override public void onReadyForSpeech(Bundle b) {
                if (!mine() || ready) return;
                beepReady();
                ready = true;
                emit("srstart", obj("id", id, "svc", label(svc)));
            }

            @Override public void onBeginningOfSpeech() {
                if (!mine() || speech) return;
                speech = true;
                if (!ready) { ready = true; emit("srstart", obj("id", id, "svc", label(svc))); }
                emit("srspeechstart", obj("id", id));
            }

            @Override public void onRmsChanged(float db) {}
            @Override public void onBufferReceived(byte[] buf) {}

            @Override public void onEndOfSpeech() { if (mine()) emit("srspeechend", obj("id", id)); }

            @Override public void onError(int err) {
                if (!mine()) return;
                // errore del servizio prima di sentire qualcosa: si cambia strada senza disturbare la pagina
                if (!speech && !partial && serviceError(err) && next(id, err)) return;
                if (err == SpeechRecognizer.ERROR_NO_MATCH || err == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) works();
                emit("srerror", obj("id", id, "error", errName(err), "code", err, "svc", label(svc)));
                finish();
            }

            @Override public void onResults(Bundle b) {
                if (!mine()) return;
                works();
                String t = best(b);
                if (t.isEmpty()) emit("srerror", obj("id", id, "error", "no-speech"));
                else emit("srresult", obj("id", id, "text", t, "final", true, "conf", conf(b)));
                finish();
            }

            @Override public void onPartialResults(Bundle b) {
                if (!mine()) return;
                String t = best(b);
                if (t.isEmpty()) return;
                partial = true;
                if (!ready) { ready = true; emit("srstart", obj("id", id, "svc", label(svc))); }
                emit("srresult", obj("id", id, "text", t, "final", false, "conf", 0));
            }

            @Override public void onEvent(int type, Bundle b) {}
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        if (!noLang) {
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lastLang);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lastLang);
        }
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, lastInterim);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, act.getPackageName());
        try {
            beepOff();
            rec.startListening(i);
        } catch (Exception e) {
            destroyRec();
            if (!next(id, -1)) fail(id, "audio-capture", -1);
        }
    }

    // errori che dipendono dal servizio (non da te): vale la pena provarne un altro
    private static boolean serviceError(int e) {
        switch (e) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return false;
            default:
                return true;
        }
    }

    /** Prossimo tentativo nella stessa sessione: prima senza lingua (se il problema è la lingua), poi un altro servizio. */
    private boolean next(int id, int err) {
        int n = candidates().size();
        if (tries >= n * 2 + 1) return false;
        boolean langErr = err == 12 || err == 13;   // ERROR_LANGUAGE_NOT_SUPPORTED / UNAVAILABLE (Android 12+)
        if (langErr && !noLang) noLang = true;
        else {
            if (n < 2 && err != SpeechRecognizer.ERROR_RECOGNIZER_BUSY && err != 11 && err != SpeechRecognizer.ERROR_CLIENT) return false;
            if (n >= 2) cand = (cand + 1) % n;
            noLang = false;
            destroyRec();   // servizio caduto o occupato: si riparte da un riconoscitore nuovo
        }
        emit("srlog", obj("id", id, "msg", "riconoscimento: errore " + err + ", riprovo con " + label(candidates().get(cand)) + (noLang ? " senza lingua" : "")));
        ui.postDelayed(() -> attempt(id), 250);
        return true;
    }

    private void fail(int id, String error, int code) {
        if (id != recId || recEnded) return;
        recEnded = true;
        beepOn();
        emit("srerror", obj("id", id, "error", error, "code", code, "svc", cands == null || cands.isEmpty() ? "-" : label(cands.get(Math.max(0, cand)))));
        emit("srend", obj("id", id));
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
            case SpeechRecognizer.ERROR_AUDIO:
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY: return "audio-capture";
            case SpeechRecognizer.ERROR_CLIENT: return "aborted";
            case 12: case 13: return "language-not-supported";
            default: return "network";   // rete, server, servizio caduto, troppe richieste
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
            token++;
            beepOn();
            if (rec != null) try { rec.cancel(); } catch (Exception ignored) {}
        });
    }

    private void destroyRec() {
        if (rec == null) return;
        try { rec.cancel(); } catch (Exception ignored) {}
        try { rec.destroy(); } catch (Exception ignored) {}
        rec = null;
        recCand = null;
    }

    /* Silenzio sul "bip" del riconoscimento vocale: molti telefoni suonano un segnale quando inizia (e finisce)
       l'ascolto. Durante l'ascolto si azzerano i suoni di sistema e delle notifiche; l'audio multimediale solo per
       l'istante in cui il riconoscimento parte (così la musica in sottofondo non resta muta). Tutto torna come
       prima a fine ascolto, in ogni caso entro pochi secondi. */
    private final java.util.Set<Integer> mutedByUs = new java.util.HashSet<>();
    private final Runnable unmuteMusic = () -> setMute(false, true);
    private final Runnable unmuteAll = () -> { setMute(false, true); setMute(false, false); };

    private void setMute(boolean on, boolean music) {
        int[] streams = music ? new int[]{AudioManager.STREAM_MUSIC} : new int[]{AudioManager.STREAM_SYSTEM, AudioManager.STREAM_NOTIFICATION};
        AudioManager am = (AudioManager) act.getSystemService(android.content.Context.AUDIO_SERVICE);
        if (am == null) return;
        for (int st : streams) {
            try {
                if (on) {
                    // già muto per scelta tua: non lo tocchiamo (e a fine ascolto non lo riaccendiamo)
                    if (mutedByUs.contains(st) || am.isStreamMute(st)) continue;
                    am.adjustStreamVolume(st, AudioManager.ADJUST_MUTE, 0);
                    mutedByUs.add(st);
                } else if (mutedByUs.remove(st)) {
                    am.adjustStreamVolume(st, AudioManager.ADJUST_UNMUTE, 0);
                }
            } catch (Exception ignored) {}   // "Non disturbare" attivo: Android non lo permette, pazienza
        }
    }

    private void beepOff() {
        ui.removeCallbacks(unmuteMusic); ui.removeCallbacks(unmuteAll);
        setMute(true, false); setMute(true, true);
        ui.postDelayed(unmuteMusic, 1500);    // al più tardi, la musica torna dopo 1,5 s
        ui.postDelayed(unmuteAll, 30000);     // rete di sicurezza
    }

    private void beepReady() { ui.removeCallbacks(unmuteMusic); ui.postDelayed(unmuteMusic, 350); }

    private void beepOn() {
        ui.removeCallbacks(unmuteMusic); ui.removeCallbacks(unmuteAll);
        ui.postDelayed(unmuteAll, 600);       // il segnale di fine arriva subito dopo la chiusura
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

    // lavoro in secondo piano (simposio): vedi MainActivity.setBackground e SymposiumService
    @JavascriptInterface
    public void bgStart(String title, String text) { act.setBackground(true, title, text); }

    @JavascriptInterface
    public void bgUpdate(String title, String text) { act.updateBackground(title, text); }

    @JavascriptInterface
    public void bgStop() { act.setBackground(false, null, null); }

    // inizio del simposio (ms, 0 = nessuno): il cronometro della notifica «Simposio in corso»
    @JavascriptInterface
    public void bgSince(double ms) { SymposiumService.since = ms > 0 ? (long) ms : 0; }

    @JavascriptInterface
    public void bgDone(String title, String text) { act.doneBackground(title, text); }

    @JavascriptInterface
    public void openSettings() { ui.post(act::openAppSettings); }

    @JavascriptInterface
    public void openUrl(String url) { ui.post(() -> act.openExternal(Uri.parse(url))); }

    /* ---------- file salvati da Kairos: cartella Download/Kairos ----------
       Il salvataggio risponde alla pagina con l'evento "filesaved" (nome vero, che Android può cambiare se esiste già,
       indirizzo per aprirlo e percorso da mostrare). La pagina poi può aprire il file o la cartella. */
    static final String FOLDER = "Kairos";

    @JavascriptInterface
    public void saveFile(int id, String name, String mime, String b64) {
        String m = mime == null || mime.isEmpty() ? "application/octet-stream" : mime.replaceAll(";.*$", "");
        String safe = name == null || name.trim().isEmpty() ? "kairos-file" : name.trim().replaceAll("[\\\\/:*?\"<>|]", "_");
        byte[] data;
        try { data = Base64.decode(b64, Base64.DEFAULT); }
        catch (Exception e) { emit("filesaved", obj("id", id, "ok", false, "err", "file non valido")); return; }
        if (Build.VERSION.SDK_INT >= 29) { new Thread(() -> saveQ(id, safe, m, data)).start(); return; }
        // Android 9 e precedenti: per scrivere in Download serve il permesso
        ui.post(() -> act.withPerm(android.Manifest.permission.WRITE_EXTERNAL_STORAGE,
                () -> new Thread(() -> saveLegacy(id, safe, m, data)).start(),
                () -> emit("filesaved", obj("id", id, "ok", false, "err", "permesso per salvare i file negato"))));
    }

    private void saveQ(int id, String name, String mime, byte[] data) {
        try {
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER);
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            android.content.ContentResolver cr = act.getContentResolver();
            Uri u = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (u == null) throw new Exception("Android non ha creato il file");
            try (OutputStream o = cr.openOutputStream(u)) { if (o == null) throw new Exception("file non scrivibile"); o.write(data); }
            ContentValues done = new ContentValues(); done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(u, done, null, null);
            String real = name;   // se esiste già un file con lo stesso nome Android aggiunge " (1)"
            try (android.database.Cursor c = cr.query(u, new String[]{MediaStore.MediaColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst() && c.getString(0) != null) real = c.getString(0);
            }
            lastUri = u; lastMime = mime;
            emit("filesaved", obj("id", id, "ok", true, "name", real, "uri", u.toString(), "mime", mime, "path", "Download/" + FOLDER + "/" + real));
        } catch (Exception e) {
            emit("filesaved", obj("id", id, "ok", false, "err", String.valueOf(e.getMessage())));
        }
    }

    @SuppressWarnings("deprecation")
    private void saveLegacy(int id, String name, String mime, byte[] data) {
        try {
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), FOLDER);
            if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("cartella non creata");
            File f = new File(dir, name);
            String stem = name.replaceAll("\\.[^.]*$", ""), ext = name.length() > stem.length() ? name.substring(stem.length()) : "";
            for (int k = 1; f.exists() && k < 100; k++) f = new File(dir, stem + " (" + k + ")" + ext);
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(data); }
            final File saved = f;
            android.media.MediaScannerConnection.scanFile(act, new String[]{f.getAbsolutePath()}, new String[]{mime}, (p, u) -> {
                lastUri = u; lastMime = mime;
                emit("filesaved", obj("id", id, "ok", true, "name", saved.getName(), "uri", u == null ? "" : u.toString(), "mime", mime,
                        "path", "Download/" + FOLDER + "/" + saved.getName()));
            });
        } catch (Exception e) {
            emit("filesaved", obj("id", id, "ok", false, "err", String.valueOf(e.getMessage())));
        }
    }

    private Uri lastUri;
    private String lastMime;

    /** Apre un file salvato con l'app predefinita per quel tipo (lettore PDF, Word…); se non ce n'è una, Android chiede
     *  quale usare («Solo una volta» o «Sempre»). Senza indirizzo apre l'ultimo salvato. */
    @JavascriptInterface
    public boolean openFile(String uri, String mime) {
        Uri u = uri == null || uri.isEmpty() ? lastUri : Uri.parse(uri);
        String m = mime == null || mime.isEmpty() ? lastMime : mime;
        if (u == null) { act.toast("Non trovo il file da aprire."); return false; }
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(u, m == null || m.isEmpty() ? "*/*" : m);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try { act.startActivity(i); return true; }
        catch (Exception e) { act.toast("Nessuna app per aprire questo file."); return false; }
    }

    /** Apre la cartella Download/Kairos nel gestore file; se il telefono non lo permette, l'elenco dei download. */
    @JavascriptInterface
    public String openFolder() {
        // 1) gestore file di sistema, direttamente sulla cartella
        try {
            Uri dir = android.provider.DocumentsContract.buildDocumentUri("com.android.externalstorage.documents",
                    "primary:" + Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(dir, "vnd.android.document/directory");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
            return "folder";
        } catch (Exception ignored) {}
        // 2) app dei download
        try {
            act.startActivity(new Intent(android.app.DownloadManager.ACTION_VIEW_DOWNLOADS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return "downloads";
        } catch (Exception ignored) {}
        act.toast("Apri l'app File e vai in Download › " + FOLDER + ".");
        return "none";
    }

    /* ---------- aggiornamento dell'app ----------
       Scarica la nuova APK (DownloadManager, nella cartella privata dell'app: niente permessi) e apre
       l'installazione di Android. Avanzamento e esito tornano alla pagina come "updprogress" / "upderror" / "updready". */
    private long updId = -1;

    @JavascriptInterface
    public boolean updating() { return updId >= 0; }

    @JavascriptInterface
    public void installUpdate(String url) {
        ui.post(() -> {
            if (updId >= 0) { act.toast("Sto già scaricando l'aggiornamento…"); return; }
            try {
                android.app.DownloadManager dm = (android.app.DownloadManager) act.getSystemService(android.content.Context.DOWNLOAD_SERVICE);
                File old = new File(act.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "kairos-update.apk");
                if (old.exists()) old.delete();
                android.app.DownloadManager.Request r = new android.app.DownloadManager.Request(Uri.parse(url))
                        .setTitle("Aggiornamento di Kairos")
                        .setMimeType("application/vnd.android.package-archive")
                        .setNotificationVisibility(android.app.DownloadManager.Request.VISIBILITY_VISIBLE)
                        .setDestinationInExternalFilesDir(act, Environment.DIRECTORY_DOWNLOADS, "kairos-update.apk");
                updId = dm.enqueue(r);
                emit("updprogress", obj("pct", 0));
                ui.postDelayed(() -> watchUpdate(dm), 500);
            } catch (Exception e) {
                updId = -1;
                emit("upderror", obj("err", String.valueOf(e.getMessage())));
            }
        });
    }

    private void watchUpdate(android.app.DownloadManager dm) {
        if (updId < 0) return;
        int status = -1; long got = 0, tot = -1;
        try (android.database.Cursor c = dm.query(new android.app.DownloadManager.Query().setFilterById(updId))) {
            if (c != null && c.moveToFirst()) {
                status = c.getInt(c.getColumnIndexOrThrow(android.app.DownloadManager.COLUMN_STATUS));
                got = c.getLong(c.getColumnIndexOrThrow(android.app.DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                tot = c.getLong(c.getColumnIndexOrThrow(android.app.DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            }
        } catch (Exception ignored) {}
        if (status == android.app.DownloadManager.STATUS_SUCCESSFUL) {
            Uri u = dm.getUriForDownloadedFile(updId);
            updId = -1;
            if (u == null) { emit("upderror", obj("err", "file scaricato non trovato")); return; }
            emit("updready", obj());
            act.installApk(u);
            return;
        }
        if (status == android.app.DownloadManager.STATUS_FAILED || status == -1) {
            updId = -1;
            emit("upderror", obj("err", status == -1 ? "download annullato" : "download non riuscito"));
            return;
        }
        if (tot > 0) emit("updprogress", obj("pct", (int) (got * 100 / tot)));
        ui.postDelayed(() -> watchUpdate(dm), 700);
    }

    // ---------- ciclo di vita ----------
    void pause() {
        ui.post(() -> {
            unmuteAll.run(); if (!recEnded) { recEnded = true; token++; destroyRec(); emit("srerror", obj("id", recId, "error", "aborted")); emit("srend", obj("id", recId)); }
            if (tts != null) tts.stop();
        });
    }

    void destroy() {
        ui.removeCallbacks(unmuteMusic); ui.removeCallbacks(unmuteAll); unmuteAll.run();
        destroyRec();
        if (tts != null) { tts.stop(); tts.shutdown(); tts = null; }
    }
}
