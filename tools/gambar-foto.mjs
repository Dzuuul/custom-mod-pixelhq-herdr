// Menggambar mods/company-agents/foto.svg: foto Presiden dan Wakil Presiden di tembok atas rak server (24 x 30 piksel per foto).
//   node tools/gambar-foto.mjs [pratinjau.ppm]
import { writeFileSync } from "node:fs";
const W = 24, H = 30, SELA = 6, LEBAR = W * 2 + SELA;
const px = Array.from({ length: H }, () => Array(LEBAR).fill(null));
const kotak = (x, y, w, h, c) => { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) px[b][a] = c; };

function foto(X, o) {
  const k = (x, y, w, h, c) => kotak(X + x, y, w, h, c), K = o.kulit;
  // bingkai emas, latar merah putih yang redup
  k(0, 0, W, H, "#6b4a1e"); k(1, 1, W - 2, H - 2, "#d9b04c"); k(1, 1, W - 2, 1, "#f3d98a"); k(2, 2, W - 4, H - 4, "#5e4128");
  k(3, 3, 18, 24, "#8fa3bd"); k(3, 3, 3, 12, "#b8323f"); k(3, 15, 3, 12, "#dfe3ea");
  // jas, kemeja, dasi
  k(4, 23, 16, 4, "#1d2438"); k(6, 22, 12, 1, "#1d2438"); k(3, 25, 18, 2, "#1d2438");
  k(10, 22, 4, 4, "#f4f6fc"); k(11, 23, 2, 4, o.dasi); k(9, 23, 1, 3, "#2f3955"); k(14, 23, 1, 3, "#2f3955");
  k(6, 25, 2, 1, "#d9b04c"); // pin
  // leher dan wajah
  const [x, w] = o.wajah;
  k(10, 20, 4, 3, K[2]); k(x, 10, w, 8, K[0]); k(x + 1, 18, w - 2, 2, K[0]); k(x + 2, 20, w - 4, 1, K[1]);
  if (o.gempal) { k(x, 18, w, 1, K[0]); k(x + 1, 20, w - 2, 1, K[1]); }
  k(x + w - 1, 10, 1, 8, K[1]); k(x - 1, 13, 1, 3, K[1]); k(x + w, 13, 1, 3, K[1]); // sisi gelap, telinga
  // peci dan rambut samping
  k(x, 5, w, 5, "#15161f"); k(x + 1, 4, w - 2, 1, "#15161f"); k(x + 1, 5, w - 4, 1, "#34374a"); k(x, 9, w, 1, "#0a0b10");
  k(x, 10, 1, 3, o.rambut); k(x + w - 1, 10, 1, 3, o.rambut);
  // alis, mata, hidung, mulut
  k(9, 11, 2, 1, o.alis); k(13, 11, 2, 1, o.alis); k(9, 13, 2, 1, "#2a1a14"); k(13, 13, 2, 1, "#2a1a14");
  k(11, 14, 2, 2, K[1]); k(11, 16, 2, 1, K[2]); k(10, 18, 4, 1, o.bibir); k(9, 17, 1, 1, K[1]); k(14, 17, 1, 1, K[1]); // senyum
  o.ciri(k, K);
}
foto(0, { kulit: ["#d9a47c", "#c08a63", "#a06e4c"], wajah: [7, 10], gempal: true, rambut: "#9a9ba3", alis: "#6d6460", bibir: "#a2564a", dasi: "#b8323f",
  ciri: (k, K) => { k(9, 14, 1, 1, K[1]); k(14, 14, 1, 1, K[1]); k(8, 16, 1, 1, K[1]); k(15, 16, 1, 1, K[1]); } }); // kantung mata, garis senyum
foto(W + SELA, { kulit: ["#e3b48c", "#cc986f", "#a87650"], wajah: [8, 8], rambut: "#15161f", alis: "#1c1614", bibir: "#b5655a", dasi: "#b8323f", ciri: () => {} });

const o = [];
px.forEach((b, y) => { for (let x = 0; x < LEBAR;) { let n = 1; while (x + n < LEBAR && b[x + n] === b[x]) n++; if (b[x]) o.push(`<rect x="${x}" y="${y}" width="${n}" height="1" fill="${b[x]}"/>`); x += n; } });
writeFileSync(new URL("../mods/company-agents/foto.svg", import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="${LEBAR}" height="${H}" viewBox="0 0 ${LEBAR} ${H}" shape-rendering="crispEdges">${o.join("")}</svg>\n`);
if (process.argv[2]) writeFileSync(process.argv[2], `P3 ${LEBAR} ${H} 255\n${px.flat().map((c) => (c ?? "#262a42").slice(1).match(/../g).map((v) => parseInt(v, 16)).join(" ")).join("\n")}\n`);
