// Menggambar mods/company-agents/garuda.svg: pajangan Garuda Pancasila di kiri foto Presiden (38 x 35 piksel).
//   node tools/gambar-garuda.mjs
import { kanvas } from "./piksel.mjs";
const p = kanvas(37, 34), { k, m } = p, T = 18; // T = kolom tengah
const EMAS = "#e3ae36", TERANG = "#ffe08a", REDUP = "#b9811f", GELAP = "#7a4f12", MERAH = "#d0202e", PUTIH = "#f7f4ea", HITAM = "#17151c";

// sayap: atas dan bawah tiap kolom, dari dekat badan ke ujung; bulunya bergaris, pangkalnya terang
const atas = [7, 6, 5, 4, 4, 3, 3, 2, 2, 3, 4, 5, 8], bawah = [19, 20, 21, 22, 22, 23, 22, 22, 21, 20, 18, 16, 13];
atas.forEach((a, i) => { const d = 6 + i, c = i % 2 ? REDUP : EMAS; m(T + d, a, 1, bawah[i] - a, c); m(T + d, a, 1, 1, TERANG); m(T + d, a + 1, 1, 3, EMAS); m(T + d, a + 5, 1, 1, i % 2 ? EMAS : TERANG); m(T + d, bawah[i] - 1, 1, 1, i % 2 ? GELAP : REDUP); });
// ekor delapan helai
for (let i = 0; i < 8; i++) { const x = T - 6 + Math.floor(i * 1.65), r = Math.abs(i - 3.5); k(x, 22, 1, 12 - Math.floor(r / 1.3), EMAS); k(x + 1, 22, 1, 11 - Math.floor(r / 1.3), REDUP); }
// badan, leher, kepala menengok ke kanannya sendiri (kiri kita), jambul, paruh
k(T - 6, 7, 13, 15, EMAS); k(T - 3, 4, 7, 4, EMAS); k(T - 2, 5, 1, 2, REDUP); k(T, 5, 1, 2, REDUP); k(T + 2, 5, 1, 2, REDUP);
k(T - 3, 1, 6, 4, EMAS); k(T - 1, 0, 5, 1, TERANG); k(T + 3, 1, 2, 2, REDUP); k(T + 3, 3, 1, 2, REDUP); k(T - 3, 1, 4, 1, TERANG);
k(T - 5, 2, 2, 2, TERANG); k(T - 5, 4, 1, 1, REDUP); k(T - 2, 2, 1, 1, HITAM);
// perisai: merah putih, garis khatulistiwa, dan lima lambang
k(T - 5, 7, 11, 11, HITAM); k(T - 4, 18, 9, 1, HITAM); k(T - 3, 19, 7, 1, HITAM); k(T - 1, 20, 3, 1, HITAM);
k(T - 4, 8, 4, 5, MERAH); k(T, 8, 5, 5, PUTIH); k(T - 4, 14, 4, 4, PUTIH); k(T - 3, 18, 3, 1, PUTIH); k(T, 14, 5, 4, MERAH); k(T, 18, 4, 1, MERAH); k(T - 1, 19, 1, 1, PUTIH); k(T, 19, 2, 1, MERAH);
k(T - 4, 8, 1, 1, HITAM); k(T - 2, 8, 1, 1, HITAM); k(T - 4, 9, 3, 1, HITAM); k(T - 3, 10, 1, 1, HITAM); // kepala banteng
k(T + 2, 8, 3, 2, "#2f8f46"); k(T + 3, 10, 1, 2, "#6b4a1e"); // pohon beringin
k(T - 4, 15, 1, 2, "#e0a91f"); k(T - 3, 16, 1, 2, "#2f8f46"); // padi dan kapas
k(T + 2, 15, 1, 1, TERANG); k(T + 3, 16, 1, 1, TERANG); k(T + 2, 17, 1, 1, TERANG); // rantai
k(T - 1, 10, 3, 6, HITAM); k(T, 11, 1, 3, "#ffd23a"); k(T - 1, 12, 3, 1, "#ffd23a"); // bintang di perisai hitam
// kaki, pita Bhinneka Tunggal Ika, cakar
m(T + 6, 20, 2, 5, REDUP);
k(T - 8, 25, 17, 4, PUTIH); m(T + 8, 24, 4, 4, PUTIH); m(T + 12, 23, 3, 4, PUTIH); m(T + 14, 25, 3, 4, "#cfc9b8"); m(T + 14, 25, 1, 2, "#8d8778");
for (let x = 1; x <= 7; x += 2) m(T + x, 26, 1, 2, "#4a4550"); m(T + 9, 25, 1, 2, "#4a4550"); m(T + 11, 25, 1, 2, "#4a4550"); m(T + 13, 24, 1, 2, "#4a4550");
m(T + 5, 24, 1, 2, TERANG); m(T + 7, 24, 1, 2, TERANG);

// bayangan di tembok
const q = kanvas(38, 35);
for (const [d, c] of [[1, "#191c2e"], [0, null]]) p.px.forEach((b, y) => b.forEach((v, x) => { if (v) q.k(x + d, y + d, 1, 1, c ?? v); }));
q.simpan("garuda.svg");
