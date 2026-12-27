package id.pixelhq.hp;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Isi kotak task jadi judul dan detail. Aturannya sama dengan splitTask() di mods/company-kanban/main.js. */
final class Split {
    private static final Pattern SENTENCE = Pattern.compile("^(.{10,160}?[.?!])\\s+(\\S.*)$");
    private static final int MAX = 200; // komputer memotong judul sepanjang ini (hp.js)

    private Split() { }

    /** `whole`: baris pertama gak dipotong per kalimat, karena detail yang terisi mengganti detail template. */
    static String[] task(String text, boolean whole) {
        String s = text.trim();
        int nl = s.indexOf('\n');
        String title = (nl < 0 ? s : s.substring(0, nl)).trim(), detail = nl < 0 ? "" : s.substring(nl + 1).trim();
        if (title.length() > 100 && !whole) {
            Matcher m = SENTENCE.matcher(title);
            if (m.matches()) { title = m.group(1); detail = (m.group(2) + "\n" + detail).trim(); }
        }
        if (title.length() > MAX) { // gak ada akhir kalimat: judulnya dipotong, isinya utuh di detail
            detail = s;
            title = title.substring(0, title.offsetByCodePoints(0, Math.min(99, title.codePointCount(0, title.length())))) + "…";
        }
        return new String[] {title, detail};
    }
}
