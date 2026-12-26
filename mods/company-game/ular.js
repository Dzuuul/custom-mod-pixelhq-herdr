// Aturan Ular Tangga: papan 10x10, kamu lawan satu staf. Angka 6 = jalan lagi, kelebihan dari 100 = mundur.
// Tanpa "herdr", jadi bisa dites. LOMPAT juga dipakai tools/papan.mjs buat menggambar papan.svg: ubah di sini, lalu
// jalankan `node tools/papan.mjs`.

// Dipilih supaya gak ada ular dan tangga yang bersilangan di papan.
export const LOMPAT = {
  2: 21, 14: 50, 46: 96, 52: 70, 58: 62, 74: 95, 78: 97, // tangga
  30: 8, 35: 5, 37: 24, 60: 18, 64: 45, 90: 54, 99: 80, // ular
};
export const TANDA = Object.entries(LOMPAT).map(([a, b]) => `${a}>${b}`).join(","); // ditulis di papan.svg

// Kolom dan baris (dari atas) petak n, jalannya zigzag dari kiri bawah.
export function posisi(n) {
  const i = Math.max(1, n) - 1, baris = Math.floor(i / 10), k = i % 10;
  return { kolom: baris % 2 ? 9 - k : k, baris: 9 - baris };
}

export const mulai = () => ({ posisi: [0, 0], giliran: 0, menang: null, dadu: null });
export const sah = (g) => Array.isArray(g?.posisi) && g.posisi.length === 2 && g.posisi.every((n) => Number.isInteger(n) && n >= 0 && n <= 100)
  && (g.giliran === 0 || g.giliran === 1) && [null, 0, 1].includes(g.menang);

// Jalankan dadu buat yang lagi giliran. Hasilnya petak yang dilewati satu-satu (buat animasi) dan lompatannya.
export function jalan(g, dadu) {
  const siapa = g.giliran, langkah = [];
  let p = g.posisi[siapa], arah = 1;
  for (let i = 0; i < dadu; i++) { if (p === 100) arah = -1; p += arah; langkah.push(p); }
  const ke = LOMPAT[p] ?? null;
  if (ke) langkah.push(ke);
  g.posisi[siapa] = ke ?? p;
  g.dadu = dadu;
  if (g.posisi[siapa] === 100) g.menang = siapa;
  else if (dadu !== 6) g.giliran = 1 - siapa;
  return { siapa, langkah, lompat: ke ? (ke > p ? "tangga" : "ular") : null, mundur: arah < 0, lagi: g.menang === null && dadu === 6 };
}
export const lempar = (acak = Math.random) => 1 + Math.floor(acak() * 6);
