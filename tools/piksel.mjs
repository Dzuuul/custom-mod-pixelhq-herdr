// Kanvas piksel kecil buat alat gambar di folder ini: isi petak, lalu simpan jadi SVG (petak sewarna digabung jadi kotak besar).
import { writeFileSync } from "node:fs";

export function kanvas(W, H) {
  const px = Array.from({ length: H }, () => Array(W).fill(null));
  const k = (x, y, w, h, c) => { for (let b = Math.max(0, y); b < Math.min(H, y + h); b++) for (let a = Math.max(0, x); a < Math.min(W, x + w); a++) px[b][a] = c; };
  const m = (x, y, w, h, c) => { k(x, y, w, h, c); k(W - x - w, y, w, h, c); }; // kiri dan kanan sekaligus
  const kotak = () => {
    const sudah = px.map((b) => b.map(() => false)), out = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = px[y][x];
      if (!c || sudah[y][x]) continue;
      const sama = (a, b) => a < W && b < H && px[b][a] === c && !sudah[b][a];
      let w = 1, h = 1;
      while (sama(x + w, y)) w++;
      while (Array.from({ length: w }, (_, i) => sama(x + i, y + h)).every(Boolean)) h++;
      for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) sudah[b][a] = true;
      out.push([x, y, w, h, c]);
    }
    return out;
  };
  const simpan = (nama) => {
    const jalur = new Map(); // satu <path> per warna: berkasnya kecil
    for (const [x, y, w, h, c] of kotak()) jalur.set(c, `${jalur.get(c) ?? ""}M${x} ${y}h${w}v${h}h-${w}z`);
    const isi = [...jalur].map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join("");
    writeFileSync(new URL(`../mods/company-agents/${nama}`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">${isi}</svg>\n`);
  };
  return { W, H, px, k, m, simpan };
}
