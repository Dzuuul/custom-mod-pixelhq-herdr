package id.pixelhq.hp;

import android.Manifest;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Semua layarnya: menghubungkan ke komputer, terkunci, papan kanban, detail satu kartu, dan task baru. */
public final class Main extends Ui {
    private static final int BOARD = 0, DETAIL = 1, NEW = 2;
    private static final int TODO = 0, DOING = 1, DONE = 2;
    private static final String[] MODELS = {"Bawaan", "opus", "sonnet", "haiku", "fable"};
    private static final int ASK_UNLOCK = 2;
    /** Setelah ditinggal selama ini, aplikasinya minta sidik jari atau PIN lagi. Perintah yang penting juga. */
    private static final long LOCK_MS = 5 * 60000;

    // 0 = terkunci / lagi dipakai. Bertahan selama prosesnya hidup, jadi bolak-balik aplikasi gak minta kunci terus.
    private static long unlockedAt, leftAt;

    private Store store;
    private long syncAt;
    private int page = BOARD, tab = -1;
    private boolean asking;
    private Runnable afterUnlock;

    // papan
    private View boardView, notifHint, powerHint;
    private LinearLayout list, quota, strip;
    private TextView status, stripButton, lockHint;
    private TextView[] tabs;
    private WebView web;
    private boolean webReady;
    private final Map<String, View> views = new HashMap<>(); // kartu yang udah digambar, per isinya
    // detail
    private String openId, detailShown;
    private boolean wantDetail; // diminta ke komputer begitu layarnya kebuka
    // task baru
    private String draftTitle = "", draftText = "", draftModel = "";
    private boolean draftReview, draftWorktree;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        store = new Store(this);
        Sync.channels(this);
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false); // papannya gak kebaca di daftar aplikasi terakhir
        expire();
        if (b == null) opened(getIntent());
        route();
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); opened(i); if (!asking) route(); }

    /** Ketukan di widget, atau teks yang dibagikan dari aplikasi lain (jadi isian task baru). */
    private void opened(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        String to = i.getData() == null ? "" : Uri.decode(i.getData().getSchemeSpecificPart());
        if (Intent.ACTION_VIEW.equals(i.getAction())) {
            page = to.equals("baru") ? NEW : to.startsWith("kartu/") ? DETAIL : BOARD;
            if (page == DETAIL) { openId = to.substring(6); Sync.detail = null; wantDetail = true; }
            return;
        }
        if (!Intent.ACTION_SEND.equals(i.getAction())) return;
        CharSequence body = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
        String s = body == null ? "" : body.toString().trim(), subject = i.getStringExtra(Intent.EXTRA_SUBJECT);
        if (s.isEmpty()) return;
        if (draftTitle.isEmpty()) {
            String first = subject == null || subject.trim().isEmpty() ? s.split("\n", 2)[0].trim() : subject.trim();
            draftTitle = first.length() > 100 ? first.substring(0, first.offsetByCodePoints(0, Math.min(99, first.codePointCount(0, first.length())))) + "…" : first;
            if (s.equals(draftTitle)) s = "";
        }
        draftText = draftText.isEmpty() ? s : draftText + "\n\n" + s;
        page = NEW;
    }

    @Override protected void onStart() {
        super.onStart();
        expire();
        Sync.screen = this::update;
        if (web != null) web.onResume();
        if (!asking) route();
        connect();
    }

    private void connect() {
        if (store.code() == null) return;
        Sync.start(this);
        // minta papan terbaru; dibatasi biar buka-tutup aplikasi gak menghabiskan jatah pesan ntfy
        if (System.currentTimeMillis() - syncAt > 60000) { syncAt = System.currentTimeMillis(); Sync.send(this, Sync.hello(this), null); }
        update();
    }

    @Override protected void onStop() {
        Sync.screen = null;
        if (web != null) web.onPause(); // animasinya berhenti
        leftAt = SystemClock.elapsedRealtime();
        super.onStop();
    }

    @Override protected void onDestroy() { if (web != null) web.destroy(); super.onDestroy(); }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) { update(); }

    @Override public void onBackPressed() {
        if (page != BOARD && !locked() && store.code() != null) { page = BOARD; route(); } else super.onBackPressed();
    }

    /** Tampilkan layar yang seharusnya: hubungkan dulu, lalu buka kunci, lalu halaman yang lagi dibuka. */
    private void route() {
        if (store.code() == null) { setContentView(pairing()); return; }
        if (locked()) { setContentView(lockScreen()); if (!asking) unlock(null); return; }
        if (page == NEW && store.board().has("z")) setContentView(newTask());
        else if (page == DETAIL) { detailShown = null; if (wantDetail) { wantDetail = false; askDetail(); } drawDetail(); }
        else { if (boardView == null) boardView = board(); setContentView(boardView); update(); }
    }

    // ---- kunci: sidik jari, wajah, atau PIN HP-nya, lewat layar kunci bawaan Android

    private KeyguardManager keyguard() { return getSystemService(KeyguardManager.class); }
    private boolean fresh(long at) { return at > 0 && SystemClock.elapsedRealtime() - at < LOCK_MS; }
    private boolean locked() { return unlockedAt == 0 && keyguard().isDeviceSecure(); }
    /** Dipanggil waktu layarnya mau dibuka: ditinggal kelamaan = terkunci lagi. */
    private void expire() { if (leftAt > 0 && !fresh(leftAt)) unlockedAt = 0; leftAt = 0; }

    private void unlock(Runnable then) {
        Intent i = keyguard().createConfirmDeviceCredentialIntent("Pixel HQ", then == null ? "Buka papan kanban" : "Konfirmasi perintah ke komputer");
        if (i == null) { unlockedAt = SystemClock.elapsedRealtime(); if (then != null) then.run(); else route(); return; }
        afterUnlock = then;
        asking = true;
        startActivityForResult(i, ASK_UNLOCK);
    }

    /** Perintah yang menjalankan agent atau mengubah repo: kunci HP-nya harus baru dibuka. */
    private void guard(Runnable act) { if (!keyguard().isDeviceSecure() || fresh(unlockedAt)) act.run(); else unlock(act); }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != ASK_UNLOCK) return;
        asking = false;
        Runnable then = afterUnlock;
        afterUnlock = null;
        if (result != RESULT_OK) { if (then != null) toast("Dibatalkan", false); return; }
        unlockedAt = SystemClock.elapsedRealtime();
        if (then != null) then.run(); else route();
    }

    private View lockScreen() {
        LinearLayout v = column();
        v.setGravity(Gravity.CENTER);
        v.setPadding(dp(24), dp(24), dp(24), dp(24));
        v.setBackgroundColor(BG);
        TextView t = heading("PIXEL HQ", 20, BLUE), why = text("Terkunci. Buka pakai sidik jari atau PIN HP kamu.", 15, TEXT);
        t.setGravity(Gravity.CENTER);
        why.setGravity(Gravity.CENTER);
        v.addView(t);
        v.addView(gap(why, 10));
        v.addView(gap(button("BUKA KUNCI", GREEN, x -> unlock(null)), 16));
        return v;
    }

    // ---- menghubungkan

    private View pairing() {
        LinearLayout v = column();
        v.setPadding(dp(14), dp(14), dp(14), dp(24));
        v.addView(heading("PIXEL HQ", 20, BLUE));
        v.addView(gap(text("Di komputer, buka Herdr → KANBAN → HP → HUBUNGKAN HP, lalu ketik kodenya di sini.", 15, TEXT), 10));
        EditText code = field("XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX");
        code.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
        code.setTypeface(Typeface.MONOSPACE);
        v.addView(gap(code, 14));
        TextView error = text("", 14, RED);
        Runnable go = () -> {
            String s = code.getText().toString().trim();
            if (Crypt.master(s) == null) { error.setText("Kodenya salah ketik. Cek lagi, 28 huruf dan angka."); return; }
            String server = Crypt.server(s);
            if (server == null || !server.startsWith("https://")) { error.setText("Alamat server di belakang @ harus https://"); return; }
            store.pair(s);
            unlockedAt = SystemClock.elapsedRealtime(); // yang memegang HP-nya baru saja mengetik kodenya
            boardView = null;
            views.clear();
            route();
            askNotifications();
            syncAt = 0;
            connect();
        };
        code.setImeOptions(EditorInfo.IME_ACTION_DONE);
        code.setOnEditorActionListener((x, a, e) -> { go.run(); return true; });
        v.addView(gap(button("HUBUNGKAN", GREEN, x -> go.run()), 10));
        v.addView(gap(error, 8));
        v.addView(gap(text("Papan dan perintahmu dienkripsi pakai kode itu sebelum lewat ntfy.sh. Siapa pun yang punya kodenya bisa menyuruh agent di komputermu, jadi jangan dibagikan.", 13, DIM), 16));
        return scroll(v);
    }

    private void askNotifications() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            && (shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS) || !getPreferences(MODE_PRIVATE).getBoolean("asked", false))) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("asked", true).apply();
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 1);
        } else if (!getSystemService(NotificationManager.class).areNotificationsEnabled()) {
            startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
        }
    }

    // ---- papan

    private View board() {
        LinearLayout root = column(), top = column(), body = column(), title = row();
        root.setBackgroundColor(BG);
        top.setPadding(dp(14), dp(10), dp(14), dp(10));
        LinearLayout name = column();
        name.addView(heading("PIXEL HQ", 20, BLUE));
        status = text("", 13, DIM);
        name.addView(status);
        title.addView(name, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        stripButton = button("", DIM, v -> { store.showStaff(!store.showStaff()); update(); });
        title.addView(stripButton);
        top.addView(title);
        LinearLayout bar = row();
        tabs = new TextView[3];
        for (int i = 0; i < 3; i++) { int n = i; tabs[i] = button("", TEXT, v -> { tab = n; update(); }); tabs[i].setTextSize(13); tabs[i].setPadding(dp(4), dp(8), dp(4), dp(8)); share(bar, tabs[i], 1); }
        top.addView(gap(bar, 8));
        root.addView(top);

        body.setPadding(dp(14), 0, dp(14), dp(24));
        notifHint = gap(button("Notifikasi mati. Ketuk buat menyalakan", AMBER, v -> askNotifications()), 4);
        body.addView(notifHint);
        powerHint = gap(button("Izinkan tetap tersambung waktu HP tidur", AMBER, v -> {
            try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); }
            catch (RuntimeException e) { startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); }
        }), 10);
        body.addView(powerHint);
        lockHint = gap(text("HP ini belum punya kunci layar, jadi siapa pun yang memegangnya bisa menyuruh agent kamu.", 13, AMBER), 10);
        body.addView(lockHint);
        quota = row();
        body.addView(gap(quota, 4));
        strip = column();
        body.addView(gap(strip, 8));
        list = column();
        body.addView(list);
        body.addView(gap(button("Putuskan dari komputer", DIM, v -> confirm("Putuskan HP ini? Buat menyambung lagi, ketik kodenya lagi.", "Putuskan", () -> {
            stopService(new Intent(this, Sync.class));
            getSystemService(NotificationManager.class).cancelAll();
            store.unpair();
            Widget.draw(this);
            route();
        })), 24));
        root.addView(scroll(body), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        LinearLayout foot = column();
        foot.setPadding(dp(14), dp(8), dp(14), dp(10));
        TextView add = button("+ TASK BARU", BG, v -> {
            JSONObject b = store.board();
            if (!b.has("z")) toast(store.boardAt() == 0 ? "Papannya belum datang dari komputer" : "Perbarui dulu Pixel HQ di komputer ke 3.2", true);
            else if (b.optJSONArray("z").length() == 0) toast("Belum ada space di Herdr", true);
            else { page = NEW; route(); }
        });
        add.setBackground(box(GREEN, GREEN));
        foot.addView(add, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(foot);
        return root;
    }

    private static int tabOf(JSONObject c) {
        String s = c.optString("s");
        return "antre".equals(s) ? TODO : "kelar".equals(s) ? DONE : DOING;
    }

    private void update() {
        if (store.code() == null || locked()) return;
        if (page == DETAIL) { drawDetail(); return; }
        if (page != BOARD || boardView == null) return;
        long at = store.boardAt();
        String when = at == 0 ? "Nunggu papan dari komputer…" : "Papan " + clock(at);
        status.setText(Sync.trouble.isEmpty() ? when : Sync.trouble + (at == 0 ? "" : " · " + when));
        status.setTextColor(Sync.trouble.isEmpty() ? DIM : AMBER);
        notifHint.setVisibility(getSystemService(NotificationManager.class).areNotificationsEnabled() ? View.GONE : View.VISIBLE);
        powerHint.setVisibility(getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName()) ? View.GONE : View.VISIBLE);
        lockHint.setVisibility(keyguard().isDeviceSecure() ? View.GONE : View.VISIBLE);

        JSONObject board = store.board();
        drawQuota(board.optJSONArray("u"));
        drawStaff(board.optJSONArray("f"));

        JSONArray cards = Store.cards(board);
        int[] count = new int[3];
        for (int i = 0; i < cards.length(); i++) count[tabOf(cards.optJSONObject(i))]++;
        int shown = tab >= 0 ? tab : count[DOING] > 0 || count[TODO] == 0 ? DOING : TODO;
        String[] names = {"ANTREAN", "DIKERJAKAN", "SELESAI"};
        int[] colors = {BLUE, AMBER, GREEN};
        for (int i = 0; i < 3; i++) { tabs[i].setText(names[i] + " " + count[i]); select(tabs[i], i == shown, colors[i]); }

        // kartu yang gak berubah dipakai lagi, biar jawaban yang lagi diketik dan keyboard-nya gak hilang
        Map<String, View> keep = new HashMap<>();
        for (int i = 0; i < cards.length(); i++) {
            JSONObject c = cards.optJSONObject(i);
            String tag = Store.look(c);
            View v = views.get(tag);
            if (v == null) { v = card(c); v.setTag(tag); }
            keep.put(tag, v);
        }
        views.clear();
        views.putAll(keep);
        for (int i = list.getChildCount() - 1; i >= 0; i--) {
            View v = list.getChildAt(i);
            JSONObject c = keep.get(String.valueOf(v.getTag())) == v ? find(cards, (String) v.getTag()) : null;
            if (c == null || tabOf(c) != shown) list.removeViewAt(i);
        }
        int n = 0;
        for (int i = 0; i < cards.length(); i++) {
            JSONObject c = cards.optJSONObject(i);
            if (tabOf(c) != shown) continue;
            View v = keep.get(Store.look(c));
            if (list.getChildAt(n) != v) { if (v.getParent() != null) ((ViewGroup) v.getParent()).removeView(v); list.addView(gap(v, 10), n); }
            n++;
        }
        String[] empty = {"Gak ada yang antre.", "Gak ada yang lagi dikerjakan.", "Belum ada yang selesai dalam 24 jam ini."};
        int more = board.optInt("m");
        String foot = at == 0 ? "" : (n == 0 ? empty[shown] : "") + (more > 0 ? (n == 0 ? " " : "") + "+" + more + " task lagi di komputer" : "");
        if (!foot.isEmpty()) { TextView f = text(foot, 13, DIM); f.setTag("kaki"); list.addView(gap(f, 10)); }
    }

    private static JSONObject find(JSONArray cards, String look) {
        for (int i = 0; i < cards.length(); i++) if (Store.look(cards.optJSONObject(i)).equals(look)) return cards.optJSONObject(i);
        return null;
    }

    private void drawQuota(JSONArray u) {
        quota.removeAllViews();
        String[] names = {"Sesi", "Minggu"};
        for (int i = 0; u != null && i < 2; i++) {
            JSONArray w = u.optJSONArray(i);
            if (w == null || w.optLong(1) * 1000 < System.currentTimeMillis()) continue; // udah reset, angkanya basi
            int used = Math.max(0, Math.min(100, w.optInt(0))), color = used >= 95 ? RED : used >= 80 ? AMBER : GREEN;
            LinearLayout one = column(), track = row();
            one.addView(text(names[i] + " " + used + "% · reset " + when(w.optLong(1) * 1000), 12, used >= 80 ? color : DIM));
            View fill = new View(this), rest = new View(this);
            fill.setBackgroundColor(color);
            rest.setBackgroundColor(FIELD);
            track.addView(fill, new LinearLayout.LayoutParams(0, dp(4), used));
            track.addView(rest, new LinearLayout.LayoutParams(0, dp(4), 100 - used));
            one.addView(gap(track, 3));
            share(quota, one, 1);
        }
        quota.setVisibility(quota.getChildCount() > 0 ? View.VISIBLE : View.GONE);
    }

    /** Strip staf: halaman staf.html di dalam APK, digambar pakai kode yang sama dengan di Herdr. Gak boleh ke internet. */
    private void drawStaff(JSONArray crew) {
        boolean any = crew != null && crew.length() > 0, on = any && store.showStaff();
        stripButton.setVisibility(any ? View.VISIBLE : View.GONE);
        stripButton.setText(on ? "STAF ▴" : "STAF ▾");
        stripButton.setContentDescription(on ? "Sembunyikan staf" : "Tampilkan staf");
        strip.setVisibility(on ? View.VISIBLE : View.GONE);
        if (!on) { if (web != null) { strip.removeAllViews(); web.destroy(); web = null; } return; }
        if (web == null) {
            webReady = false;
            try { web = new WebView(this); } catch (RuntimeException e) { strip.setVisibility(View.GONE); return; } // WebView-nya lagi diperbarui atau gak ada
            web.setBackgroundColor(BG);
            web.setHorizontalScrollBarEnabled(false);
            web.getSettings().setJavaScriptEnabled(true);
            web.getSettings().setBlockNetworkLoads(true);
            web.getSettings().setAllowFileAccess(false);
            web.getSettings().setAllowContentAccess(false);
            web.setWebViewClient(new WebViewClient() {
                @Override public void onPageFinished(WebView v, String url) { if (v == web) { webReady = true; update(); } }
                @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { // memorinya diambil sistem: jangan ikut mati
                    if (v == web) { strip.removeAllViews(); web = null; }
                    v.destroy();
                    return true;
                }
            });
            strip.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(94)));
            web.loadUrl("file:///android_asset/staf.html");
        }
        if (webReady) web.evaluateJavascript("show(" + crew + ")", null);
    }

    private void head(LinearLayout v, JSONObject c, int size) {
        String s = c.optString("s"), who = c.optString("a").isEmpty() ? c.optString("p") : c.optString("a") + " · " + c.optString("p");
        long k = c.optLong("k"), at = c.optLong("j");
        Look l = lookOf(s);
        String more = ("jalan".equals(s) || "cek".equals(s)) && k > 0 ? " · mulai " + when(k) : "kelar".equals(s) && k > 0 ? " · " + when(k) : at > 0 ? " · jadwal " + when(at) : "";
        TextView h = text(l.label + "  " + who + more, 12, l.color);
        h.setTypeface(Typeface.MONOSPACE);
        v.addView(h);
        TextView t = text(c.optString("t"), size, TEXT);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        v.addView(gap(t, 4));
    }

    private View card(JSONObject c) {
        String s = c.optString("s"), id = c.optString("i");
        long k = c.optLong("k");
        LinearLayout v = column();
        v.setPadding(dp(12), dp(10), dp(12), dp(12));
        v.setBackground(box(CARD, "nanya".equals(s) ? PINK : CARD));
        head(v, c, 16);
        for (String f : new String[] {"e", "r"}) if (!c.optString(f).isEmpty()) v.addView(gap(text(c.optString(f), 14, "e".equals(f) ? RED : DIM), 4));
        if ("nanya".equals(s)) {
            TextView q = text(c.optString("q"), 15, TEXT);
            q.setTextIsSelectable(true);
            v.addView(gap(q, 8));
            JSONArray ch = c.optJSONArray("c");
            for (int i = 0; ch != null && i < ch.length(); i++) {
                String pick = ch.optString(i);
                v.addView(gap(button(pick, PINK, x -> command(x, "jawab", id, k, pick, null)), 8));
            }
            EditText in = prose("Ketik jawaban", 6);
            v.addView(gap(in, 8));
            LinearLayout row = row();
            share(row, button("KIRIM", GREEN, x -> { String a = in.getText().toString().trim(); if (!a.isEmpty()) command(x, "jawab", id, k, a, () -> in.setText("")); }), 2);
            share(row, button("KELAR", DIM, x -> confirm("Tandai task ini kelar tanpa menjawab pertanyaannya?", "Kelar", () -> command(x, "kelar", id, k, null, null))), 1);
            v.addView(gap(row, 8));
        }
        if (store.board().has("z")) {
            v.setOnClickListener(x -> openDetail(id));
            v.setContentDescription(null);
        }
        actions(v, c, true);
        return v;
    }

    /** Tombol yang diizinkan komputer buat kartu ini (huruf di "o"), ditambah STOP. Di papan ada DETAIL, dan HAPUS cuma di halaman detailnya. */
    private void actions(LinearLayout v, JSONObject c, boolean onBoard) {
        String s = c.optString("s"), id = c.optString("i"), may = c.optString("o"), title = c.optString("t");
        long k = c.optLong("k");
        LinearLayout[] row = {null};
        java.util.function.Consumer<View> add = b -> {
            if (row[0] == null || row[0].getChildCount() == 3) { row[0] = row(); v.addView(gap(row[0], 8)); }
            share(row[0], b, 1);
        };
        if (c.optInt("w") == 1) v.addView(gap(text("Menghentikan…", 14, PEACH), 6));
        else if (("jalan".equals(s) || "cek".equals(s)) && k > 0) add.accept(button("STOP", PEACH, x -> confirm("Hentikan agent yang ngerjain task ini?", "Hentikan", () -> command(x, "stop", id, k, null, null))));
        if (may.contains("k")) add.accept(button("KERJAKAN ▶", AMBER, x -> guard(() -> command(x, "kerjakan", id, k, null, () -> tab = DOING))));
        if (may.contains("u")) add.accept(button("ULANGI ↻", RED, x -> guard(() -> command(x, "ulang", id, k, null, null))));
        if (may.contains("g")) add.accept(button("GABUNG", GREEN, x -> confirm("Gabungkan hasil “" + title + "” ke branch utamanya? Setelah kegabung, folder worktree dan branch-nya dihapus. Kalau bentrok, repo utama gak disentuh.",
            "Gabung", () -> guard(() -> command(x, "gabung", id, k, null, null)))));
        if (may.contains("p")) add.accept(button("BUAT PR", LILAC, x -> confirm("Push hasil “" + title + "” ke GitHub/GitLab lalu buka pull request?", "Buat PR", () -> guard(() -> command(x, "pr", id, k, null, null)))));
        if (onBoard && store.board().has("z")) add.accept(button("DETAIL", DIM, x -> openDetail(id)));
        if (!onBoard && may.contains("h")) add.accept(button("HAPUS", RED, x -> confirm("Hapus “" + title + "” dari antrean?", "Hapus", () -> guard(() -> command(x, "hapus", id, k, null, null)))));
    }

    private void command(View button, String cmd, String id, long k, String text, Runnable done) {
        send(button, Sync.command(cmd, "i", id, "k", k, "x", text), (ok, m) -> { if (ok && done != null) done.run(); });
    }

    /** Kirim, tombolnya mati selama nunggu, dan jawaban komputernya ditampilkan. */
    private void send(View button, JSONObject cmd, Sync.Done then) {
        button.setEnabled(false);
        button.setAlpha(0.4f);
        toast("Mengirim…", false);
        Sync.send(getApplicationContext(), cmd, (ok, m) -> {
            button.setEnabled(true);
            button.setAlpha(1);
            toast(m, !ok);
            then.done(ok, m);
        });
    }
    private void toast(String s, boolean slow) { Toast.makeText(getApplicationContext(), s, slow ? Toast.LENGTH_LONG : Toast.LENGTH_SHORT).show(); }

    // ---- detail satu kartu

    private void openDetail(String id) {
        openId = id;
        page = DETAIL;
        Sync.detail = null;
        wantDetail = true;
        route();
    }
    private void askDetail() {
        String id = openId;
        Sync.send(getApplicationContext(), Sync.command("lihat", "i", id), (ok, m) -> {
            if (ok || page != DETAIL || !id.equals(openId)) return;
            toast(m, true);
        });
    }

    private void drawDetail() {
        JSONArray cards = Store.cards(store.board());
        JSONObject c = null, d = Sync.detail;
        for (int i = 0; i < cards.length(); i++) if (cards.optJSONObject(i).optString("i").equals(openId)) c = cards.optJSONObject(i);
        if (c == null) { page = BOARD; route(); return; } // dihapus, atau udah gak muat di papan HP
        if (d != null && !d.optString("i").equals(openId)) d = null;
        String look = Store.look(c) + d;
        if (look.equals(detailShown)) return;
        detailShown = look;

        LinearLayout v = column();
        v.setPadding(dp(14), dp(10), dp(14), dp(24));
        TextView back = button("‹ PAPAN", DIM, x -> onBackPressed());
        v.addView(back, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        LinearLayout top = column();
        head(top, c, 18);
        v.addView(gap(top, 12));
        if (d == null) {
            v.addView(gap(text("Mengambil detail dari komputer…", 14, DIM), 12));
            actions(v, c, false);
            setContentView(scroll(v));
            return;
        }
        StringBuilder meta = new StringBuilder(d.optString("m"));
        if (d.has("s")) meta.append(meta.length() > 0 ? " · " : "").append(span(d.optLong("s")));
        if (d.has("c")) meta.append(meta.length() > 0 ? " · " : "").append(String.format(Locale.US, "$%.2f", d.optDouble("c")));
        if (d.has("l")) meta.append(meta.length() > 0 ? " · " : "").append(tokens(d.optLong("l"))).append(" token");
        if (meta.length() > 0) v.addView(gap(text(meta.toString(), 13, DIM), 6));
        JSONArray g = d.optJSONArray("g"), b = d.optJSONArray("b"), u = d.optJSONArray("u");
        if (g != null) v.addView(gap(text("± " + g.optInt(0) + " file   +" + g.optInt(1) + "   −" + g.optInt(2), 14, GREEN), 6));
        if (b != null) v.addView(gap(text(b.optString(0) + (b.optString(1).isEmpty() ? "" : (b.optInt(2) == 1 ? "  udah digabung ke  " : "  →  ") + b.optString(1)), 13, LILAC), 4));
        actions(v, c, false);
        String pr = d.optString("w");
        if (pr.startsWith("https://")) v.addView(gap(button("BUKA PR", LILAC, x -> {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(pr))); } catch (ActivityNotFoundException e) { toast("Gak ada browser di HP ini", true); }
        }), 8));
        section(v, "MASALAH", RED, d.optString("e"));
        section(v, "HASIL", GREEN, d.optString("r"));
        section(v, d.optInt("o") == 1 ? "REVIEW: LOLOS" : "TEMUAN REVIEW", d.optInt("o") == 1 ? GREEN : SKY, d.optString("v"));
        if (u != null) section(v, "DAMPAK: " + u.optInt(0) + " yang diubah dipakai di " + u.optInt(1) + " tempat lain", TEAL, d.optString("n"));
        section(v, "TASK", BLUE, d.optString("x"));
        setContentView(scroll(v));
    }

    private void section(LinearLayout v, String name, int color, String body) {
        if (body.isEmpty()) return;
        TextView h = text(name, 13, color), t = text(body, 15, TEXT);
        h.setTypeface(Typeface.DEFAULT_BOLD);
        if (Build.VERSION.SDK_INT >= 28) h.setAccessibilityHeading(true);
        t.setTextIsSelectable(true);
        v.addView(gap(h, 18));
        v.addView(gap(t, 4));
    }
    static String span(long ms) { long m = ms / 60000; return m < 1 ? ms / 1000 + " detik" : m < 60 ? m + " menit" : m / 60 + " jam " + m % 60 + " menit"; }
    static String tokens(long n) { return n < 1000 ? "" + n : n < 1000000 ? n / 1000 + " rb" : String.format(Locale.US, "%.1f jt", n / 1e6).replace('.', ','); }

    // ---- task baru

    private View newTask() {
        JSONArray z = store.board().optJSONArray("z");
        String[] spaces = new String[z.length()];
        int[] chosen = {0};
        for (int i = 0; i < spaces.length; i++) { spaces[i] = z.optString(i); if (spaces[i].equals(store.space())) chosen[0] = i; }

        LinearLayout v = column();
        v.setPadding(dp(14), dp(10), dp(14), dp(24));
        v.addView(button("‹ PAPAN", DIM, x -> onBackPressed()), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        v.addView(gap(heading("TASK BARU", 18, GREEN), 12));
        EditText title = prose("Judul, misalnya: Benerin tombol simpan", 3), detail = prose("Detail (boleh kosong)", 12);
        detail.setMinLines(4);
        detail.setGravity(Gravity.TOP);
        title.setText(draftTitle);
        detail.setText(draftText);
        title.addTextChangedListener(new Typed(s -> draftTitle = s));
        detail.addTextChangedListener(new Typed(s -> draftText = s));
        v.addView(gap(title, 10));
        v.addView(gap(detail, 8));
        v.addView(gap(text("Space", 13, DIM), 14));
        v.addView(gap(chips(spaces, chosen[0], BLUE, i -> chosen[0] = i), 6));
        v.addView(gap(text("Model", 13, DIM), 14));
        int m = 0;
        for (int i = 1; i < MODELS.length; i++) if (MODELS[i].equals(draftModel)) m = i;
        v.addView(gap(chips(MODELS, m, LILAC, i -> draftModel = i == 0 ? "" : MODELS[i]), 6));
        LinearLayout extra = row();
        TextView[] opt = new TextView[2];
        opt[0] = button("REVIEW", SKY, x -> { draftReview = !draftReview; select(opt[0], draftReview, SKY); });
        opt[1] = button("WORKTREE", TEAL, x -> { draftWorktree = !draftWorktree; select(opt[1], draftWorktree, TEAL); });
        select(opt[0], draftReview, SKY);
        select(opt[1], draftWorktree, TEAL);
        share(extra, opt[0], 1);
        share(extra, opt[1], 1);
        v.addView(gap(extra, 14));
        v.addView(gap(text("REVIEW: Claude kedua memeriksa hasilnya. WORKTREE: dikerjakan di salinan repo, lalu kamu yang GABUNG.", 13, DIM), 6));
        LinearLayout go = row();
        for (boolean run : new boolean[] {false, true}) {
            share(go, button(run ? "KERJAKAN ▶" : "MASUK ANTREAN", run ? AMBER : BLUE, x -> {
                String t = draftTitle.trim(), space = spaces[chosen[0]];
                if (t.isEmpty()) { title.setError("Judulnya belum diisi"); title.requestFocus(); return; }
                store.space(space);
                JSONObject c = Sync.command("baru", "x", t, "d", draftText.trim(), "p", space, "m", draftModel, "f", (run ? "k" : "") + (draftReview ? "r" : "") + (draftWorktree ? "w" : ""));
                guard(() -> send(x, c, (ok, msg) -> {
                    if (!ok && !Sync.LATE.equals(msg)) return; // yang belum dijawab komputer tetap masuk nanti, jadi jangan dikirim dua kali
                    draftTitle = draftText = "";
                    tab = run ? DOING : TODO;
                    if (page == NEW) { page = BOARD; route(); }
                }));
            }), 1);
        }
        v.addView(gap(go, 18));
        return scroll(v);
    }

    private static final class Typed implements android.text.TextWatcher {
        private final java.util.function.Consumer<String> to;
        Typed(java.util.function.Consumer<String> to) { this.to = to; }
        @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
        @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
        @Override public void afterTextChanged(android.text.Editable e) { to.accept(e.toString()); }
    }
}
