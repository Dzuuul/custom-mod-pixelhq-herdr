package id.pixelhq.hp;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;

/** Tes Crypt dan Relay di JVM. argv: baris CONTOH dari tests/js/v30.test.js (kode, topik pc, topik hp, segel). */
public final class Tes {
    static int failed, passed;
    static void ok(boolean c, String m) { if (c) passed++; else { failed++; System.out.println("GAGAL: " + m); } }

    public static void main(String[] a) throws Exception {
        byte[] m = Crypt.master(a[0]);
        ok(m != null && m[1] == 17 && m[15] == (byte) 255, "kode hubung dari JS terbaca");
        Crypt pc = new Crypt(m, "pc"), hp = new Crypt(m, "hp");
        ok(pc.topic.equals(a[1]) && hp.topic.equals(a[2]), "topik sama dengan JS");
        String tanya = "Bagaimana cara mengatasi rasa jenuh dan overthinking soal ekonomi di masa depan?", cerita = "Saya sudah beli banyak buku, tapi baru satu yang dibaca.";
        String[][] cases = {{"  Benerin tombol ", "Benerin tombol", ""}, {"Judul\n\nisi 1\n  isi 2\n", "Judul", "isi 1\n  isi 2"}, {"", "", ""}, {"Cek dulu. Lalu perbaiki.", "Cek dulu. Lalu perbaiki.", ""},
            {tanya + " " + cerita, tanya, cerita}, {tanya + " " + cerita + "\nlagi", tanya, cerita + "\nlagi"}, {"a".repeat(300), "a".repeat(99) + "…", "a".repeat(300)}};
        for (String[] c : cases) { String[] t = Split.task(c[0], false); ok(t[0].equals(c[1]) && t[1].equals(c[2]), "pecah task: " + c[0] + " -> " + t[0] + " | " + t[1]); }
        ok(Split.task(tanya + " " + cerita, true)[1].isEmpty(), "template panjang: detailnya gak keganti");
        String text = "halo é 🚀 " + "x".repeat(60);
        byte[] nonce = new byte[16];
        for (int i = 0; i < 16; i++) nonce[i] = (byte) (255 - i);
        ok(pc.seal(text, nonce).equals(a[3]), "segel Java sama persis dengan JS");
        ok(text.equals(pc.open(a[3])), "segel dari JS terbuka di Java");
        ok(hp.open(a[3]) == null && pc.open("sampah!") == null && pc.open("QUJD") == null, "pesan arah lain dan sampah ditolak");
        for (int i : new int[] {0, 30, a[3].length() - 5}) {
            String s = a[3].substring(0, i) + (a[3].charAt(i) == 'A' ? 'B' : 'A') + a[3].substring(i + 1);
            ok(pc.open(s) == null, "pesan yang diubah ditolak");
        }
        ok(Crypt.master(" " + a[0].toLowerCase().replace("-", " ").replace('0', 'o').replace('1', 'l')) != null, "huruf kecil, spasi, o/0, l/1 dimaklumi");
        int wrong = 0;
        for (int i = 0; i < a[0].length(); i++) if (a[0].charAt(i) != '-') {
            String s = a[0].substring(0, i) + (a[0].charAt(i) == '7' ? '8' : '7') + a[0].substring(i + 1);
            if (Crypt.master(s) != null) wrong++;
        }
        ok(wrong == 0, "salah ketik satu huruf ketahuan di semua posisi: " + wrong);
        ok(Crypt.server(a[0]).equals("https://ntfy.sh") && Crypt.server(a[0] + "@https://n.x:8").equals("https://n.x:8") && Crypt.server(a[0] + "@file:///x") == null, "server");

        // foto: potongannya terikat urutan, dan tiap potongan muat di pembaca hp.js (8192 huruf)
        byte[] jpg = new byte[7000];
        for (int i = 0; i < jpg.length; i++) jpg[i] = (byte) (i * 7);
        String[] f = new Crypt(m, "foto").sealFile(jpg, new byte[16]), part = f[1].split("\n");
        ok(f[0].equals("0".repeat(24)) && part.length == 3 && part[0].length() < 8192 && !part[0].equals(part[1]), "foto dipotong tiga");
        byte[] third = java.util.Base64.getDecoder().decode(part[2]);
        ok(third[15] == 2 && third.length == 1032 && new Crypt(m, "foto").sealFile(jpg)[1].length() == f[1].length(), "nomor potongan di ujung nonce");
        ok(a.length < 5 || part[2].equals(a[4]), "potongan foto sama persis dengan JS");

        List<String> posts = new ArrayList<>(), lines = new ArrayList<>();
        int[] code = {200};
        HttpServer s = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        s.setExecutor(Executors.newCachedThreadPool(r -> { Thread t = new Thread(r); t.setDaemon(true); return t; }));
        s.createContext("/", x -> {
            if (x.getRequestMethod().equals("POST")) { posts.add(x.getRequestURI() + " " + new String(x.getRequestBody().readAllBytes(), "UTF-8")); byte[] b = "{\"id\":\"a\",\"time\":1798180092,\"expires\":1798223292}".getBytes("UTF-8"); x.sendResponseHeaders(code[0], b.length); x.getResponseBody().write(b); x.close(); return; }
            if (x.getRequestMethod().equals("PUT")) {
                posts.add(x.getRequestURI() + " " + x.getRequestHeaders().getFirst("Filename") + " " + new String(x.getRequestBody().readAllBytes(), "UTF-8"));
                byte[] b = "{\"id\":\"q\",\"attachment\":{\"name\":\"f.txt\",\"url\":\"https://ntfy.sh/file/V2hiM30CmdFX.txt\"}}".getBytes("UTF-8");
                x.sendResponseHeaders(code[0], b.length); x.getResponseBody().write(b); x.close(); return;
            }
            posts.add(x.getRequestURI().toString());
            x.sendResponseHeaders(200, 0);
            OutputStream o = x.getResponseBody();
            o.write("{\"event\":\"open\"}\n\n{\"event\":\"message\",\"message\":\"é\"}\n".getBytes("UTF-8")); o.flush();
            try { Thread.sleep(1500); } catch (InterruptedException e) { }
            x.close();
        });
        s.start();
        String url = "http://127.0.0.1:" + s.getAddress().getPort();
        ok(Relay.post(url, "t1", "isi") == 1798180092L, "jam server dari jawaban kirim");
        ok(posts.get(0).equals("/t1 isi"), "kirim: " + posts);
        code[0] = 429;
        String why = ""; try { Relay.post(url, "t1", "isi"); } catch (IOException e) { why = e.getMessage(); }
        ok(why.contains("batas ntfy"), "429 dilaporkan");
        long t0 = System.nanoTime();
        double[] at = {0};
        new Relay().listen(url, "t2", "m7", l -> { lines.add(l); at[0] = (System.nanoTime() - t0) / 1e9; });
        ok(lines.size() == 2 && lines.get(1).contains("é") && posts.get(2).equals("/t2/json?since=m7"), "dengarkan: " + lines + posts);
        ok(at[0] < 1.2, "baris langsung sampai, gak nunggu sambungannya selesai: " + at[0]);
        ok(Relay.get(url + "/v.json").startsWith("{\"event\":\"open\"}"), "ambil berkas kecil");
        code[0] = 200;
        ok(Relay.file(url, "t3", "isi").equals("V2hiM30CmdFX") && posts.get(4).equals("/t3 f.txt isi"), "titip berkas: " + posts);
        code[0] = 413; why = ""; try { Relay.file(url, "t3", "isi"); } catch (IOException e) { why = e.getMessage(); }
        ok(why.contains("gak menerima foto"), "server tanpa berkas dilaporkan");
        System.out.println(passed + " lolos, " + failed + " gagal");
        System.exit(failed == 0 ? 0 : 1);
    }
}
