package id.pixelhq.hp;

import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.app.RemoteInput;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Jawaban yang diketik langsung di notifikasi: buat pertanyaan di kartu ("card"), atau buat satu staf ("staf"). */
public final class Reply extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent intent) {
        Bundle in = RemoteInput.getResultsFromIntent(intent);
        CharSequence text = in == null ? null : in.getCharSequence("jawaban");
        String said = text == null ? "" : text.toString().trim();
        boolean shut = c.getSystemService(KeyguardManager.class).isDeviceLocked(); // Android 11 ke bawah gak punya setAuthenticationRequired
        try {
            if (intent.hasExtra("staf")) { staff(c.getApplicationContext(), new JSONObject(intent.getStringExtra("staf")), said, shut); return; }
            JSONObject card = new JSONObject(intent.getStringExtra("card"));
            if (said.isEmpty() || shut) { Sync.ask(c, card, shut ? LOCKED : null); return; }
            Context app = c.getApplicationContext();
            Sync.start(app);
            Sync.send(app, Sync.command("jawab", "i", card.optString("i"), "k", card.optLong("k"), "x", said), (ok, m) -> {
                if (ok) app.getSystemService(NotificationManager.class).cancel("nanya", Store.key(card).hashCode());
                else Sync.ask(app, card, m);
            });
        } catch (JSONException e) { /* bukan notifikasi kita */ }
    }

    private static final String LOCKED = "Buka kunci HP-nya dulu, baru bisa menjawab.";

    private static void staff(Context app, JSONObject n, String said, boolean shut) {
        JSONObject cmd = shut ? null : command(n, said);
        if (cmd == null) { Sync.staffNote(app, n, shut ? LOCKED : said.isEmpty() ? null : "Pilih salah satu jawaban di bawah."); return; }
        Sync.start(app);
        Sync.send(app, cmd, (ok, m) -> { if (ok) Sync.dropNote(app, n); else Sync.staffNote(app, n, m); });
    }

    /** Teks balasan jadi perintah: pilihan yang cocok (isinya, judulnya sebelum " · ", atau nomornya), isian bebas, atau pesan biasa. null = gak ada yang cocok. */
    static JSONObject command(JSONObject n, String said) {
        if (said.isEmpty()) return null;
        String who = n.optString("s"), k = n.optString("k");
        JSONArray o = n.optJSONArray("o");
        if (o == null) return Sync.command("pesan", "i", who, "k", k, "x", said, "r", 1);
        int free = 0;
        for (int i = 0; i < o.length(); i++) {
            JSONArray one = o.optJSONArray(i);
            if (one.optInt(2) == 1) free = one.optInt(0);
            else if (said.equalsIgnoreCase(one.optString(1)) || said.equalsIgnoreCase(one.optString(1).split(" · ")[0]) || said.equals(one.optString(0))) return Sync.command("pilih", "i", who, "k", k, "n", one.optInt(0), "r", 1);
        }
        return free == 0 ? null : Sync.command("pilih", "i", who, "k", k, "n", free, "x", said, "r", 1);
    }
}
