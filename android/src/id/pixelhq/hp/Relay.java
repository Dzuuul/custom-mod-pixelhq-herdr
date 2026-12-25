package id.pixelhq.hp;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Sambungan ke server ntfy: kirim satu pesan, atau dengarkan satu topik (satu baris JSON per pesan). */
final class Relay {
    interface Lines { void line(String json); }

    private volatile HttpURLConnection live;

    static void post(String server, String topic, String body) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(server + "/" + topic).openConnection();
        try {
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            byte[] b = body.getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(b.length);
            try (OutputStream o = c.getOutputStream()) { o.write(b); }
            check(c);
        } finally { c.disconnect(); }
    }

    /** Titip satu berkas teks di server ntfy (disimpan beberapa jam). Hasilnya id berkasnya. */
    static String file(String server, String topic, String body) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(server + "/" + topic).openConnection();
        try {
            c.setConnectTimeout(15000);
            c.setReadTimeout(60000);
            c.setRequestMethod("PUT");
            c.setRequestProperty("Filename", "f.txt");
            c.setDoOutput(true);
            byte[] b = body.getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(b.length);
            try (OutputStream o = c.getOutputStream()) { o.write(b); }
            int code = c.getResponseCode();
            if (code == 400 || code == 413) throw new IOException("server ntfy-nya gak menerima foto");
            check(c);
            StringBuilder s = new StringBuilder();
            try (BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) { for (String l; (l = in.readLine()) != null; ) s.append(l); }
            Matcher m = Pattern.compile("/file/(\\w{6,40})\\.txt\"").matcher(s);
            if (!m.find()) throw new IOException("jawaban server ntfy gak dikenal");
            return m.group(1);
        } finally { c.disconnect(); }
    }

    private static void check(HttpURLConnection c) throws IOException {
        int code = c.getResponseCode();
        if (code == 429) throw new IOException("kena batas ntfy, coba lagi nanti");
        if (code != 200) throw new IOException("server ntfy membalas " + code);
    }

    /** Selesai atau melempar IOException kalau sambungannya putus. ntfy mengirim tanda hidup tiap 45 detik. */
    void listen(String server, String topic, String since, Lines sink) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(server + "/" + topic + "/json?since=" + since).openConnection();
        live = c;
        try {
            c.setConnectTimeout(15000);
            c.setReadTimeout(100000);
            c.setRequestProperty("Accept-Encoding", "identity"); // aliran yang dikompres bisa tertahan di penyangga
            check(c);
            try (BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
                for (String l; (l = in.readLine()) != null; ) if (!l.isEmpty()) sink.line(l);
            }
        } finally { live = null; c.disconnect(); }
    }

    void close() { HttpURLConnection c = live; if (c != null) c.disconnect(); }
}
