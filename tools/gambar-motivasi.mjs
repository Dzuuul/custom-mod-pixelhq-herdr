// Menggambar mods/company-agents/motivasi.svg dari daftar di motivasi.js: catatan tempel dengan huruf piksel.
// Satu gambar, bukan ratusan kotak, karena Herdr memutus render yang lewat dari sekitar 50 ms.
//   node tools/gambar-motivasi.mjs
import { writeFileSync, readFileSync } from "node:fs";
const DIR = new URL("../mods/company-agents/", import.meta.url);
const { MOTIVASI, PETAK } = await import("data:text/javascript," + encodeURIComponent(readFileSync(new URL("motivasi.js", DIR), "utf8")));

const U = 2, TINGGI = 5, JARAK = 7; // satu piksel huruf = 2 px, huruf setinggi 5 piksel, baris tiap 7 piksel
const HURUF = {
  A: ".#. #.# ### #.# #.#", B: "##. #.# ##. #.# ##.", C: ".## #.. #.. #.. .##", D: "##. #.# #.# #.# ##.", E: "### #.. ##. #.. ###",
  F: "### #.. ##. #.. #..", G: ".### #... #.## #..# .###", H: "#.# #.# ### #.# #.#", I: "# # # # #", J: "..# ..# ..# #.# .#.",
  K: "#..# #.#. ##.. #.#. #..#", L: "#.. #.. #.. #.. ###", M: "#...# ##.## #.#.# #...# #...#", N: "#..# ##.# #.## #..# #..#",
  O: ".##. #..# #..# #..# .##.", P: "##. #.# ##. #.. #..", Q: ".##. #..# #..# #.#. .#.#", R: "##. #.# ##. #.# #.#", S: ".## #.. .#. ..# ##.",
  T: "### .#. .#. .#. .#.", U: "#.# #.# #.# #.# ###", V: "#.# #.# #.# #.# .#.", W: "#...# #...# #.#.# ##.## #...#", X: "#.# #.# .#. #.# #.#",
  Y: "#.# #.# .#. .#. .#.", Z: "### ..# .#. #.. ###", 1: ".# ## .# .# .#", "%": "#..# ...# .##. #... #..#",
  ".": ". . . . #", ",": ".. .. .. .# #.", "!": "# # # . #", "?": "##. ..# .#. ... .#.", " ": ".. .. .. .. ..",
};
const pola = (ch) => { const p = HURUF[ch]; if (!p) throw new Error(`Huruf "${ch}" belum digambar`); return p.split(" "); };
const lebar = (s) => [...s].reduce((n, ch) => n + pola(ch)[0].length + 1, -1);

// Dibungkus per kata, lalu dipersempit selama jumlah barisnya tetap, biar baris-barisnya seimbang.
function bungkus(teks, maks) {
  const isi = (m) => teks.split(" ").reduce((l, k) => { const a = l.at(-1); if (a != null && lebar(`${a} ${k}`) <= m) l[l.length - 1] = `${a} ${k}`; else l.push(k); return l; }, []);
  const n = isi(maks).length;
  while (isi(maks - 1).length === n && isi(maks - 1).every((b) => lebar(b) < maks)) maks--;
  return isi(maks);
}
const kotak = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
const KERTAS = [["#f6e3a1", "#d9bf6e"], ["#f5c2d6", "#d393ad"], ["#bfe8c4", "#8fc097"], ["#bcdcf5", "#8bb0cf"]]; // kertas, lipatannya
const HIASAN = [[".#.#.", "#####", "#####", ".###.", "..#.."], ["..#..", "..#..", "#####", ".###.", ".#.#."]]; // hati, bintang

const { w: W, h: H } = PETAK, o = [];
MOTIVASI.forEach((teks, i) => {
  const y0 = i * H, [kertas, lipat] = KERTAS[i % KERTAS.length];
  o.push(kotak(8, y0 + 10, W - 12, H - 14, "#5e4128"), kotak(6, y0 + 6, W - 12, H - 14, kertas), kotak(6, y0 + H - 12, W - 12, 4, lipat),
    kotak(W / 2 - 4, y0 + 2, 8, 8, "#c0424e"), kotak(W / 2 - 4, y0 + 2, 4, 4, "#f38ba8")); // paku
  const baris = bungkus(teks.toUpperCase(), (W - 24) / U), tinggi = baris.length * JARAK - (JARAK - TINGGI);
  if (baris.length > 5 || baris.some((b) => lebar(b) > (W - 24) / U)) throw new Error(`Kepanjangan: ${teks}`);
  const hias = baris.length <= 4, total = tinggi + (hias ? 9 : 0);
  let y = y0 + 12 + Math.floor((H - 26 - total * U) / 2 / U) * U, d = "";
  const cap = (rows, x, y) => rows.map((r, a) => [...r.matchAll(/#+/g)].map((m) => `M${x + m.index * U} ${y + a * U}h${m[0].length * U}v${U}h-${m[0].length * U}z`).join("")).join("");
  for (const b of baris) {
    let x = W / 2 - Math.floor(lebar(b) / 2) * U;
    for (const ch of b) { d += cap(pola(ch), x, y); x += (pola(ch)[0].length + 1) * U; }
    y += JARAK * U;
  }
  o.push(`<path d="${d}" fill="#2a2238"/>`);
  if (hias) o.push(`<path d="${cap(HIASAN[i % 2], W / 2 - 5, y + 2 * U)}" fill="${i % 2 ? "#c9822b" : "#c0424e"}"/>`);
});
writeFileSync(new URL("motivasi.svg", DIR), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H * MOTIVASI.length}" viewBox="0 0 ${W} ${H * MOTIVASI.length}" shape-rendering="crispEdges">${o.join("")}</svg>\n`);
