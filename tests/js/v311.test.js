// Tes fitur 3.11: papan LED jadwal sholat, dan nama folder di pilihan STAF kanban. Jalankan: sh tests/run-js.sh
import GLib from "gi://GLib";
import { jadwal, jam, keadaan, isi, pita, lembarAngka, potong, cariKota, kotaBernama, kotaBawaan, WAJIB, HIJAU, KUNING, LATAR, LEMBAR } from "./sholat.js";
import { KOTA } from "./kota.js";
import { pola } from "./motivasi.js";

let failed = 0, passed = 0;
const ok = (v, n) => { if (v) passed++; else { failed++; print(`GAGAL: ${n}`); } };
const menit = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };

// Jadwal Kemenag (api.myquran.com, tahun 2026): imsak subuh terbit dzuhur ashar maghrib isya
const RESMI = [
  ["Kota Banda Aceh", 2026, 12, 28, "05:15", "05:25", "06:43", "12:44", "16:05", "18:38", "19:52"],
  ["Kota Medan", 2026, 10, 15, "04:45", "04:55", "06:07", "12:15", "15:30", "18:15", "19:24"],
  ["Kota Bandung", 2026, 6, 21, "04:28", "04:38", "05:52", "11:55", "15:15", "17:51", "19:01"],
  ["Kota Bandung", 2026, 12, 28, "04:02", "04:12", "05:28", "11:54", "15:21", "18:14", "19:26"],
  ["Kab. Wonosobo", 2026, 3, 20, "04:20", "04:30", "05:37", "11:51", "15:02", "17:58", "19:03"],
  ["Kota Surabaya", 2026, 3, 5, "04:09", "04:19", "05:31", "11:44", "14:47", "17:50", "18:59"],
  ["Kota Makassar", 2026, 12, 10, "04:10", "04:20", "05:39", "11:58", "15:24", "18:11", "19:26"],
  ["Kota Jayapura", 2026, 6, 5, "04:06", "04:16", "05:33", "11:39", "15:02", "17:38", "18:52"],
];
for (const [nama, y, m, d, ...w] of RESMI) {
  const r = Object.values(jadwal(kotaBernama(nama), y, m, d));
  ok(r.every((x, i) => Math.abs(x - menit(w[i])) <= 1), `${nama} ${y}-${m}-${d}: ${r.map(jam).join(" ")} (resmi ${w.join(" ")})`);
}
ok(KOTA.length === 514 && new Set(KOTA.map((k) => k.nama)).size === 514 && KOTA.every((k) => k.lat > -11.5 && k.lat < 6.5 && k.lon > 94 && k.lon < 142 && [7, 8, 9].includes(k.tz)), "514 daerah, koordinatnya di Indonesia");
ok(KOTA.every((k) => [[2026, 6, 21], [2026, 12, 21]].every(([y, m, d]) => { const r = Object.values(jadwal(k, y, m, d)); return r.every((x, i) => Number.isInteger(x) && x > 0 && x < 1440 && (!i || x > r[i - 1])); })), "jadwalnya urut di semua daerah");
ok(KOTA.every((k) => { try { [...k.nama.toUpperCase()].forEach(pola); return true; } catch { return false; } }), "nama semua daerah bisa digambar");

// keadaan papan
const J = kotaBernama("Kota Jakarta Pusat"), hari = jadwal(J, 2026, 12, 28), pada = (m) => Date.UTC(2026, 11, 28, 0, m) - 7 * 3600000;
let k = keadaan(pada(hari.ASHAR - 1) + 59000, J);
ok(!k.masuk && k.lanjut === "ASHAR" && k.sisa === 1 && k.tanggal === "SENIN 28 DES 2026", "semenit sebelum Ashar");
k = keadaan(pada(hari.ASHAR), J); ok(k.masuk === "ASHAR" && k.lanjut === "MAGHRIB" && isi(k)[0][0] === `SUDAH MASUK WAKTU ASHAR ${jam(hari.ASHAR)}`, "pas Ashar");
ok(keadaan(pada(hari.ASHAR + 9), J).masuk === "ASHAR" && !keadaan(pada(hari.ASHAR + 10), J).masuk, "mengajak sholat 10 menit");
k = keadaan(pada(hari.ISYA + 30), J); ok(k.lanjut === "SUBUH" && k.pada === jadwal(J, 2026, 12, 29).SUBUH + 1440 && k.sisa > 0 && k.sisa < 720, "habis Isya: Subuh besok");
ok(isi(k)[0][0] === `MENUJU SUBUH ${jam(k.pada)}` && isi(k).filter(([, c]) => c === KUNING).length === 1, "Subuh hari ini gak ikut kuning");
ok(keadaan(pada(1), J).kunci.includes("2026-12-28") && keadaan(pada(-1), J).kunci.includes("2026-12-27") && keadaan(pada(1), J).kunci !== keadaan(pada(hari.SUBUH), J).kunci, "kunci ganti tiap hari dan tiap sholat");
ok(keadaan(Date.UTC(2026, 11, 28, 15, 30), kotaBernama("Kota Jayapura")).tanggal === "SELASA 29 DES 2026", "tanggal ikut zona waktu kotanya");
ok(keadaan(Date.UTC(2026, 11, 31, 16, 0), J).pada > 1440, "akhir tahun");

// gambar
const p = pita([["AB", HIJAU], ["1:", KUNING]]), n = (p.svg.match(/M/g) ?? []).length;
const satu = [..."AB1:"].reduce((a, ch) => a + pola(ch).join("").split("#").length - 1, 0);
ok(n === satu * 2 && p.svg.includes(`width="${p.w * 2}"`), "tulisannya dua kali berjejer");
const semua = WAJIB.flatMap((_, i) => [keadaan(pada(hari[WAJIB[i]]), J), keadaan(pada(hari[WAJIB[i]] + 30), J)]);
ok(semua.every((x) => pita(isi(x)).w > 480), "satu putaran lebih panjang dari papannya");
ok(lembarAngka().includes(`height="${LEMBAR.h}"`) && [..."0123456789:-"].every((ch) => [HIJAU, KUNING].every((c) => { const q = potong(ch, c); return q.x >= 0 && q.y >= LATAR.h && q.y + 10 <= LEMBAR.h; })), "potongan angka ada di lembarnya");

// cari kota
const nama = (q) => cariKota(q).map((x) => x.nama);
ok(nama("bandung")[0] === "Kota Bandung" && nama("bandung").includes("Kab. Bandung Barat") && nama("kab bandung")[0] === "Kab. Bandung" && nama("Kabupaten Sleman")[0] === "Kab. Sleman", "kota duluan, kab kalau diminta");
ok(nama("baubau")[0] === "Kota Bau Bau" && nama("jakarta sel")[0] === "Kota Jakarta Selatan" && !nama("").length && !nama("zzz").length && nama("a").length === 8, "tanpa spasi, sebagian, kosong, gak ada");
ok(kotaBawaan(7).nama === "Kota Jakarta Pusat" && kotaBawaan(8).nama === "Kota Makassar" && kotaBawaan(9).nama === "Kota Jayapura" && kotaBawaan(-5).nama === "Kota Jakarta Pusat" && kotaBernama("x") === null, "tebakan dari zona waktu");

// pilihan STAF di kanban
const src = new TextDecoder().decode(GLib.file_get_contents(ARGV[0])[1]), at = src.indexOf("const folderName = "), end = src.indexOf("const MODELS", at);
const folder = (terms, ps, a) => new Function("terminals", "panes", `${src.slice(at, end)}\nreturn staffFolder;`)(() => terms, () => ps)(a);
const A = { address: "t1", pane: "p1" };
ok(folder([{ address: "t1", labels: { "agent.cwd": "/home/budi/Projects/vendor-nikah" } }], [{ pane: "p1", cwd: "C:\\lain" }], A) === "vendor-nikah", "folder dari statusline");
ok(folder([{ address: "t1" }], [{ pane: "p1", cwd: "C:\\Users\\budi\\kerja\\toko\\" }], A) === "toko" && folder([], [{ pane: "p1", cwd: "C:\\Users\\budi" }], A) === "~", "folder dari panel, dan home");
ok(!folder([{ address: "t1", foreground: { argv: ["wsl.exe"] } }], [{ pane: "p1", cwd: "C:\\Windows" }], A) && !folder([], [], A), "WSL tanpa statusline: gak ditebak");
print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
