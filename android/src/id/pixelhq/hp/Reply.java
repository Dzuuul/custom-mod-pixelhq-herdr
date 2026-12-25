package id.pixelhq.hp;

import android.app.NotificationManager;
import android.app.RemoteInput;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import org.json.JSONException;
import org.json.JSONObject;

/** Jawaban yang diketik langsung di notifikasi. */
public final class Reply extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent intent) {
        Bundle in = RemoteInput.getResultsFromIntent(intent);
        CharSequence text = in == null ? null : in.getCharSequence("jawaban");
        try {
            JSONObject card = new JSONObject(intent.getStringExtra("card"));
            if (text == null || text.toString().trim().isEmpty()) { Sync.ask(c, card, null); return; }
            Context app = c.getApplicationContext();
            Sync.start(app);
            Sync.send(app, Sync.command("jawab", "i", card.optString("i"), "k", card.optLong("k"), "x", text.toString().trim()), (ok, m) -> {
                if (ok) app.getSystemService(NotificationManager.class).cancel("nanya", Store.key(card).hashCode());
                else Sync.ask(app, card, m);
            });
        } catch (JSONException e) { /* bukan notifikasi kita */ }
    }
}
