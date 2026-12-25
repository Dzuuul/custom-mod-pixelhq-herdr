package id.pixelhq.hp;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import org.json.JSONArray;

/** Foto lampiran task baru: dikecilkan jadi JPEG begitu dipilih, lalu dikirim tersegel lewat berkas ntfy. */
final class Photo {
    static final int MAX = 3; // sama dengan PHOTOS di hp.js
    private static final int MAX_BYTES = 300000; // komputer membukanya pelan-pelan, sekitar 3 detik buat ukuran segini

    final byte[] jpeg;
    final int width, height;
    final Bitmap thumb;

    private Photo(byte[] jpeg, Bitmap b) {
        this.jpeg = jpeg;
        width = b.getWidth();
        height = b.getHeight();
        float k = 200f / Math.max(width, height);
        thumb = k < 1 ? Bitmap.createScaledBitmap(b, Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k)), true) : b;
    }

    /** Baca gambar dari aplikasi lain. Jangan di utas utama. */
    static Photo read(Context c, Uri from) throws IOException {
        Bitmap b = decode(c, from);
        for (int side = 1600; ; side = side * 3 / 4) {
            float k = (float) side / Math.max(b.getWidth(), b.getHeight());
            Bitmap small = k < 1 ? Bitmap.createScaledBitmap(b, Math.max(1, Math.round(b.getWidth() * k)), Math.max(1, Math.round(b.getHeight() * k)), true) : b;
            for (int q = 82; q >= 58; q -= 12) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                small.compress(Bitmap.CompressFormat.JPEG, q, out);
                if (out.size() <= MAX_BYTES) return new Photo(out.toByteArray(), small);
            }
        }
    }

    private static Bitmap decode(Context c, Uri from) throws IOException {
        if (Build.VERSION.SDK_INT >= 28) { // sekalian memutar foto kamera ke arah yang benar
            return ImageDecoder.decodeBitmap(ImageDecoder.createSource(c.getContentResolver(), from), (d, info, s) -> {
                d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                d.setTargetSampleSize(sample(info.getSize().getWidth(), info.getSize().getHeight()));
            });
        }
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        try (InputStream in = c.getContentResolver().openInputStream(from)) { BitmapFactory.decodeStream(in, null, o); }
        o.inJustDecodeBounds = false;
        o.inSampleSize = sample(o.outWidth, o.outHeight);
        try (InputStream in = c.getContentResolver().openInputStream(from)) {
            Bitmap b = BitmapFactory.decodeStream(in, null, o);
            if (b == null) throw new IOException("bukan gambar");
            return b;
        }
    }
    private static int sample(int w, int h) { int n = 1; while (Math.max(w, h) / (n * 2) >= 1600) n *= 2; return n; }

    /** Kirim semuanya. Hasilnya dibaca photosOf() di hp.js: [id berkas, awal nonce, jumlah potongan, lebar, tinggi] per foto. */
    static JSONArray upload(String code, List<Photo> all) throws IOException {
        Crypt key = new Crypt(Crypt.master(code), "foto");
        JSONArray out = new JSONArray();
        for (Photo p : all) {
            String[] sealed = key.sealFile(p.jpeg);
            String id = Relay.file(Crypt.server(code), key.topic, sealed[1]);
            out.put(new JSONArray().put(id).put(sealed[0]).put(sealed[1].split("\n").length).put(p.width).put(p.height));
        }
        return out;
    }
}
