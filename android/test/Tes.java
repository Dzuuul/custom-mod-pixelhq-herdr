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

        List<String> posts = new ArrayList<>(), lines = new ArrayList<>();
        int[] code = {200};
        HttpServer s = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        s.setExecutor(Executors.newCachedThreadPool(r -> { Thread t = new Thread(r); t.setDaemon(true); return t; }));
        s.createContext("/", x -> {
            if (x.getRequestMethod().equals("POST")) { posts.add(x.getRequestURI() + " " + new String(x.getRequestBody().readAllBytes(), "UTF-8")); x.sendResponseHeaders(code[0], -1); x.close(); return; }
            posts.add(x.getRequestURI().toString());
            x.sendResponseHeaders(200, 0);
            OutputStream o = x.getResponseBody();
            o.write("{\"event\":\"open\"}\n\n{\"event\":\"message\",\"message\":\"é\"}\n".getBytes("UTF-8")); o.flush();
            try { Thread.sleep(1500); } catch (InterruptedException e) { }
            x.close();
        });
        s.start();
        String url = "http://127.0.0.1:" + s.getAddress().getPort();
        Relay.post(url, "t1", "isi");
        ok(posts.get(0).equals("/t1 isi"), "kirim: " + posts);
        code[0] = 429;
        String why = ""; try { Relay.post(url, "t1", "isi"); } catch (IOException e) { why = e.getMessage(); }
        ok(why.contains("batas ntfy"), "429 dilaporkan");
        long t0 = System.nanoTime();
        double[] at = {0};
        new Relay().listen(url, "t2", "m7", l -> { lines.add(l); at[0] = (System.nanoTime() - t0) / 1e9; });
        ok(lines.size() == 2 && lines.get(1).contains("é") && posts.get(2).equals("/t2/json?since=m7"), "dengarkan: " + lines + posts);
        ok(at[0] < 1.2, "baris langsung sampai, gak nunggu sambungannya selesai: " + at[0]);
        System.out.println(passed + " lolos, " + failed + " gagal");
        System.exit(failed == 0 ? 0 : 1);
    }
}
