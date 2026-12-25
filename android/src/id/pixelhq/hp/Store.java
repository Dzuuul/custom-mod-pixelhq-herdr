package id.pixelhq.hp;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Yang diingat di HP: kode hubung, papan terakhir, dan pertanyaan yang udah dibunyikan. */
final class Store {
    private final SharedPreferences p;

    Store(Context c) { p = c.getSharedPreferences("hp", Context.MODE_PRIVATE); }

    String code() { return p.getString("code", null); }
    void pair(String code) { p.edit().clear().putString("code", code).putLong("pairedAt", System.currentTimeMillis()).commit(); }
    long pairedAt() { return p.getLong("pairedAt", 0); }
    void unpair() { p.edit().clear().commit(); }

    String lastId() { return p.getString("last", null); }
    void lastId(String id) { p.edit().putString("last", id).apply(); }

    JSONObject board() {
        try { return new JSONObject(p.getString("board", "{}")); } catch (JSONException e) { return new JSONObject(); }
    }
    long boardAt() { return p.getLong("boardAt", 0); }
    void board(JSONObject b) { p.edit().putString("board", b.toString()).putLong("boardAt", System.currentTimeMillis()).apply(); }

    boolean showStaff() { return p.getBoolean("staff", true); }
    void showStaff(boolean on) { p.edit().putBoolean("staff", on).apply(); }
    /** Space yang terakhir dipakai buat task baru. */
    String space() { return p.getString("space", ""); }
    void space(String name) { p.edit().putString("space", name).apply(); }

    Set<String> rung() { return new HashSet<>(p.getStringSet("rung", new HashSet<>())); }
    void rung(Set<String> s) { p.edit().putStringSet("rung", s).apply(); }

    /** Versi terbaru di GitHub dan kapan terakhir ditanyakan (lihat Main.checkVersion). */
    String newest() { return p.getString("newest", ""); }
    long newestAt() { return p.getLong("newestAt", 0); }
    void newest(String v) { p.edit().putString("newest", v).putLong("newestAt", System.currentTimeMillis()).apply(); }
    /** Versi a lebih baru dari b? Yang bukan versi (kosong, rusak) = tidak. */
    static boolean newer(String a, String b) {
        if (!a.matches("\\d{1,4}(\\.\\d{1,4}){2}") || !b.matches("\\d{1,4}(\\.\\d{1,4}){2}")) return false;
        String[] x = a.split("\\."), y = b.split("\\.");
        for (int i = 0; i < 3; i++) if (!x[i].equals(y[i])) return Integer.parseInt(x[i]) > Integer.parseInt(y[i]);
        return false;
    }

    static JSONArray cards(JSONObject board) { JSONArray a = board.optJSONArray("b"); return a == null ? new JSONArray() : a; }
    /** Isi kartu yang terlihat. "l" (boleh bunyi) berubah sendiri, jadi gak ikut dibandingkan. */
    static String look(JSONObject card) { return card.toString().replace(",\"l\":1", ""); }
    /** " · nama-folder" tempat agent-nya kerja, atau "" kalau komputernya gak tahu (atau masih versi lama). */
    static String folder(String name) { return name.isEmpty() ? "" : " · " + name; }
    /** Satu pertanyaan: id task + waktu balasannya. */
    static String key(JSONObject card) { return card.optString("i") + ":" + card.optLong("k"); }
}
