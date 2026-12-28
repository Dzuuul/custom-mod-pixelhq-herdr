// Papan LED jadwal sholat di atas dinding kantor. Waktunya dihitung sendiri dari koordinat kota (kota.js) dengan aturan Kemenag
// (Subuh 20°, Isya 18°, bayangan Ashar 1x, ihtiyat 2 menit, Dzuhur 3), jadi gak butuh internet. Tulisannya digambar jadi satu SVG per
// keadaan ("menuju Ashar", "masuk Ashar"), lalu digeser Herdr sendiri: hemat elemen dan gak perlu render tiap langkah.
import { pola, lebar } from "./motivasi.js";
import { KOTA } from "./kota.js";

const { sin, cos, tan, asin, acos, atan2, abs, floor, ceil, PI } = Math, D = PI / 180;
const mod = (a, n) => ((a % n) + n) % n;
const dua = (n) => String(n).padStart(2, "0");
export const jam = (m) => `${dua(floor(mod(m, 1440) / 60))}:${dua(mod(m, 60))}`;
const HARI = ["AHAD", "SENIN", "SELASA", "RABU", "KAMIS", "JUMAT", "SABTU"];
const BULAN = ["JAN", "FEB", "MAR", "APR", "MEI", "JUN", "JUL", "AGU", "SEP", "OKT", "NOV", "DES"];
export const WAJIB = ["SUBUH", "DZUHUR", "ASHAR", "MAGHRIB", "ISYA"];
export const MASUK_MENIT = 10; // selama ini sejak masuk waktu, papannya mengajak sholat

export const kotaBernama = (nama) => KOTA.find((k) => k.nama === nama) ?? null;
// Belum memilih: ibu kota zona waktunya (`utc` = jam komputer dari UTC).
export const kotaBawaan = (utc) => kotaBernama(utc === 8 ? "Kota Makassar" : utc === 9 ? "Kota Jayapura" : "Kota Jakarta Pusat");
export function cariKota(q, maks = 8) {
  const kata = String(q ?? "").toLowerCase().replace(/[.,]/g, " ").split(/\s+/).filter(Boolean);
  if (!kata.length) return [];
  const inti = (k) => k.nama.toLowerCase().replace(/^(kab\.|kota) /, "");
  const awal = kata.filter((w) => w !== "kab" && w !== "kota" && w !== "kabupaten").join(" ");
  const nilai = (k) => (inti(k) === awal ? 0 : inti(k).startsWith(awal) ? 1 : 2) * 2 + (k.nama.startsWith("Kota ") ? 0 : 1);
  const pas = KOTA.filter((k) => kata.every((w) => k.nama.toLowerCase().includes(w === "kabupaten" ? "kab" : w)));
  const rapat = awal.replace(/ /g, ""); // "baubau" = "Bau Bau"
  return (pas.length || !rapat ? pas : KOTA.filter((k) => k.nama.toLowerCase().replace(/ /g, "").includes(rapat)))
    .sort((a, b) => nilai(a) - nilai(b)).slice(0, maks);
}

// Deklinasi matahari (derajat) dan selisih jam matahari (jam) pada hari Julian jd.
function matahari(jd) {
  const d = jd - 2451545, g = (357.529 + 0.98560028 * d) * D, q = mod(280.459 + 0.98564736 * d, 360);
  const L = (q + 1.915 * sin(g) + 0.02 * sin(2 * g)) * D, e = (23.439 - 0.00000036 * d) * D;
  const ra = mod(atan2(cos(e) * sin(L), cos(L)) / D, 360) / 15;
  return { dek: asin(sin(e) * sin(L)) / D, eot: mod(q / 15 - ra + 12, 24) - 12 };
}

// Jadwal satu tanggal, dalam menit sejak tengah malam waktu kota itu.
export function jadwal(kota, y, m, d) {
  const { lat, lon, tz } = kota, jd0 = Date.UTC(y, m - 1, d) / 86400000 + 2440587.5 - tz / 24;
  // jam (desimal) waktu matahari setinggi `alt` derajat, sebelum (-1) atau sesudah (1) tengah hari; diulang karena matahari ikut bergerak
  const cari = (alt, arah, t = 12 + arah * 6) => {
    for (let i = 0; i < 4; i++) {
      const { dek, eot } = matahari(jd0 + t / 24), siang = 12 + tz - lon / 15 - eot;
      if (!arah) { t = siang; continue; }
      const a = typeof alt === "function" ? alt(dek) : alt;
      t = siang + arah * acos((sin(a * D) - sin(lat * D) * sin(dek * D)) / (cos(lat * D) * cos(dek * D))) / D / 15;
    }
    return t * 60;
  };
  // Di dataran tinggi ufuknya lebih rendah: matahari terbit lebih awal dan terbenam lebih lambat.
  const naik = (menit, tambah = 2) => ceil(menit + tambah - 1e-6), ufuk = kota.tinggi ? 4 : 0, fajar = kota.tinggi > 1 ? 4 : 0, subuh = naik(cari(-20, -1), 2 - fajar);
  return {
    IMSAK: subuh - 10, SUBUH: subuh, TERBIT: floor(cari(-1, -1) - 2 - ufuk), DZUHUR: naik(cari(0, 0), 3),
    ASHAR: naik(cari((dek) => atan2(1, 1 + tan(abs(lat - dek) * D)) / D, 1)), MAGHRIB: naik(cari(-1, 1), 2 + ufuk), ISYA: naik(cari(-18, 1), 2 + fajar),
  };
}

// Keadaan papan pada waktu `ms`: jam di kota itu, jadwal hari ini, sholat yang baru masuk (atau null), dan yang berikutnya.
export function keadaan(ms, kota) {
  const t = new Date(ms + kota.tz * 3600000), y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
  const kini = t.getUTCHours() * 60 + t.getUTCMinutes(), hari = jadwal(kota, y, m, d);
  const masuk = WAJIB.find((n) => kini >= hari[n] && kini < hari[n] + MASUK_MENIT) ?? null;
  let lanjut = WAJIB.find((n) => hari[n] > kini), pada;
  if (lanjut) pada = hari[lanjut];
  else { const b = new Date(Date.UTC(y, m - 1, d + 1)); lanjut = "SUBUH"; pada = jadwal(kota, b.getUTCFullYear(), b.getUTCMonth() + 1, b.getUTCDate()).SUBUH + 1440; }
  return { kota, kini, hari, masuk, lanjut, pada, sisa: pada - kini, tanggal: `${HARI[t.getUTCDay()]} ${d} ${BULAN[m - 1]} ${y}`, kunci: `${kota.nama}|${y}-${m}-${d}|${masuk ?? `>${lanjut}`}` };
}

export const HIJAU = "#3dff7c", KUNING = "#ffc53d";
// Isi teks berjalannya: [tulisan, warna].
export function isi(k) {
  const nama = k.kota.nama.toUpperCase();
  if (k.masuk) return [[`SUDAH MASUK WAKTU ${k.masuk} ${jam(k.hari[k.masuk])}`, KUNING], [`UNTUK ${nama} DAN SEKITARNYA`, HIJAU], ["YUK SHOLAT DULU, AGENT TETAP JALAN", KUNING]];
  return [[`MENUJU ${k.lanjut} ${jam(k.pada)}`, KUNING], ...Object.entries(k.hari).map(([n, m]) => [`${n} ${jam(m)}`, n === k.lanjut && k.pada < 1440 ? KUNING : HIJAU]), [`${nama}, ${k.tanggal}`, HIJAU]];
}

// Gambar titik-titik LED: satu titik = petak 2 px yang terisi 1.6 px.
const U = 2, SELA = 6;
export const TINGGI_LED = 5 * U;
const titik = (rows, x, y) => rows.map((r, b) => [...r].map((c, a) => (c === "#" ? `M${((x + a) * U + 0.2).toFixed(1)} ${(y + b) * U + 0.2}h1.6v1.6h-1.6z` : "")).join("")).join("");
const svg = (w, h, isi) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${isi}</svg>\n`;
// Tulisan dipasang dua kali berjejer: digeser sejauh `w`, lalu balik ke awal tanpa kelihatan loncat.
export function pita(bagian) {
  let x = 0; const o = [], n = bagian.reduce((a, [t]) => a + lebar(t) + SELA, 0);
  for (const [t, warna] of bagian) {
    let d = "";
    for (const ch of t) { const p = pola(ch); d += titik(p, x, 0) + titik(p, x + n, 0); x += p[0].length + 1; }
    x += SELA - 1;
    o.push(`<path d="${d}" fill="${warna}"/>`);
  }
  return { w: n * U, svg: svg(n * U * 2, TINGGI_LED, o.join("")) };
}
// Lembar tetap: baris titik yang mati (latar), lalu angka jam (hijau) dan hitung mundur (kuning).
export const LATAR = { w: 960, h: 18 };
const ANGKA = "0123456789:-", baris = (warna) => LATAR.h + 4 + (warna === KUNING ? TINGGI_LED + 4 : 0);
export const LEMBAR = { w: LATAR.w, h: baris(KUNING) + TINGGI_LED };
export const lembarAngka = () => svg(LEMBAR.w, LEMBAR.h,
  `<defs><pattern id="t" width="2" height="2" patternUnits="userSpaceOnUse"><rect x="0.2" y="0.2" width="1.6" height="1.6" fill="#12291c"/></pattern></defs><rect width="${LATAR.w}" height="${LATAR.h}" fill="url(#t)"/>`
  + [HIJAU, KUNING].map((c) => `<path d="${[...ANGKA].map((ch, i) => { const p = pola(ch); return titik(p, i * 4 + (ch === "1" ? 1 : 0), baris(c) / U); }).join("")}" fill="${c}"/>`).join(""));
// Potongan lembar buat satu huruf: letaknya, dan lebar yang dipakainya.
export const potong = (ch, warna) => ({ x: ANGKA.indexOf(ch) * 4 * U, y: baris(warna), w: (ch === ":" ? 2 : 4) * U });
