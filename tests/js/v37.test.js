// Tes fitur 3.7 dan 3.8: satu kotak task di form kanban, papan motivasi, timer fokus, dan target kecil. Jalankan: sh tests/run-js.sh
import GLib from "gi://GLib";
import { MOTIVASI, MAKS_KALIMAT, PETAK, urutan, periksa, lembar } from "./motivasi.js";
import { FOKUS_MS, ISTIRAHAT_MS, mulai, berhenti, maju, sesi, sisa, ubahTarget, centang } from "./fokus.js";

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
ok(svg.trim() === lembar(MOTIVASI).trim(), "motivasi.svg cocok dengan daftarnya (node tools/gambar-motivasi.mjs)");
ok(urutan(0) === 0 && urutan(59999) === 0 && urutan(60000) === 1 && urutan(0, 1) === 1 && urutan(0, MOTIVASI.length) === 0, "ganti tiap menit atau diklik, lalu mengulang");
ok(urutan(60000 * 5, 1, 3) === 0, "urutan daftar buatan sendiri");

// kalimat buatan sendiri
ok(JSON.stringify(periksa("  Halo  dunia \r\n\n1 2 3: \u201coke\u201d (caf\u00e9)\n").list) === JSON.stringify(["Halo dunia", "1 2 3: \u201coke\u201d (caf\u00e9)"]), "satu kalimat per baris");
ok(periksa("").error && periksa(" \n ").error && periksa("a\n".repeat(MAKS_KALIMAT + 1)).error && !periksa("a\n".repeat(MAKS_KALIMAT)).error && !periksa(MOTIVASI.join("\n")).error, "kosong dan kebanyakan ditolak");
ok(periksa("oke\nsemangat \ud83d\ude80").error.includes("gak bisa digambar") && periksa("x".repeat(40)).error.includes("kepanjangan") && periksa("kata ".repeat(30)).error.includes("kepanjangan"), "emoji dan yang gak muat ditolak");
ok(lembar(["a", "b"]).includes(`height="${PETAK.h * 2}"`), "tinggi lembar ikut banyaknya kalimat");

// timer fokus
const T0 = 1e12, H = "2026-12-27";
let s = mulai(null, T0, H);
ok(s.phase === "fokus" && s.end === T0 + FOKUS_MS && maju(s, s.end - 1, H) === null && maju(null, T0, H) === null && maju({ day: H, n: 2 }, T0, H) === null, "belum habis: gak ada apa-apa");
let r = maju(s, s.end + 900, H);
ok(r.event === "istirahat" && r.state.phase === "istirahat" && r.state.n === 1 && r.state.end === s.end + 900 + ISTIRAHAT_MS, "habis fokus: istirahat");
r = maju(r.state, r.state.end, H); ok(r.event === "lanjut" && !r.state.phase && r.state.n === 1, "habis istirahat: berhenti");
r = maju(s, s.end + 3600000, H); ok(r.event === null && !r.state.phase && r.state.n === 1, "Herdr ditutup: dicatat tanpa bunyi");
ok(berhenti(s, H).n === 0 && sesi({ day: "2026-12-26", n: 4 }, H) === 0 && mulai({ day: "2026-12-26", n: 4 }, T0, H).n === 0, "dihentikan gak dihitung; hari baru mulai dari nol");
ok(sisa(s, T0) === "25:00" && sisa(s, s.end - 9500) === "0:10" && sisa(s, s.end + 5) === "0:00", "sisa waktu");

// target kecil
let g = ubahTarget(null, "  baca   1 halaman ");
ok(g.text === "baca 1 halaman" && !g.done && ubahTarget(g, "baca 1 halaman ") === g && ubahTarget(g, " ") === null, "target ditulis, sama, dan dikosongkan");
g = centang(g, H); ok(g.done === H && centang(g, H).done === null && centang(g, "2026-12-28").done === "2026-12-28" && ubahTarget(g, "lain").done === null, "centang cuma buat hari itu dan target itu");
print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
