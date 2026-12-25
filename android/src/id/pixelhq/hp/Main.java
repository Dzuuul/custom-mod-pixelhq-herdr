package id.pixelhq.hp;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.InputType;
import android.text.format.DateFormat;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import java.util.Date;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** Satu layar: menghubungkan ke komputer, atau papan task dengan kolom jawaban. */
public final class Main extends Activity {
    private static final int BG = 0xff11111b, CARD = 0xff1e1e2e, FIELD = 0xff313244, TEXT = 0xffcdd6f4, DIM = 0xffa6adc8,
        BLUE = 0xff89b4fa, GREEN = 0xffa6e3a1, RED = 0xfff38ba8, PINK = 0xfff5c2e7, AMBER = 0xfff9b84a, TEAL = 0xff94e2d5, SKY = 0xff74c7ec, PEACH = 0xfffab387;

    private Store store;
    private LinearLayout page, list;
    private TextView status;
    private View notifHint, powerHint;
    private long syncAt;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        store = new Store(this);
        Sync.channels(this);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(BG);
        scroll.setFillViewport(true);
        page = column();
        page.setPadding(dp(14), dp(14), dp(14), dp(24));
        scroll.addView(page);
        setContentView(scroll);
        build();
    }

    @Override protected void onStart() {
        super.onStart();
        Sync.screen = this::update;
        connect();
    }

    private void connect() {
        if (store.code() == null) return;
        Sync.start(this);
        // minta papan terbaru; dibatasi biar buka-tutup aplikasi gak menghabiskan jatah pesan ntfy
        if (System.currentTimeMillis() - syncAt > 60000) { syncAt = System.currentTimeMillis(); Sync.send(this, "sync", null, 0, null, null); }
        update();
    }

    @Override protected void onStop() { Sync.screen = null; super.onStop(); }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) { update(); }

    private void build() {
        page.removeAllViews();
        list = null;
        TextView title = text("PIXEL HQ", 20, BLUE);
        title.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        page.addView(title);
        if (store.code() == null) buildPairing(); else buildBoard();
    }

    private void buildPairing() {
        page.addView(gap(text("Di komputer, buka Herdr → KANBAN → HP → HUBUNGKAN HP, lalu ketik kodenya di sini.", 15, TEXT), 10));
        EditText code = field("XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX");
        code.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
        code.setTypeface(Typeface.MONOSPACE);
        page.addView(gap(code, 14));
        TextView error = text("", 14, RED);
        Runnable go = () -> {
            String s = code.getText().toString().trim();
            if (Crypt.master(s) == null) { error.setText("Kodenya salah ketik. Cek lagi, 28 huruf dan angka."); return; }
            String server = Crypt.server(s);
            if (server == null || !server.startsWith("https://")) { error.setText("Alamat server di belakang @ harus https://"); return; }
            store.pair(s);
            build();
            askNotifications();
            syncAt = 0;
            connect();
        };
        code.setImeOptions(EditorInfo.IME_ACTION_DONE);
        code.setOnEditorActionListener((v, a, e) -> { go.run(); return true; });
        page.addView(gap(button("HUBUNGKAN", GREEN, v -> go.run()), 10));
        page.addView(gap(error, 8));
        page.addView(gap(text("Papan dan jawabanmu dienkripsi pakai kode itu sebelum lewat ntfy.sh. Siapa pun yang punya kodenya bisa menjawab agent, jadi jangan dibagikan.", 13, DIM), 16));
    }

    private void buildBoard() {
        status = text("", 13, DIM);
        page.addView(gap(status, 4));
        notifHint = gap(button("Notifikasi mati. Ketuk buat menyalakan", AMBER, v -> askNotifications()), 10);
        page.addView(notifHint);
        powerHint = gap(button("Izinkan tetap tersambung waktu HP tidur", AMBER, v -> {
            try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); }
            catch (RuntimeException e) { startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); }
        }), 10);
        page.addView(powerHint);
        list = column();
        page.addView(list);
        page.addView(gap(button("Putuskan dari komputer", DIM, v -> new AlertDialog.Builder(this).setMessage("Putuskan HP ini? Buat menyambung lagi, ketik kodenya lagi.")
            .setPositiveButton("Putuskan", (d, w) -> {
                stopService(new Intent(this, Sync.class));
                getSystemService(NotificationManager.class).cancelAll();
                store.unpair();
                build();
            }).setNegativeButton("Batal", null).show()), 24));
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

    private void update() {
        if (list == null) return;
        long at = store.boardAt();
        String when = at == 0 ? "Nunggu papan dari komputer…" : "Papan " + DateFormat.getTimeFormat(this).format(new Date(at));
        status.setText(Sync.trouble.isEmpty() ? when : Sync.trouble + (at == 0 ? "" : " · " + when));
        status.setTextColor(Sync.trouble.isEmpty() ? DIM : AMBER);
        notifHint.setVisibility(getSystemService(NotificationManager.class).areNotificationsEnabled() ? View.GONE : View.VISIBLE);
        powerHint.setVisibility(getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName()) ? View.GONE : View.VISIBLE);

        JSONObject board = store.board();
        JSONArray cards = Store.cards(board);
        // kartu yang gak berubah dipakai lagi, biar jawaban yang lagi diketik dan keyboard-nya gak hilang
        Set<String> want = new HashSet<>();
        for (int i = 0; i < cards.length(); i++) want.add(Store.look(cards.optJSONObject(i)));
        for (int i = list.getChildCount() - 1; i >= 0; i--) if (!want.contains(String.valueOf(list.getChildAt(i).getTag()))) list.removeViewAt(i);
        for (int i = 0; i < cards.length(); i++) {
            JSONObject c = cards.optJSONObject(i);
            String tag = Store.look(c);
            View at0 = list.getChildAt(i);
            if (at0 != null && tag.equals(at0.getTag())) continue;
            View v = list.findViewWithTag(tag);
            if (v != null) list.removeView(v); else { v = card(c); v.setTag(tag); }
            list.addView(gap(v, 10), i);
        }
        int more = board.optInt("m");
        String foot = cards.length() == 0 && at > 0 ? "Papannya kosong." : more > 0 ? "+" + more + " task lagi di komputer" : "";
        if (!foot.isEmpty()) { TextView f = text(foot, 13, DIM); f.setTag("kaki"); list.addView(gap(f, 10)); }
    }

    private View card(JSONObject c) {
        String s = c.optString("s"), id = c.optString("i");
        long k = c.optLong("k");
        String label; int color;
        switch (s) {
            case "nanya": label = "PERLU JAWABAN"; color = PINK; break;
            case "gagal": label = "GAGAL"; color = RED; break;
            case "stop": label = "DIHENTIKAN"; color = PEACH; break;
            case "jalan": label = "DIKERJAKAN"; color = AMBER; break;
            case "cek": label = "DICEK"; color = SKY; break;
            case "tahan": label = "DITAHAN"; color = TEAL; break;
            case "tunggu": label = "NUNGGU STAF"; color = AMBER; break;
            case "kelar": label = "SELESAI"; color = GREEN; break;
            default: label = "ANTREAN"; color = BLUE;
        }
        LinearLayout v = column();
        v.setPadding(dp(12), dp(10), dp(12), dp(12));
        v.setBackground(box(CARD, "nanya".equals(s) ? PINK : CARD));
        String who = c.optString("a").isEmpty() ? c.optString("p") : c.optString("a") + " · " + c.optString("p");
        boolean running = "jalan".equals(s) || "cek".equals(s);
        String since = running && k > 0 ? " · mulai " + DateFormat.getTimeFormat(this).format(new Date(k)) : "";
        TextView head = text(label + "  " + who + since, 12, color);
        head.setTypeface(Typeface.MONOSPACE);
        v.addView(head);
        TextView title = text(c.optString("t"), 16, TEXT);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        v.addView(gap(title, 4));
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
            EditText in = field("Ketik jawaban");
            in.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
            in.setMaxLines(6);
            v.addView(gap(in, 8));
            LinearLayout row = new LinearLayout(this);
            row.addView(button("KIRIM", GREEN, x -> { String a = in.getText().toString().trim(); if (!a.isEmpty()) command(x, "jawab", id, k, a, in); }), new LinearLayout.LayoutParams(0, -2, 2));
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, -2, 1);
            p.leftMargin = dp(8);
            row.addView(button("KELAR", DIM, x -> new AlertDialog.Builder(this).setMessage("Tandai task ini kelar tanpa menjawab pertanyaannya?")
                .setPositiveButton("Kelar", (d, w) -> command(x, "kelar", id, k, null, null)).setNegativeButton("Batal", null).show()), p);
            v.addView(gap(row, 8));
        } else if (c.optInt("w") == 1) v.addView(gap(text("Menghentikan…", 14, PEACH), 6));
        else if (running && k > 0) {
            v.addView(gap(button("STOP", PEACH, x -> new AlertDialog.Builder(this).setMessage("Hentikan agent yang ngerjain task ini?")
                .setPositiveButton("Hentikan", (d, w) -> command(x, "stop", id, k, null, null)).setNegativeButton("Batal", null).show()), 8));
        }
        return v;
    }

    private void command(View button, String cmd, String id, long k, String text, EditText from) {
        button.setEnabled(false);
        button.setAlpha(0.4f);
        Toast.makeText(this, "Mengirim…", Toast.LENGTH_SHORT).show();
        Sync.send(getApplicationContext(), cmd, id, k, text, (ok, m) -> {
            button.setEnabled(true);
            button.setAlpha(1);
            if (ok && from != null) from.setText("");
            Toast.makeText(getApplicationContext(), m, ok ? Toast.LENGTH_SHORT : Toast.LENGTH_LONG).show();
        });
    }

    // ---- bagian tampilan
    private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private LinearLayout column() { LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); return l; }
    private GradientDrawable box(int fill, int edge) { GradientDrawable g = new GradientDrawable(); g.setColor(fill); g.setCornerRadius(dp(6)); g.setStroke(dp(1), edge); return g; }
    private TextView text(String s, int sp, int color) { TextView t = new TextView(this); t.setText(s); t.setTextSize(sp); t.setTextColor(color); return t; }
    private <T extends View> T gap(T v, int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        v.setLayoutParams(p);
        return v;
    }
    private TextView button(String s, int color, View.OnClickListener act) {
        TextView b = text(s, 15, color);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(dp(48));
        b.setPadding(dp(12), dp(8), dp(12), dp(8));
        b.setBackground(box(FIELD, FIELD));
        b.setFocusable(true);
        b.setOnClickListener(act);
        b.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(View v, android.view.accessibility.AccessibilityNodeInfo i) { super.onInitializeAccessibilityNodeInfo(v, i); i.setClassName("android.widget.Button"); }
        });
        return b;
    }
    private EditText field(String hint) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setHintTextColor(0xff7f849c);
        e.setTextColor(TEXT);
        e.setTextSize(15);
        e.setPadding(dp(12), dp(10), dp(12), dp(10));
        e.setBackground(box(BG, 0xff585b70));
        return e;
    }
}
