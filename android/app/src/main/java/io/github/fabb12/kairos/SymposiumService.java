package io.github.fabb12.kairos;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/**
 * Servizio in primo piano per il lavoro che deve continuare con l'app in secondo piano o lo schermo spento
 * (il simposio di esperti, che in secondo piano continua in silenzio: richieste al modello, niente voci):
 * mostra la notifica «Simposio in corso» con chi sta parlando e tiene acceso il
 * processore (PARTIAL_WAKE_LOCK). Lo avvia e lo ferma la pagina tramite KairosBridge.bgStart / bgStop;
 * mentre è attivo MainActivity non mette in pausa la WebView.
 */
public class SymposiumService extends Service {
    static final String CHANNEL = "kairos-bg";
    static final int NOTIF_ID = 7301;
    static final String EXTRA_TITLE = "title", EXTRA_TEXT = "text";

    private PowerManager.WakeLock cpu;
    /** inizio del simposio (ms): la notifica mostra da quanto dura, con un cronometro che avanza anche ad app chiusa */
    static volatile long since;

    static void start(Context c, String title, String text) {
        Intent i = new Intent(c, SymposiumService.class).putExtra(EXTRA_TITLE, title).putExtra(EXTRA_TEXT, text);
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception e) { android.util.Log.w("Kairos", "servizio in primo piano non avviato", e); }
    }

    static void stop(Context c) {
        try { c.stopService(new Intent(c, SymposiumService.class)); } catch (Exception ignored) {}
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String title = intent != null ? intent.getStringExtra(EXTRA_TITLE) : null;
        String text = intent != null ? intent.getStringExtra(EXTRA_TEXT) : null;
        Notification n = build(title == null ? "Kairos" : title, text == null ? "" : text);
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(NOTIF_ID, n);
        } catch (Exception e) {
            android.util.Log.w("Kairos", "startForeground rifiutato", e);
            stopSelf(); return START_NOT_STICKY;
        }
        if (cpu == null) {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            if (pm != null) {
                cpu = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Kairos:simposio");
                cpu.setReferenceCounted(false);
                cpu.acquire(4 * 60 * 60 * 1000L);   // al massimo 4 ore, poi si rilascia da solo
            }
        }
        return START_NOT_STICKY;
    }

    Notification build(String title, String text) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm != null && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Simposio in corso", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Il simposio continua con l'app in secondo piano o lo schermo spento");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        int pf = Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0;
        PendingIntent open = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT), pf);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        b.setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(open)
                .setOngoing(true)
                .setOnlyAlertOnce(true);
        if (since > 0) b.setWhen(since).setShowWhen(true).setUsesChronometer(true);
        else b.setShowWhen(false);
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    // aggiorna il testo della notifica (chi sta parlando) senza riavviare il servizio
    static void update(Context c, String title, String text) {
        NotificationManager nm = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
        if (nm == null || running == null) return;
        try { nm.notify(NOTIF_ID, running.build(title, text)); } catch (Exception ignored) {}
    }

    // a simposio finito con l'app in secondo piano: il servizio si ferma (il processore può riposare) e resta
    // una notifica normale «Simposio concluso» che, toccata, riapre Kairos sul resoconto
    static final String CHANNEL_DONE = "kairos-done";
    static final int NOTIF_DONE = 7302;

    static void done(Context c, String title, String text) {
        stop(c);
        NotificationManager nm = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL_DONE) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_DONE, "Simposio concluso", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("Avvisa quando il simposio finisce con l'app in secondo piano: toccala per il resoconto");
            nm.createNotificationChannel(ch);
        }
        int pf = Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0;
        PendingIntent open = PendingIntent.getActivity(c, 1,
                new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT), pf);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL_DONE) : new Notification.Builder(c);
        b.setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(open)
                .setAutoCancel(true);
        try { nm.notify(NOTIF_DONE, b.build()); } catch (Exception e) { android.util.Log.w("Kairos", "notifica non mostrata", e); }
    }

    static void clearDone(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
        if (nm != null) try { nm.cancel(NOTIF_DONE); } catch (Exception ignored) {}
    }

    private static SymposiumService running;

    @Override
    public void onCreate() { super.onCreate(); running = this; }

    @Override
    public void onDestroy() {
        running = null;
        if (cpu != null && cpu.isHeld()) try { cpu.release(); } catch (Exception ignored) {}
        cpu = null;
        super.onDestroy();
    }

    // Android 15: i servizi «dataSync» hanno un tempo massimo al giorno; scaduto, ci si ferma (la pagina resta aperta)
    @Override
    public void onTimeout(int startId, int fgsType) { stopSelf(); }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
