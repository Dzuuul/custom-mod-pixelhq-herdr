package id.pixelhq.hp;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** Widget layar utama: task yang lagi jalan atau nunggu kamu, staf yang kerja di luar kanban, dan sisa kuota. */
public final class Widget extends AppWidgetProvider {
    private static final int ROW_DP = 44, HEAD_DP = 58;

    /** Satu baris. id = kartu yang dibuka waktu diketuk (null = papannya aja), since = 0 kalau durasinya gak perlu. */
    static final class Row {
        final String id, label, title; final int color; final long since;
        Row(String id, String label, int color, String title, long since) { this.id = id; this.label = label; this.color = color; this.title = title; this.since = since; }
    }

    static int[] ids(Context c) { return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, Widget.class)); }

    /** Gambar ulang semua widget dari papan terakhir. */
    static void draw(Context c) {
        for (int id : ids(c)) draw(c, AppWidgetManager.getInstance(c), id);
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) draw(c, m, id); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { draw(c, m, id); }
    // komputer dikasih tahu ada widget, biar staf yang kerja di luar kanban ikut dikabari (kanban.js)
    @Override public void onEnabled(Context c) { Sync.start(c); Sync.send(c.getApplicationContext(), Sync.hello(c), null); }
    @Override public void onDisabled(Context c) { Sync.send(c.getApplicationContext(), Sync.hello(c), null); }

    /** Yang perlu dilihat dulu ada di atas; antrean cuma dihitung. */
    static List<Row> rows(JSONObject board) {
        List<Row> out = new ArrayList<>(), done = new ArrayList<>();
        Set<String> onBoard = new HashSet<>();
        JSONArray cards = Store.cards(board), crew = board.optJSONArray("f");
        for (int i = 0; i < cards.length(); i++) {
            JSONObject x = cards.optJSONObject(i);
            String s = x.optString("s"), who = x.optString("a");
            if ("antre".equals(s)) continue;
            boolean running = "jalan".equals(s) || "cek".equals(s);
            if (running || "nanya".equals(s)) onBoard.add(who);
            Ui.Look l = Ui.lookOf(s);
            ("kelar".equals(s) ? done : out).add(new Row(x.optString("i"), l.label + (who.isEmpty() ? "" : "  " + who), l.color, x.optString("t"), running ? x.optLong("k") : 0));
        }
        for (int i = 0; crew != null && i < crew.length(); i++) {
            JSONArray a = crew.optJSONArray(i);
            if (a == null || onBoard.contains(a.optString(0))) continue;
            boolean ask = "blocked".equals(a.optString(2));
            if (!ask && !"working".equals(a.optString(2))) continue;
            Row r = new Row(null, ask ? "NUNGGU KAMU" : "KERJA", ask ? Ui.PINK : Ui.AMBER, a.optString(0) + " di terminal", a.optLong(3) * 1000);
            if (ask) out.add(0, r); else out.add(r);
        }
        out.addAll(done);
        return out;
    }

    static String summary(JSONObject board) {
        int ask = 0, run = 0, wait = 0;
        JSONArray cards = Store.cards(board);
        for (Row r : rows(board)) { if (r.color == Ui.PINK) ask++; else if (r.color == Ui.AMBER || r.color == Ui.SKY) run++; }
        for (int i = 0; i < cards.length(); i++) if ("antre".equals(cards.optJSONObject(i).optString("s"))) wait++;
        return (ask > 0 ? ask + " nunggu kamu · " : "") + run + " jalan · " + wait + " antre";
    }

    private static PendingIntent open(Context c, String what) {
        Intent i = new Intent(c, Main.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse("pixelhq:" + Uri.encode(what)));
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static RemoteViews view(Context c, int heightDp) {
        Store store = new Store(c);
        JSONObject board = store.board();
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setOnClickPendingIntent(R.id.semua, open(c, "papan"));
        v.setOnClickPendingIntent(R.id.tambah, open(c, "baru"));
        v.removeAllViews(R.id.baris);
        boolean paired = store.code() != null, any = paired && store.boardAt() > 0;
        v.setViewVisibility(R.id.tambah, any ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.jumlah, any ? summary(board) : "Pixel HQ");
        StringBuilder q = new StringBuilder();
        JSONArray u = board.optJSONArray("u");
        for (int i = 0; any && u != null && i < 2; i++) {
            JSONArray w = u.optJSONArray(i);
            if (w != null && w.optLong(1) * 1000 > System.currentTimeMillis()) q.append(i == 0 ? "Sesi " : "Minggu ").append(w.optInt(0)).append("% · ");
        }
        v.setTextViewText(R.id.kuota, any ? q + "data " + Ui.when(c, store.boardAt()) : "");
        List<Row> rows = any ? rows(board) : new ArrayList<>();
        int room = Math.max(1, Math.min(10, (heightDp - HEAD_DP) / ROW_DP));
        for (Row r : rows.subList(0, Math.min(room, rows.size()))) {
            RemoteViews one = new RemoteViews(c.getPackageName(), R.layout.widget_baris);
            one.setTextViewText(R.id.keadaan, r.label);
            one.setTextColor(R.id.keadaan, r.color);
            one.setTextViewText(R.id.judul, r.title);
            if (r.since > 0) one.setChronometer(R.id.lama, SystemClock.elapsedRealtime() - Math.max(0, System.currentTimeMillis() - r.since), null, true);
            else one.setViewVisibility(R.id.lama, View.GONE);
            one.setOnClickPendingIntent(R.id.satu, open(c, r.id == null ? "papan" : "kartu/" + r.id));
            v.addView(R.id.baris, one);
        }
        v.setViewVisibility(R.id.kosong, rows.isEmpty() ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.kosong, !paired ? "Ketuk buat menghubungkan ke komputer." : !any ? "Nunggu papan dari komputer…" : "Gak ada agent yang lagi kerja.");
        return v;
    }

    private static void draw(Context c, AppWidgetManager m, int id) {
        m.updateAppWidget(id, view(c, m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 180)));
    }
}
