// Tes fitur 3.7: satu kotak task di form kanban, papan motivasi di dinding kantor. Jalankan: sh tests/run-js.sh
import GLib from "gi://GLib";
import { MOTIVASI, PETAK, urutan } from "./motivasi.js";

const read = (p) => new TextDecoder().decode(GLib.file_get_contents(p)[1]);
const src = read(ARGV[0]), at = src.indexOf("function splitTask(");
const splitTask = new Function(`${src.slice(at, src.indexOf("\n}", at) + 2)}\nreturn splitTask;`)();
let failed = 0, passed = 0;
const ok = (v, n) => { if (v) passed++; else { failed++; print(`GAGAL: ${n}`); } };
const same = (text, title, detail) => { const r = splitTask(text); ok(r.title === title && r.detail === detail, `${JSON.stringify(text)} -> ${JSON.stringify(r)}`); };

same("  Benerin tombol  ", "Benerin tombol", "");
same("Judul\r\n\nisi 1\n  isi 2\n", "Judul", "isi 1\n  isi 2");
same("", "", "");
same("Cek dulu. Lalu perbaiki.", "Cek dulu. Lalu perbaiki.", ""); // pendek: gak dipotong
const tanya = "Bagaimana cara mengatasi rasa jenuh dan overthinking soal ekonomi di masa depan?", cerita = "Saya sudah beli banyak buku, tapi baru satu yang dibaca.";
same(`${tanya} ${cerita}`, tanya, cerita);
same(`${tanya} ${cerita}\nlagi`, tanya, `${cerita}\nlagi`);
same("a".repeat(300), "a".repeat(300), ""); // gak ada akhir kalimat: utuh

const svg = read(ARGV[0].replace("company-kanban/main.js", "company-agents/motivasi.svg"));
ok(svg.includes(`width="${PETAK.w}" height="${PETAK.h * MOTIVASI.length}"`) && svg.split("<path").length > MOTIVASI.length, "motivasi.svg cocok dengan daftarnya (node tools/gambar-motivasi.mjs)");
ok(urutan(0) === 0 && urutan(599999) === 0 && urutan(600000) === 1 && urutan(0, 1) === 1 && urutan(0, MOTIVASI.length) === 0, "ganti tiap 10 menit atau diklik, lalu mengulang");
print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
