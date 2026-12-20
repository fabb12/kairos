package io.github.fabb12.kairos;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.MutableContextWrapper;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

/**
 * Kairos come app Android: una WebView che apre il sito di Kairos e gestisce da sé i permessi
 * (microfono, fotocamera, posizione), così non dipendono più dalle impostazioni del browser.
 * Il riconoscimento e la sintesi vocale, che la WebView non ha, arrivano dal telefono tramite {@link KairosBridge}.
 */
public class MainActivity extends Activity {
    static final String START_URL = "https://fabb12.github.io/kairos/";
    static final String HOST = "fabb12.github.io";
    static final String PATH = "/kairos";

    private static final int REQ_START = 1, REQ_WEB = 2, REQ_FILE = 3, REQ_GEO = 4, REQ_BRIDGE = 5, REQ_NOTIF = 6;

    WebView web;
    private FrameLayout root;
    private KairosBridge bridge;
    private View customView;
    private WebChromeClient.CustomViewCallback customCb;
    private PermissionRequest pendingWeb;
    private ValueCallback<Uri[]> fileCb;
    private GeolocationPermissions.Callback geoCb;
    private String geoOrigin;
    private Runnable afterBridgePerm;
    private boolean askedSettings, askedNotif;
    /** lavoro in secondo piano (simposio): la WebView non va in pausa e c'è il servizio in primo piano.
     *  Statico: se l'app viene chiusa (tasto Indietro, app recenti) la pagina resta viva e la nuova attività la ritrova */
    private static boolean bgKeep;
    /** la pagina tenuta in vita dopo la chiusura dell'attività, mentre il simposio continua (servizio in primo piano) */
    private static WebView keptWeb;
    private static KairosBridge keptBridge;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0a0620"));
        // l'app era stata chiusa durante un simposio: si riprende la stessa pagina, che nel frattempo ha continuato
        boolean resumed = keptWeb != null;
        if (resumed) {
            web = keptWeb; bridge = keptBridge; keptWeb = null; keptBridge = null;
            if (web.getContext() instanceof MutableContextWrapper) ((MutableContextWrapper) web.getContext()).setBaseContext(this);
            if (web.getParent() instanceof ViewGroup) ((ViewGroup) web.getParent()).removeView(web);
            bridge.attach(this);
        } else {
            // contesto sostituibile: se l'attività viene chiusa la pagina può restare viva sul contesto dell'applicazione
            web = new WebView(new MutableContextWrapper(this));
            web.setBackgroundColor(Color.parseColor("#0a0620"));
        }
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        if (resumed) {
            web.setWebViewClient(new Client());
            web.setWebChromeClient(new Chrome());
            web.setDownloadListener((url, ua, cd, mime, len) -> {
                if (url.startsWith("http")) openExternal(Uri.parse(url));
                else toast("Questo file non si può scaricare da qui.");
            });
            web.onResume();
            refreshPage();
            return;
        }

        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setGeolocationEnabled(true);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setUserAgentString(s.getUserAgentString() + " KairosApp/" + appVersion());

        bridge = new KairosBridge(this, web);
        web.addJavascriptInterface(bridge, "KairosAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener((url, ua, cd, mime, len) -> {
            if (url.startsWith("http")) openExternal(Uri.parse(url));
            else toast("Questo file non si può scaricare da qui.");
        });

        // i permessi si chiedono subito, una volta: è il motivo per cui esiste l'app
        List<String> need = missing(Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA);
        if (!need.isEmpty()) requestPermissions(need.toArray(new String[0]), REQ_START);

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(START_URL);
    }

    String appVersion() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return "?"; }
    }

    @SuppressWarnings("deprecation")
    int versionCode() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }

    // ---------- aggiornamento: installa la nuova APK scaricata ----------
    private Uri pendingApk;

    void installApk(Uri apk) {
        runOnUiThread(() -> {
            // da Android 8 serve il consenso "installa app sconosciute" per Kairos: si chiede una volta, poi si riprende da onResume
            if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                pendingApk = apk;
                toast("Consenti a Kairos di installare app, poi torna indietro: l'aggiornamento parte da solo.");
                try {
                    startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
                } catch (Exception e) { pendingApk = null; launchInstaller(apk); }
                return;
            }
            launchInstaller(apk);
        });
    }

    @SuppressWarnings("deprecation")
    private void launchInstaller(Uri apk) {
        try {
            Intent i = new Intent(Intent.ACTION_INSTALL_PACKAGE);
            i.setDataAndType(apk, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            try {
                Intent v = new Intent(Intent.ACTION_VIEW);
                v.setDataAndType(apk, "application/vnd.android.package-archive");
                v.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(v);
            } catch (Exception e2) { toast("Non riesco ad aprire l'installazione: apri kairos.apk dai download."); }
        }
    }

    // ---------- permessi ----------
    boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    private List<String> missing(String... perms) {
        List<String> out = new ArrayList<>();
        for (String p : perms) if (!has(p)) out.add(p);
        return out;
    }

    /** Usato dal ponte vocale: chiede il microfono se manca, poi esegue (o segnala il rifiuto). */
    void withMic(Runnable ok, Runnable denied) { withPerm(Manifest.permission.RECORD_AUDIO, ok, denied); }

    /** Chiede un permesso se manca, poi esegue ok (o denied se rifiutato). */
    void withPerm(String perm, Runnable ok, Runnable denied) {
        if (has(perm)) { ok.run(); return; }
        afterBridgePerm = () -> { if (has(perm)) ok.run(); else denied.run(); };
        requestPermissions(new String[]{perm}, REQ_BRIDGE);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        boolean blocked = false;
        for (int i = 0; i < perms.length; i++)
            if (res.length > i && res[i] != PackageManager.PERMISSION_GRANTED && !shouldShowRequestPermissionRationale(perms[i])) blocked = true;
        if (code == REQ_WEB && pendingWeb != null) {
            grantWeb(pendingWeb);
            pendingWeb = null;
        } else if (code == REQ_GEO && geoCb != null) {
            boolean ok = has(Manifest.permission.ACCESS_FINE_LOCATION) || has(Manifest.permission.ACCESS_COARSE_LOCATION);
            geoCb.invoke(geoOrigin, ok, false);
            geoCb = null;
        } else if (code == REQ_BRIDGE && afterBridgePerm != null) {
            Runnable r = afterBridgePerm; afterBridgePerm = null; r.run();
        }
        // negato "per sempre": l'unico modo è dalle impostazioni dell'app
        if (blocked && code != REQ_GEO && code != REQ_NOTIF) askSettings();
    }

    private void grantWeb(PermissionRequest req) {
        List<String> ok = new ArrayList<>();
        for (String r : req.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) && has(Manifest.permission.RECORD_AUDIO)) ok.add(r);
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) && has(Manifest.permission.CAMERA)) ok.add(r);
        }
        if (ok.isEmpty()) req.deny(); else req.grant(ok.toArray(new String[0]));
    }

    void askSettings() {
        if (askedSettings || isFinishing()) return;
        askedSettings = true;
        new AlertDialog.Builder(this)
                .setTitle("Permessi di Kairos")
                .setMessage("Per parlare con Kairos e farti vedere servono microfono e fotocamera. Aprili da Impostazioni → Autorizzazioni.")
                .setPositiveButton("Apri impostazioni", (d, w) -> openAppSettings())
                .setNegativeButton("Non ora", null)
                .show();
    }

    void openAppSettings() {
        try {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
        } catch (Exception e) { toast("Apri le impostazioni del telefono → App → Kairos → Autorizzazioni."); }
    }

    // ---------- link: quelli di Kairos restano qui, gli altri si aprono nell'app giusta ----------
    static boolean internal(Uri u) {
        String sc = u.getScheme();
        if (sc == null) return false;
        if (sc.equals("about") || sc.equals("blob") || sc.equals("data") || sc.equals("javascript")) return true;
        return sc.equals("https") && HOST.equalsIgnoreCase(u.getHost()) && u.getPath() != null && u.getPath().startsWith(PATH);
    }

    void openExternal(Uri u) {
        try {
            Intent i;
            if ("intent".equals(u.getScheme())) {
                i = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME);
                try { startActivity(i); return; } catch (ActivityNotFoundException e) {
                    String fb = i.getStringExtra("browser_fallback_url");
                    if (fb != null) { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(fb))); return; }
                    throw e;
                }
            }
            i = new Intent(Intent.ACTION_VIEW, u);
            i.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(i);
        } catch (Exception e) {
            toast("Nessuna app per aprire questo link.");
        }
    }

    void toast(String msg) { runOnUiThread(() -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show()); }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (internal(u)) return false;
            openExternal(u);
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest req) {
            runOnUiThread(() -> {
                List<String> need = new ArrayList<>();
                for (String r : req.getResources()) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) && !has(Manifest.permission.RECORD_AUDIO)) need.add(Manifest.permission.RECORD_AUDIO);
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) && !has(Manifest.permission.CAMERA)) need.add(Manifest.permission.CAMERA);
                }
                if (need.isEmpty()) { grantWeb(req); return; }
                if (pendingWeb != null) pendingWeb.deny();
                pendingWeb = req;
                requestPermissions(need.toArray(new String[0]), REQ_WEB);
            });
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest req) {
            if (pendingWeb == req) pendingWeb = null;
        }

        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
            if (has(Manifest.permission.ACCESS_FINE_LOCATION) || has(Manifest.permission.ACCESS_COARSE_LOCATION)) { cb.invoke(origin, true, false); return; }
            geoOrigin = origin; geoCb = cb;
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_GEO);
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
            if (fileCb != null) fileCb.onReceiveValue(null);
            fileCb = cb;
            try {
                startActivityForResult(params.createIntent(), REQ_FILE);
            } catch (Exception e) {
                fileCb = null;
                toast("Nessuna app per scegliere i file.");
                return false;
            }
            return true;
        }

        // schermo intero chiesto dalla pagina
        @Override
        public void onShowCustomView(View view, CustomViewCallback cb) {
            if (customView != null) { cb.onCustomViewHidden(); return; }
            customView = view; customCb = cb;
            root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            web.setVisibility(View.GONE);
            immersive(true);
        }

        @Override
        public void onHideCustomView() { hideCustom(); }
    }

    private void hideCustom() {
        if (customView == null) return;
        root.removeView(customView);
        customView = null;
        web.setVisibility(View.VISIBLE);
        immersive(false);
        if (customCb != null) { customCb.onCustomViewHidden(); customCb = null; }
    }

    @SuppressWarnings("deprecation")
    private void immersive(boolean on) {
        View d = getWindow().getDecorView();
        d.setSystemUiVisibility(on
                ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                  | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                : View.SYSTEM_UI_FLAG_VISIBLE);
    }

    /* ---------- lavoro in secondo piano (il simposio) ----------
       Acceso: servizio in primo piano con notifica e processore acceso (SymposiumService), WebView che non va in
       pausa quando l'app passa in secondo piano o si spegne lo schermo, processo della pagina tenuto importante. */
    void setBackground(boolean on, String title, String text) {
        runOnUiThread(() -> {
            if (on) {
                if (Build.VERSION.SDK_INT >= 33 && !askedNotif && !has(Manifest.permission.POST_NOTIFICATIONS)) {
                    askedNotif = true;
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
                }
                if (!bgKeep) SymposiumService.start(this, title, text); else SymposiumService.update(this, title, text);
                bgKeep = true;
            } else {
                SymposiumService.clearDone(this);
                if (bgKeep) { bgKeep = false; SymposiumService.stop(this); }
            }
            if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, !on);
        });
    }

    // fine del lavoro in secondo piano: si ferma il servizio e resta l'avviso «Simposio concluso»
    void doneBackground(String title, String text) {
        runOnUiThread(() -> {
            bgKeep = false;
            SymposiumService.done(this, title, text);
            if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true);
        });
    }

    void updateBackground(String title, String text) {
        runOnUiThread(() -> { if (bgKeep) SymposiumService.update(this, title, text); });
    }

    void keepAwake(boolean on) {
        runOnUiThread(() -> {
            if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == REQ_FILE && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCb = null;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (customView != null) { hideCustom(); return; }
        if (web.canGoBack()) { web.goBack(); return; }
        // durante il simposio «Indietro» manda l'app in secondo piano invece di chiuderla: la discussione continua
        if (bgKeep) { moveTaskToBack(true); return; }
        super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        // durante il simposio la pagina continua a lavorare (e a parlare) anche in secondo piano o a schermo spento
        if (!bgKeep) {
            bridge.pause();
            web.onPause();
        }
        super.onPause();
    }

    /* la pagina tornata davanti dopo la chiusura dell'app: la WebView staccata era «nascosta» e non sempre se ne accorge
       da sola; si forza il ricalcolo della visibilità e si avvisa la pagina (orologio, voci, schermo acceso) */
    private void refreshPage() {
        web.resumeTimers();
        web.post(() -> {
            web.setVisibility(View.INVISIBLE);
            web.setVisibility(View.VISIBLE);
            web.evaluateJavascript("try{dispatchEvent(new Event('kairos-resume'))}catch(e){}", null);
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        if (bgKeep) refreshPage();
        if (pendingApk != null && (Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls())) {
            Uri u = pendingApk; pendingApk = null; launchInstaller(u);
        }
    }

    @Override
    protected void onDestroy() {
        // chiusa durante il simposio (app recenti, sistema): la pagina resta viva, staccata dallo schermo, finché
        // il servizio in primo piano tiene acceso il processo; riaprendo Kairos la nuova attività la ritrova
        if (bgKeep && !isChangingConfigurations()) {
            root.removeView(web);
            if (web.getContext() instanceof MutableContextWrapper) ((MutableContextWrapper) web.getContext()).setBaseContext(getApplicationContext());
            keptWeb = web; keptBridge = bridge;   // il ponte resta legato a questa attività finché una nuova non la sostituisce
            web.resumeTimers();                   // i timer della pagina non devono fermarsi mentre è staccata
            super.onDestroy();
            return;
        }
        if (bgKeep) { bgKeep = false; SymposiumService.stop(this); }
        bridge.destroy();
        web.destroy();
        super.onDestroy();
    }
}
