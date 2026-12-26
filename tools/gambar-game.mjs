// Menggambar aset mods/company-game: papan.svg (dari LOMPAT di ular.js) dan sprite bug.svg, emas.svg, fitur.svg, main.svg.
// Papannya satu gambar, bukan 100 elemen, karena Herdr memutus render yang lewat dari sekitar 50 ms.
//   node tools/gambar-game.mjs
import { writeFileSync, readFileSync } from "node:fs";
const DIR = new URL("../mods/company-game/", import.meta.url);
const { LOMPAT, TANDA, posisi } = await import("data:text/javascript," + encodeURIComponent(readFileSync(new URL("ular.js", DIR), "utf8")));

const P = 24, SISI = P * 10; // petak 24 px, papan 240 px
const rect = (x, y, w, h, c, o = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"${o}/>`;
const n1 = (v) => Math.round(v * 10) / 10;

// Angka 3x5 piksel: <image> SVG di Herdr gak dijamin punya font.
const ANGKA = ["75557", "26227", "71747", "71717", "55711", "74717", "74757", "71111", "75757", "75717"];
function angka(n, x, y, u, c) {
  let d = "";
  [...String(n)].forEach((ch, k) => [...ANGKA[+ch]].forEach((baris, r) => {
    for (let b = 0; b < 3; b++) if (+baris & (4 >> b)) d += `M${n1(x + (k * 4 + b) * u)} ${n1(y + r * u)}h${u}v${u}h-${u}z`;
  }));
  return `<path d="${d}" fill="${c}"/>`;
}
const tengah = (n) => { const p = posisi(n); return [p.kolom * P + P / 2, p.baris * P + P / 2]; };

function papan() {
  const o = [rect(0, 0, SISI, SISI, "#181825")];
  for (let n = 1; n <= 100; n++) {
    const p = posisi(n), x = p.kolom * P, y = p.baris * P;
    const c = n === 100 ? "#5b4a1f" : LOMPAT[n] > n ? "#26402f" : LOMPAT[n] ? "#4a2536" : (p.kolom + p.baris) % 2 ? "#2b2d44" : "#232438";
    o.push(rect(x + 0.5, y + 0.5, P - 1, P - 1, c));
  }
  const pasangan = Object.entries(LOMPAT).map(([a, b]) => [+a, b]);
  for (const [a, b] of pasangan.filter(([a, b]) => b > a)) { // tangga: dua tiang dan anak tangga
    const [x1, y1] = tengah(a), [x2, y2] = tengah(b), L = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / L, dy = (y2 - y1) / L;
    const garis = (t, s) => `${n1(x1 + dx * t - dy * s)} ${n1(y1 + dy * t + dx * s)}`;
    let d = `M${garis(0, 4)}L${garis(L, 4)}M${garis(0, -4)}L${garis(L, -4)}`;
    for (let t = 5; t < L - 2; t += 8) d += `M${garis(t, 4)}L${garis(t, -4)}`;
    o.push(`<path d="${d}" stroke="#11111b" stroke-width="4" fill="none" stroke-linecap="square"/>`, `<path d="${d}" stroke="#e0a458" stroke-width="2" fill="none"/>`);
  }
  const KULIT = ["#a6e3a1", "#f38ba8", "#cba6f7", "#94e2d5", "#fab387", "#89b4fa", "#f5c2e7", "#74c7ec"];
  pasangan.filter(([a, b]) => b < a).forEach(([a, b], i) => { // ular: badan bergelombang dari kepala (a) ke ekor (b)
    const [x1, y1] = tengah(a), [x2, y2] = tengah(b), L = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / L, dy = (y2 - y1) / L;
    const gel = Math.max(1, Math.round(L / 34)), titik = [];
    for (let t = 0; t <= 1.0001; t += 1 / (gel * 10)) {
      const s = Math.sin(t * gel * Math.PI * 2) * 5 * Math.min(1, (1 - t) * 4);
      titik.push(`${n1(x1 + dx * L * t - dy * s)} ${n1(y1 + dy * L * t + dx * s)}`);
    }
    const d = `M${titik.join("L")}`, c = KULIT[i % KULIT.length], g = (w, col, x = "") => `<path d="${d}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"${x}/>`;
    o.push(g(7, "#11111b"), g(4.5, c), g(1.5, "#11111b", ` stroke-dasharray="2 5" opacity="0.45"`),
      `<circle cx="${x1}" cy="${y1}" r="5.5" fill="${c}" stroke="#11111b" stroke-width="1.5"/>`, rect(x1 - 3, y1 - 2, 2, 2, "#11111b"), rect(x1 + 1, y1 - 2, 2, 2, "#11111b"), rect(x1 - 1, y1 + 2, 2, 1.5, "#d20f39"));
  });
  for (let n = 1; n <= 100; n++) { const p = posisi(n); o.push(angka(n, p.kolom * P + 2, p.baris * P + 2, 1.2, n === 100 ? "#f9e2af" : LOMPAT[n] ? "#ffffff" : "#8d92b5")); }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SISI} ${SISI}" width="${SISI}" height="${SISI}">\n<!-- dibuat tools/gambar-game.mjs dari LOMPAT: ${TANDA} -->\n${o.join("\n")}\n</svg>\n`;
}

// Sprite: satu huruf per piksel, titik = kosong.
function sprite(baris, warna, piksel = 3) {
  const w = Math.max(...baris.map((b) => b.length)), o = [];
  baris.forEach((b, y) => { for (let x = 0; x < b.length;) { let n = 1; while (b[x + n] === b[x]) n++; if (b[x] !== ".") o.push(rect(x, y, n, 1, warna[b[x]])); x += n; } });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${baris.length}" width="${w * piksel}" height="${baris.length * piksel}" shape-rendering="crispEdges">\n${o.join("\n")}\n</svg>\n`;
}
const BUG = [
  "..k........k..",
  "...k......k...",
  "....kkkkkk....",
  "...kwkkkkwk...",
  "k..kkkkkkkk..k",
  ".k.aabkkbaa.k.",
  "..aaabkkbaaa..",
  "kkaccabbaccakk",
  "..aaaabbaaaa..",
  "..aaaabbaccakk",
  "kkaccabbaaaa..",
  "..aaaabbaaaa..",
  ".k.aaabbaaa.k.",
  "k...aabbaa...k",
];
const FITUR = [
  "......yy......",
  "......yy......",
  ".....yhhy.....",
  ".....yhhy.....",
  "yyyyyhhhhyyyyy",
  ".yhhhhhhhhhhy.",
  "..yhhkhhkhhy..",
  "...yhkhhkhy...",
  "...yhhhhhhy...",
  "..yhhkkkkhhy..",
  "..yhhhhhhhhy..",
  ".yhhhyyyyhhhy.",
  ".yhyy....yyhy.",
  ".yy........yy.",
];
const KONTROL = [ // warnanya ikut text_color (svg satu warna)
  "............",
  "..xxx..xxx..",
  ".xxxxxxxxxx.",
  "xx.xxxxxx.xx",
  "x...xxxx.xxx",
  "xx.xxxxxxx.x",
  "xxxxxxxxxxxx",
  "xxxx....xxxx",
  "xxx......xxx",
  ".x........x.",
  "............",
  "............",
];
const tulis = (nama, isi) => { writeFileSync(new URL(nama, DIR), isi); console.log(`${nama}: ${isi.length} byte`); };
tulis("papan.svg", papan());
tulis("bug.svg", sprite(BUG, { k: "#8087a8", w: "#ffffff", a: "#e64553", b: "#8c1f33", c: "#181825" }));
tulis("emas.svg", sprite(BUG, { k: "#a97b2a", w: "#ffffff", a: "#f9e2af", b: "#c98a1b", c: "#df8e1d" }));
tulis("fitur.svg", sprite(FITUR, { y: "#6c4fd1", h: "#cba6f7", k: "#1e1e2e" }));
tulis("main.svg", sprite(KONTROL, { x: "currentColor" }, 2));
