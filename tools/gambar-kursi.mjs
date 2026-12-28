// Menggambar tiga model kursi kantor: mods/company-agents/kursi-{jaring,gaming,direktur}.svg (77 x 82 piksel, dilihat dari depan).
//   node tools/gambar-kursi.mjs
// Yang kelihatan cuma pinggirnya: kepala dan badan staf menutup tengahnya (17 piksel di atas kepala kosong), meja menutup baris 56 sampai 77.
import { kanvas } from "./piksel.mjs";
const T = 38, GARIS = "#12141f"; // T = kolom tengah

function kursi(nama, gambar) {
  const p = kanvas(77, 82);
  const c = (s, y, h, w) => p.k(T - s, y, 2 * s + 1, h, w); // kotak di tengah, s = setengah lebarnya
  // badan simetris: setengah lebar tiap baris dari titik [baris, setengah lebar], sudutnya dibulatkan
  const bentuk = (titik, w, ciut = 0) => {
    for (let i = 1; i < titik.length; i++) { const [y0, a] = titik[i - 1], [y1, b] = titik[i]; for (let y = y0; y < y1; y++) { const s = Math.round(a + ((b - a) * (y - y0)) / (y1 - y0)) - ciut; if (s >= 0 && y >= titik[0][0] + ciut) c(s, y, 1, w); } }
  };
  const bulat = (s, y, h, w, r) => { for (let i = 0; i < h; i++) { const t = Math.min(i, h - 1 - i), d = t < r ? r - Math.round(Math.sqrt(r * r - (r - t - .5) ** 2)) : 0; c(s - d, y + i, 1, w); } };
  const sisi = (d, y, l, h, w) => p.m(T + d, y, l, h, w); // kiri dan kanan, d = jarak dari tengah
  gambar({ ...p, c, bentuk, bulat, sisi });
  p.simpan(`kursi-${nama}.svg`);
}
// kaki bintang dengan roda
const kaki = ({ c, sisi }, w, terang, roda) => { c(2, 56, 20, GARIS); c(19, 75, 4, GARIS); c(18, 76, 2, w); c(18, 76, 1, terang); for (const d of [15, 5]) { sisi(d, 78, 5, 4, GARIS); sisi(d + 1, 79, 3, 2, roda); } };

// 1. Jaring: rangka putih, sandaran jaring hijau laut, sandaran kepala terpisah, lengan tipis
kursi("jaring", (g) => {
  const { c, bulat, sisi, k } = g, R = "#e4e9f5", S = "#a3aec8", G = "#566182", J = "#2b7480", N = "#46a5aa";
  kaki(g, S, R, G);
  bulat(29, 9, 52, GARIS, 9); bulat(28, 10, 50, R, 8); bulat(26, 12, 46, S, 7); bulat(25, 13, 44, J, 6);
  for (let y = 15; y < 55; y += 3) for (let x = T - 24 + (y % 2); x <= T + 24; x += 2) if (y > 16 || Math.abs(x - T) < 21) k(x, y, 1, 1, N);
  c(28, 38, 3, R); c(28, 41, 1, S); c(24, 13, 1, "#1f5963");
  c(4, 6, 5, GARIS); c(3, 6, 6, S); c(1, 6, 6, R);
  bulat(15, 0, 9, GARIS, 4); bulat(14, 1, 7, R, 3); bulat(12, 2, 5, J, 2); for (let x = T - 10; x <= T + 10; x += 2) k(x, 4, 1, 1, N);
  sisi(31, 37, 4, 19, GARIS); sisi(32, 38, 2, 18, S); sisi(28, 33, 10, 5, GARIS); sisi(29, 34, 8, 3, G); sisi(29, 34, 8, 1, "#8491b5");
});

// 2. Gaming: jok balap hitam, sayap bahu, lubang sabuk, garis merah menyala
kursi("gaming", (g) => {
  const { c, bentuk, bulat, sisi } = g, H = "#262938", A = "#ff4d5e", M = "#c22f45", P = "#3a3e54", B = "#f2f4fb";
  kaki(g, P, "#585e7c", A);
  const b = [[0, 11], [3, 15], [9, 17], [12, 25], [16, 29], [28, 29], [35, 26], [60, 28]];
  bentuk(b, GARIS); bentuk(b, A, 1); bentuk(b, H, 2); bentuk([[2, 9], [4, 12], [10, 13], [16, 21], [28, 21], [35, 19], [60, 20]], P);
  bentuk([[2, 9], [4, 11], [10, 12], [16, 19], [28, 19], [35, 17], [60, 18]], H);
  sisi(22, 17, 3, 11, M); sisi(22, 17, 1, 11, A); sisi(21, 37, 3, 19, M); sisi(21, 37, 1, 19, A);
  sisi(5, 8, 7, 5, GARIS); sisi(5, 8, 7, 1, A); sisi(6, 10, 5, 2, "#07080d");
  sisi(9, 18, 1, 38, "#6a7090"); bentuk([[20, 7], [24, 8], [56, 8]], "#30344a"); bulat(12, 40, 9, M, 3); bulat(11, 41, 7, A, 2); c(4, 44, 1, B); // panel tengah dan bantal pinggang
  c(3, 3, 1, B); c(2, 4, 1, B); c(1, 5, 1, B); c(0, 6, 1, B);
  sisi(31, 38, 5, 18, GARIS); sisi(32, 39, 2, 17, P); sisi(28, 34, 10, 5, GARIS); sisi(29, 35, 8, 3, P); sisi(29, 35, 8, 1, A);
});

// 3. Direktur: kulit coklat berkancing, gulungan di atas, sayap di samping kepala, paku emas
kursi("direktur", (g) => {
  const { c, bentuk, bulat, sisi, k } = g, K = "#8f4f31", L = "#b4693f", X = "#d99862", D = "#5f301f", E = "#f0c453";
  kaki(g, "#7a4a2a", "#a86c3e", E);
  bentuk([[4, 26], [8, 30], [36, 30], [42, 28], [60, 28]], GARIS); bentuk([[5, 26], [8, 29], [36, 29], [42, 27], [60, 27]], K);
  for (let y = 12, i = 0; y < 54; y += 6, i++) for (let d = i % 2 ? 4 : 0; d <= 22; d += 8) for (const x of d ? [T - d, T + d] : [T]) { for (let n = 1; n <= 3; n++) { k(x - n, y + n, 1, 1, D); k(x + n, y + n, 1, 1, D); k(x - n, y - n, 1, 1, D); k(x + n, y - n, 1, 1, D); } k(x - 1, y + 1, 1, 1, L); k(x, y, 1, 1, E); }
  sisi(23, 10, 7, 26, L); sisi(23, 10, 1, 30, D); sisi(28, 11, 1, 24, X); for (let y = 13; y < 35; y += 4) sisi(26, y, 1, 1, E);
  bulat(28, 0, 11, GARIS, 5); bulat(27, 1, 9, L, 4); bulat(24, 2, 2, X, 1); c(26, 8, 1, D); for (let x = 0; x <= 24; x += 6) sisi(x, 6, 1, 1, E);
  sisi(28, 34, 10, 22, GARIS); sisi(29, 35, 8, 21, L); sisi(29, 35, 8, 2, X); sisi(31, 39, 4, 4, D); sisi(32, 40, 2, 2, E); sisi(31, 46, 4, 10, K);
});
