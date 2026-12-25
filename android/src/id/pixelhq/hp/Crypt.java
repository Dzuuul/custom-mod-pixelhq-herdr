package id.pixelhq.hp;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import java.util.Locale;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/** Kode hubung dan segel pesan. Harus sama persis dengan mods/company-status/hp.js (dibandingkan di android/tes.sh). */
final class Crypt {
    static final String SERVER = "https://ntfy.sh";
    private static final String ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

    final String topic;
    private final byte[] enc, mac;

    /** dir: "pc" (dari komputer ke HP) atau "hp" (dari HP ke komputer). */
    Crypt(byte[] master, String dir) {
        StringBuilder hex = new StringBuilder("phq");
        byte[] t = hmac(master, utf8("topik " + dir));
        for (int i = 0; i < 16; i++) hex.append(String.format(Locale.ROOT, "%02x", t[i] & 0xff));
        topic = hex.toString();
        enc = hmac(master, utf8("isi " + dir));
        mac = hmac(master, utf8("tanda " + dir));
    }

    static byte[] utf8(String s) { return s.getBytes(StandardCharsets.UTF_8); }

    static byte[] hmac(byte[] key, byte[]... parts) {
        try {
            Mac m = Mac.getInstance("HmacSHA256");
            m.init(new SecretKeySpec(key, "HmacSHA256"));
            for (byte[] p : parts) m.update(p);
            return m.doFinal();
        } catch (GeneralSecurityException e) { throw new IllegalStateException(e); }
    }

    /** 16 byte kunci dari kode hubung, atau null kalau salah ketik. */
    static byte[] master(String code) {
        String s = code.split("@", 2)[0].toUpperCase(Locale.ROOT).replace('O', '0').replaceAll("[IL]", "1").replaceAll("[^0-9A-Z]", "");
        if (s.length() != 28) return null;
        byte[] out = new byte[16];
        for (int i = 0; i < 28; i++) if (ALPHABET.indexOf(s.charAt(i)) < 0) return null;
        for (int bit = 0; bit < 128; bit++) {
            int v = ALPHABET.indexOf(s.charAt(bit / 5));
            if ((v >> (4 - bit % 5) & 1) != 0) out[bit / 8] |= (byte) (0x80 >> bit % 8);
        }
        try {
            byte[] c = MessageDigest.getInstance("SHA-256").digest(out);
            boolean same = s.charAt(26) == ALPHABET.charAt(c[0] & 31) && s.charAt(27) == ALPHABET.charAt(c[1] & 31);
            return same && (ALPHABET.indexOf(s.charAt(25)) & 3) == 0 ? out : null;
        } catch (GeneralSecurityException e) { throw new IllegalStateException(e); }
    }

    /** Server di belakang @ (ntfy punya sendiri), atau ntfy.sh. null = alamatnya aneh. */
    static String server(String code) {
        String[] p = code.trim().split("@", 2);
        if (p.length < 2) return SERVER;
        return p[1].matches("https?://[\\w.:-]+") ? p[1] : null;
    }

    private byte[] xor(byte[] nonce, byte[] data) {
        byte[] out = new byte[data.length];
        for (int at = 0, i = 0; at < data.length; at += 32, i++) {
            byte[] block = hmac(enc, nonce, new byte[] {(byte) (i >>> 24), (byte) (i >>> 16), (byte) (i >>> 8), (byte) i});
            for (int j = 0; j < 32 && at + j < data.length; j++) out[at + j] = (byte) (data[at + j] ^ block[j]);
        }
        return out;
    }

    String seal(String text) {
        byte[] nonce = new byte[16];
        new SecureRandom().nextBytes(nonce);
        return seal(text, nonce);
    }

    String seal(String text, byte[] nonce) {
        byte[] body = xor(nonce, utf8(text)), tag = hmac(mac, nonce, body), out = Arrays.copyOf(nonce, 32 + body.length);
        System.arraycopy(body, 0, out, 16, body.length);
        System.arraycopy(tag, 0, out, 16 + body.length, 16);
        return Base64.getEncoder().encodeToString(out);
    }

    /** Isi pesan, atau null kalau bukan dari komputer yang memegang kode yang sama. */
    String open(String b64) {
        byte[] all;
        try { all = Base64.getDecoder().decode(b64.trim()); } catch (IllegalArgumentException e) { return null; }
        if (all.length < 32) return null;
        byte[] nonce = Arrays.copyOf(all, 16), body = Arrays.copyOfRange(all, 16, all.length - 16), tag = Arrays.copyOfRange(all, all.length - 16, all.length);
        if (!MessageDigest.isEqual(tag, Arrays.copyOf(hmac(mac, nonce, body), 16))) return null;
        return new String(xor(nonce, body), StandardCharsets.UTF_8);
    }
}
