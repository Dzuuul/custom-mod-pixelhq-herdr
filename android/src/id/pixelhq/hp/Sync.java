package id.pixelhq.hp;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Layanan yang terus tersambung ke server ntfy: menerima papan dari komputer dan membunyikan pertanyaan staf. */
public final class Sync extends Service {
    interface Done { void done(boolean ok, String message); }

    static final String LINK = "sambungan", ASK = "nanya", NEWS = "kabar", FINISHED = "selesai";
    private static final long CHECK_MS = 15 * 60000;
    static final String LATE = "Terkirim, tapi komputernya belum jawab. Mungkin Herdr lagi tutup; dikerjakan waktu dibuka lagi.";
    private static final int MAX_BODY = 4096; // batas satu pesan ntfy
    static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final ExecutorService OUT = Executors.newSingleThreadExecutor();
    private static final Map<String, Done> WAITING = new HashMap<>(); // perintah yang nunggu jawaban komputer; cuma dipakai di MAIN

    /** Keadaan sambungan buat ditampilkan; "" = tersambung. */
    static volatile String trouble = "Menyambung…";
    /** Papan terakhir diminta (jam server ntfy, dan jam HP), dan pesan terakhir dari komputer (sama). Cuma dipakai di MAIN. */
    private static long askedAt, askedHere, heardPc, heardPcHere;
    private static final long SILENT_MS = 20000;
    /** Komputernya gak membalas permintaan papan: mati, tidur, Herdr-nya ketutup, atau gak ada internet. */
    static boolean silent() { return trouble.isEmpty() && askedAt > heardPc && SystemClock.elapsedRealtime() - askedHere > SILENT_MS; }
    /** Ada kabar dari komputer dalam `ms` terakhir. */
    static boolean heard(long ms) { return heardPcHere > 0 && SystemClock.elapsedRealtime() - heardPcHere < ms; }
    /** Detail kartu yang terakhir diminta dari layar utama. */
    static JSONObject detail;
    /** Jawaban terakhir atas permintaan isi staf atau template (pesan versi 3), dibaca di dalam Done-nya. */
    static JSONObject reply;
    /** Layar utama yang lagi kebuka, dipanggil di MAIN tiap ada yang berubah. */
    static Runnable screen;

    private Store store;
    private volatile Thread worker;
    private volatile Relay relay;
    private volatile long heardAt;
    private String pairedWith;
    private final List<JSONObject> news = new ArrayList<>();
    private final Runnable settle = this::settle;
    private ConnectivityManager.NetworkCallback netWatch;

    static void start(Context c) {
        if (new Store(c).code() == null) return;
        try { c.startForegroundService(new Intent(c, Sync.class)); }
        catch (IllegalStateException e) { /* Android 12+ melarang dari latar belakang: nyambung lagi waktu aplikasinya dibuka */ }
    }

    /** Satu perintah: huruf perintahnya, lalu pasangan kunci dan isi (yang null dilewati). */
    static JSONObject command(String cmd, Object... pairs) {
        try {
            JSONObject o = new JSONObject().put("v", 1).put("c", cmd).put("a", System.currentTimeMillis());
            for (int i = 0; i < pairs.length; i += 2) o.putOpt((String) pairs[i], pairs[i + 1]);
            return o;
        } catch (JSONException e) { throw new IllegalArgumentException(e); }
    }

    /** Minta papan terbaru, sekalian bilang ada widget di layar utama atau gak. */
    static JSONObject hello(Context c) { return command("sync", "w", Widget.ids(c).length > 0 ? 1 : 0); }

    /** Kirim perintah ke komputer. `done` dipanggil di MAIN: gagal kirim, atau jawaban komputer. */
    static void send(Context c, JSONObject cmd, Done done) { send(c, cmd, null, done); }
    static void send(Context c, JSONObject cmd, List<Photo> photos, Done done) {
        String code = new Store(c).code(), id = UUID.randomUUID().toString().substring(0, 13);
        if (code == null) return;
        if (done != null) WAITING.put(id, done);
        OUT.execute(() -> {
            try {
                Crypt hp = new Crypt(Crypt.master(code), "hp");
                if (photos != null && !photos.isEmpty()) cmd.put("g", Photo.upload(code, photos));
                String body = hp.seal(cmd.put("id", id).toString());
                if (body.length() > MAX_BODY) throw new IOException("kepanjangan, pendekkan dulu teksnya");
                long at = Relay.post(Crypt.server(code), hp.topic, body);
                if ("sync".equals(cmd.optString("c")) && !cmd.has("q")) MAIN.post(() -> {
                    if (!silent()) askedHere = SystemClock.elapsedRealtime(); // yang udah ketahuan diam tetap diam sampai ada kabar
                    askedAt = at;
                    MAIN.postDelayed(Sync::refresh, SILENT_MS + 500);
                });
                MAIN.postDelayed(() -> { Done d = WAITING.remove(id); if (d != null) d.done(false, LATE); }, 25000);
            } catch (IOException | JSONException e) {
                MAIN.post(() -> { Done d = WAITING.remove(id); if (d != null) d.done(false, "Gagal kirim: " + e.getMessage()); });
            }
        });
    }

    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(ASK, "Staf nanya", NotificationManager.IMPORTANCE_HIGH));
        nm.createNotificationChannel(new NotificationChannel(NEWS, "Kabar task", NotificationManager.IMPORTANCE_DEFAULT));
        nm.createNotificationChannel(new NotificationChannel(FINISHED, "Agent selesai", NotificationManager.IMPORTANCE_DEFAULT));
        NotificationChannel link = new NotificationChannel(LINK, "Sambungan ke komputer", NotificationManager.IMPORTANCE_MIN);
        link.setShowBadge(false);
        nm.createNotificationChannel(link);
    }

    static PendingIntent openApp(Context c) {
        return PendingIntent.getActivity(c, 0, new Intent(c, Main.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
    /** Buka satu layar: "papan", "baru", "kartu/ID", atau "staf/ALAMAT". */
    static PendingIntent openAt(Context c, String what) {
        Intent i = new Intent(c, Main.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse("pixelhq:" + Uri.encode(what)));
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        store = new Store(this);
        channels(this);
        netWatch = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network n) { MAIN.post(() -> nudge(false)); }
        };
        getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(netWatch);
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        Notification n = new Notification.Builder(this, LINK).setSmallIcon(R.drawable.kecil).setContentTitle("Pixel HQ tersambung ke komputer")
            .setContentIntent(openApp(this)).setOngoing(true).setShowWhen(false).build();
        try { if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING); else startForeground(1, n); }
        catch (IllegalStateException e) { stopSelf(); return START_NOT_STICKY; } // dihidupkan lagi oleh sistem dari latar belakang tanpa izin
        if (store.code() == null) { stopSelf(); return START_NOT_STICKY; }
        nudge(!store.code().equals(pairedWith));
        // HP yang tidur lama bisa memutus sambungan tanpa kabar: dicek lagi tiap 15 menit
        getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + CHECK_MS,
            again());
        return START_STICKY;
    }

    private PendingIntent again() { return PendingIntent.getService(this, 1, new Intent(this, Sync.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }

    @Override public void onDestroy() {
        getSystemService(ConnectivityManager.class).unregisterNetworkCallback(netWatch);
        getSystemService(AlarmManager.class).cancel(again());
        MAIN.removeCallbacks(settle);
        stopWorker();
    }

    private void stopWorker() {
        Thread w = worker; Relay r = relay;
        worker = null;
        if (w != null) w.interrupt();
        if (r != null) new Thread(r::close).start(); // menutup soket gak boleh di utas utama
    }

    /** Pastikan sambungannya hidup. force, atau diam lebih dari 100 detik = sambung ulang. */
    private void nudge(boolean force) {
        if (store.code() == null) return;
        if (worker != null && !force && trouble.isEmpty() && SystemClock.elapsedRealtime() - heardAt < 100000) return;
        stopWorker();
        trouble = "Menyambung…";
        pairedWith = store.code();
        String code = pairedWith;
        Thread t = new Thread(() -> loop(code), "hp-sync");
        worker = t;
        t.start();
    }

    private void loop(String code) {
        Thread me = Thread.currentThread();
        Crypt pc = new Crypt(Crypt.master(code), "pc");
        String server = Crypt.server(code);
        long wait = 2000;
        while (worker == me) {
            Relay r = new Relay();
            relay = r;
            String why = "sambungan putus";
            long from = SystemClock.elapsedRealtime();
            try {
                String last = store.lastId();
                r.listen(server, pc.topic, last == null ? "all" : last, line -> {
                    if (worker != me) return;
                    heardAt = SystemClock.elapsedRealtime();
                    if (!trouble.isEmpty()) { trouble = ""; refresh(); }
                    MAIN.post(() -> { if (worker == me) take(line, pc); });
                });
            } catch (IOException e) { why = e.getMessage(); }
            if (worker != me) return;
            if (SystemClock.elapsedRealtime() - from > 60000) wait = 2000;
            trouble = "Belum tersambung: " + why;
            refresh();
            try { Thread.sleep(wait); } catch (InterruptedException e) { return; }
            wait = Math.min(wait * 2, 120000);
        }
    }

    private static void refresh() { MAIN.post(() -> { if (screen != null) screen.run(); }); }

    /** Satu baris dari ntfy (di MAIN). */
    private void take(String line, Crypt pc) {
        try {
            JSONObject m = new JSONObject(line);
            if (!"message".equals(m.optString("event"))) return;
            store.lastId(m.getString("id"));
            String text = pc.open(m.optString("message"));
            if (text == null) return;
            JSONObject b = new JSONObject(text);
            int v = b.optInt("v");
            if (m.optLong("time") >= heardPc) { heardPc = m.optLong("time"); heardPcHere = SystemClock.elapsedRealtime(); }
            if (v == 2 || v == 3) { // detail satu kartu, isi satu staf, atau template: cuma buat yang memintanya
                Done d = WAITING.remove(b.optString("id"));
                if (d != null) { if (v == 2) detail = b.optJSONObject("d"); else reply = b.optJSONObject("d"); d.done(true, ""); refresh(); }
                return;
            }
            if (v != 1 || b.optLong("at") < store.board().optLong("at")) return;
            store.board(b);
            JSONArray n = b.optJSONArray("n"), acks = b.optJSONArray("r");
            // kabar dari sebelum HP ini dihubungkan, atau yang udah basi, gak dibunyikan
            boolean fresh = m.optLong("time") > Math.max(store.pairedAt(), System.currentTimeMillis() - 6 * 3600000L) / 1000;
            for (int i = 0; fresh && n != null && i < n.length(); i++) news.add(n.getJSONObject(i));
            for (int i = 0; acks != null && i < acks.length(); i++) {
                Done d = WAITING.remove(acks.getJSONObject(i).optString("id"));
                if (d != null) d.done(acks.getJSONObject(i).optBoolean("ok"), acks.getJSONObject(i).optString("m"));
            }
            refresh();
            // waktu nyambung lagi, pesan yang ketinggalan datang beruntun: notifikasinya menunggu papan yang paling baru
            MAIN.removeCallbacks(settle);
            MAIN.postDelayed(settle, 700);
        } catch (JSONException e) { /* bukan pesan kita */ }
    }

    private void settle() {
        Widget.draw(this);
        NotificationManager nm = getSystemService(NotificationManager.class);
        for (JSONObject n : news) {
            if (!n.optString("s").isEmpty()) { staffNote(this, n, null); continue; }
            nm.notify("kabar", n.toString().hashCode(), new Notification.Builder(this, NEWS).setSmallIcon(R.drawable.kecil).setContentTitle(n.optString("t"))
                .setContentText(n.optString("b")).setStyle(new Notification.BigTextStyle().bigText(n.optString("b"))).setAutoCancel(true).setContentIntent(openApp(this)).build());
        }
        news.clear();
        JSONArray crew = store.board().optJSONArray("f");
        for (int i = 0; crew != null && i < crew.length(); i++) {
            JSONArray a = crew.optJSONArray(i);
            if (a == null || a.isNull(4)) continue;
            if (!"blocked".equals(a.optString(2))) nm.cancel("staf-nanya", a.optString(4).hashCode());
            if ("working".equals(a.optString(2))) nm.cancel("staf-selesai", a.optString(4).hashCode());
        }
        Set<String> rung = store.rung(), open = new HashSet<>();
        JSONArray cards = Store.cards(store.board());
        for (int i = 0; i < cards.length(); i++) {
            JSONObject c = cards.optJSONObject(i);
            if (c == null || !"nanya".equals(c.optString("s"))) continue;
            String key = Store.key(c);
            open.add(key);
            if (c.optInt("l") == 1 && rung.add(key) && screen == null) ask(this, c, null);
        }
        for (String key : new ArrayList<>(rung)) if (!open.contains(key)) { rung.remove(key); nm.cancel("nanya", key.hashCode()); }
        store.rung(rung);
    }

    private static String tagOf(JSONObject n) { return "warning".equals(n.optString("l")) ? "staf-nanya" : "staf-selesai"; }
    static void dropNote(Context c, JSONObject n) { c.getSystemService(NotificationManager.class).cancel(tagOf(n), n.optString("s").hashCode()); }

    /**
     * Kabar satu staf ("s"): ketuk = buka terminalnya, kabar barunya menggantikan yang lama. Kalau komputernya menyertakan "k",
     * bisa dibalas langsung di sini. Izin gak pernah: itu lewat aplikasinya, pakai sidik jari. `problem`: balasan tadi gagal.
     */
    static void staffNote(Context c, JSONObject n, String problem) {
        String who = n.optString("s"), tag = tagOf(n);
        StringBuilder body = new StringBuilder(problem == null ? "" : problem + "\n\n").append(n.optString("b"));
        JSONArray o = n.optJSONArray("o");
        List<CharSequence> picks = new ArrayList<>();
        for (int i = 0; o != null && i < o.length(); i++) {
            JSONArray one = o.optJSONArray(i);
            if (one.optInt(2) == 1) continue;
            picks.add(one.optString(1));
            body.append('\n').append(one.optInt(0)).append(". ").append(one.optString(1));
        }
        Notification.Builder b = new Notification.Builder(c, tag.equals("staf-nanya") ? ASK : FINISHED).setSmallIcon(R.drawable.kecil).setContentTitle(n.optString("t"))
            .setContentText(problem == null ? n.optString("b") : problem).setStyle(new Notification.BigTextStyle().bigText(body)).setAutoCancel(true).setContentIntent(openAt(c, "staf/" + who));
        if (!n.optString("k").isEmpty()) {
            RemoteInput.Builder in = new RemoteInput.Builder("jawaban").setLabel(o == null ? "Balas" : "Jawab");
            if (!picks.isEmpty()) in.setChoices(picks.toArray(new CharSequence[0]));
            b.addAction(typed(c, o == null ? "Balas" : "Jawab", (tag + who).hashCode(), new Intent(c, Reply.class).putExtra("staf", n.toString()), in.build()));
        }
        c.getSystemService(NotificationManager.class).notify(tag, who.hashCode(), b.build());
    }
    /** Tombol notifikasi dengan kolom isian. RemoteInput diisi sistem, jadi PendingIntent-nya harus MUTABLE. */
    private static Notification.Action typed(Context c, String label, int code, Intent to, RemoteInput in) {
        PendingIntent pi = PendingIntent.getBroadcast(c, code, to, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0));
        Notification.Action.Builder act = new Notification.Action.Builder(null, label, pi).addRemoteInput(in);
        if (Build.VERSION.SDK_INT >= 31) act.setAuthenticationRequired(true); // HP terkunci: buka kunci dulu
        return act.build();
    }

    /** Notifikasi pertanyaan staf dengan kolom jawaban. `problem`: jawaban tadi gagal, ditampilkan di atasnya. */
    static void ask(Context c, JSONObject card, String problem) {
        String key = Store.key(card), question = card.optString("q");
        Intent i = new Intent(c, Reply.class).putExtra("card", card.toString());
        RemoteInput.Builder in = new RemoteInput.Builder("jawaban").setLabel("Jawaban buat " + card.optString("a", "staf"));
        JSONArray ch = card.optJSONArray("c");
        if (ch != null) {
            CharSequence[] l = new CharSequence[ch.length()];
            for (int n = 0; n < l.length; n++) l[n] = ch.optString(n);
            in.setChoices(l);
        }
        String body = problem == null ? question : problem + "\n\n" + question;
        c.getSystemService(NotificationManager.class).notify("nanya", key.hashCode(), new Notification.Builder(c, ASK).setSmallIcon(R.drawable.kecil)
            .setSubText(card.optString("d").isEmpty() ? null : card.optString("d")).setContentTitle(card.optString("a", "Staf") + " nanya: " + card.optString("t")).setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body)).setCategory(Notification.CATEGORY_MESSAGE).setContentIntent(openApp(c)).setAutoCancel(true)
            .addAction(typed(c, "Jawab", key.hashCode(), i, in.build())).build());
    }
}
