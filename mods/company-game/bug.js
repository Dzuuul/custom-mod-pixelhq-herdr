// Aturan Tangkap Bug: bug muncul di petak 4x4, klik sebelum kabur. Tanpa "herdr" dan tanpa jam sendiri (waktu dikirim
// dari main.js), jadi bisa dites di tests/js/game.test.js.

export const PETAK = 16;
export const RONDE = 30000; // ms
export const JENIS = {
  bug: { nilai: 1, umur: 1 },
  emas: { nilai: 3, umur: 0.7 },
  fitur: { nilai: -2, umur: 1.2 }, // "itu bukan bug, itu fitur": jangan diklik
};
const DERET = 5; // tiap kelipatan segini tangkapan berturut-turut, nilai per bug naik 1 (paling banyak +3)

export const mulai = () => ({ lewat: 0, skor: 0, deret: 0, kena: 0, lolos: 0, berikut: 300, isi: Array(PETAK).fill(null), kabar: null });
export const selesai = (g) => g.lewat >= RONDE;
export const bonus = (deret) => Math.min(3, Math.floor(deret / DERET));

// Makin lama makin cepat: jeda muncul 850 -> 380 ms, umur bug 1600 -> 800 ms.
const laju = (g) => Math.min(1, g.lewat / RONDE);
export const jeda = (g) => 850 - 470 * laju(g);
export const umur = (g, jenis) => (1600 - 800 * laju(g)) * JENIS[jenis].umur;

// Majukan waktu `ms`. true = ada yang berubah di papan (perlu digambar ulang).
export function maju(g, ms, acak = Math.random) {
  if (selesai(g)) return false;
  let berubah = Math.floor((g.lewat + ms) / 1000) !== Math.floor(g.lewat / 1000);
  g.lewat = Math.min(RONDE, g.lewat + ms);
  g.isi.forEach((b, i) => {
    if (!b || g.lewat < b.sampai) return;
    g.isi[i] = null; berubah = true;
    if (b.jenis !== "fitur" && !b.kena) { g.lolos++; g.deret = 0; }
  });
  if (selesai(g)) { g.isi.fill(null); return true; }
  if (g.lewat >= g.berikut) {
    const kosong = g.isi.flatMap((b, i) => (b ? [] : [i]));
    if (kosong.length) {
      const r = acak(), jenis = r < 0.1 ? "emas" : r < 0.27 ? "fitur" : "bug";
      g.isi[kosong[Math.floor(acak() * kosong.length)]] = { jenis, sampai: g.lewat + umur(g, jenis) };
      berubah = true;
    }
    g.berikut = g.lewat + jeda(g);
  }
  return berubah;
}

// Klik petak ke-i. Hasilnya nilai yang didapat (0 = meleset, deretnya putus).
export function klik(g, i) {
  const b = g.isi[i];
  if (selesai(g) || b?.kena) return 0;
  if (!b) { g.deret = 0; return 0; }
  let n = JENIS[b.jenis].nilai;
  if (b.jenis === "fitur") g.deret = 0;
  else { g.deret++; g.kena++; n += bonus(g.deret); }
  g.skor = Math.max(0, g.skor + n);
  g.isi[i] = { jenis: b.jenis, kena: n, sampai: g.lewat + 350 }; // nilainya tampil sebentar di petak itu
  return n;
}
