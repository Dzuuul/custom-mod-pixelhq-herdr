// Papan motivasi di dinding kantor. Kalimatnya digambar jadi satu lembar SVG, satu petak per kalimat dari atas ke bawah:
// satu gambar, bukan ratusan kotak, karena Herdr memutus render yang lewat dari sekitar 50 ms.
// Lembar daftar bawaan = motivasi.svg (habis mengubah daftarnya: node tools/gambar-motivasi.mjs). Daftar buatan sendiri
// digambar waktu disimpan, ke folder pixel-hq-motivasi/ (main.js).
export const PETAK = { w: 100, h: 68 };
export const MOTIVASI = [
  "Satu langkah kecil tetap maju",
  "Capek? Istirahat, bukan berhenti",
  "Urus yang bisa kamu kendalikan",
  "Satu halaman hari ini sudah cukup",
  "Masa depan dibangun dari hari ini",
  "Selesai lebih baik dari sempurna",
  "Mulai dulu, semangat menyusul",
  "Kamu sudah sejauh ini. Lanjut!",
  "Fokus satu hal, yang lain nanti",
  "Tak semua pikiran harus dipercaya",
  "Hari berat juga akan lewat",
  "1% lebih baik setiap hari",
  "Baca sedikit, langsung praktik",
  "Saingi dirimu yang kemarin",
  "Gagal itu data, bukan akhir",
  "Tarik napas. Kamu bisa!",
  "Hal besar dimulai dari kecil",
  "Kerjakan 5 menit saja dulu",
  "Kamu lebih kuat dari kemarin",
  "Rezeki datang ke yang bergerak",
  "Tenang, semua ada waktunya",
  "Konsisten kalahkan bakat",
  "Takut boleh, diam jangan",
  "Usaha hari ini, hasil nanti",
  "Kurangi cemas, tambah aksi",
  "Bangga sama prosesmu",
  "Satu masalah satu waktu",
  "Istirahat juga bagian kerja",
  "Yang penting jalan dulu",
  "Belajar, coba, ulangi",
  "Syukuri yang sudah ada",
  "Pelan asal tidak berhenti",
  "Minum dulu, lalu lanjut",
  "Jangan tunggu sempurna",
  "Kamu tidak sendirian",
  "Hari baru, peluang baru",
];
// Ganti sendiri tiap menit; `geser` = berapa kali papannya diklik, `n` = banyaknya kalimat.
export const urutan = (ms, geser = 0, n = MOTIVASI.length) => (Math.floor(ms / 60000) + geser) % n;

const U = 2, TINGGI = 5, JARAK = 7; // satu piksel huruf = 2 px, huruf setinggi 5 piksel, baris tiap 7 piksel
const HURUF = {
  A: ".#. #.# ### #.# #.#", B: "##. #.# ##. #.# ##.", C: ".## #.. #.. #.. .##", D: "##. #.# #.# #.# ##.", E: "### #.. ##. #.. ###",
  F: "### #.. ##. #.. #..", G: ".### #... #.## #..# .###", H: "#.# #.# ### #.# #.#", I: "# # # # #", J: "..# ..# ..# #.# .#.",
  K: "#..# #.#. ##.. #.#. #..#", L: "#.. #.. #.. #.. ###", M: "#...# ##.## #.#.# #...# #...#", N: "#..# ##.# #.## #..# #..#",
  O: ".##. #..# #..# #..# .##.", P: "##. #.# ##. #.. #..", Q: ".##. #..# #..# #.#. .#.#", R: "##. #.# ##. #.# #.#", S: ".## #.. .#. ..# ##.",
  T: "### .#. .#. .#. .#.", U: "#.# #.# #.# #.# ###", V: "#.# #.# #.# #.# .#.", W: "#...# #...# #.#.# ##.## #...#", X: "#.# #.# .#. #.# #.#",
  Y: "#.# #.# .#. .#. .#.", Z: "### ..# .#. #.. ###", 0: ".#. #.# #.# #.# .#.", 1: ".# ## .# .# .#", 2: "##. ..# .#. #.. ###",
  3: "##. ..# .#. ..# ##.", 4: "#.# #.# ### ..# ..#", 5: "### #.. ##. ..# ##.", 6: ".## #.. ### #.# ###", 7: "### ..# .#. .#. .#.", 8: "### #.# ### #.# ###", 9: "### #.# ### ..# ##.",
  "-": "... ... ### ... ...", ":": ". # . # .", ";": ".. .# .. .# #.", "'": "# # . . .", '"': "#.# #.# ... ... ...", "/": "..# ..# .#. #.. #..", "(": ".# #. #. #. .#", ")": "#. .# .# .# #.",
  "+": "... .#. ### .#. ...", "=": "... ### ... ### ...", "&": ".#.. #.#. .#.. #.#. .#.#", "%": "#..# ...# .##. #... #..#",
  ".": ". . . . #", ",": ".. .. .. .# #.", "!": "# # # . #", "?": "##. ..# .#. ... .#.", " ": ".. .. .. .. ..",
};
export const pola = (ch) => { const p = HURUF[ch]; if (!p) throw new Error(`huruf "${ch}" gak bisa digambar`); return p.split(" "); };
export const lebar = (s) => [...s].reduce((n, ch) => n + pola(ch)[0].length + 1, -1);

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

// Baris-baris satu kalimat di kertasnya. Melempar Error (alasannya buat dibaca orang) kalau gak muat atau hurufnya gak ada.
function susun(teks) {
  const maks = (PETAK.w - 14) / U, baris = bungkus(teks.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-").toUpperCase(), maks);
  if (baris.length > 4 || baris.some((b) => lebar(b) > maks)) throw new Error("kepanjangan buat kertasnya");
  return baris;
}

export const MAKS_KALIMAT = 50;
// Isian dialog (satu kalimat per baris): { list } atau { error }.
export function periksa(text) {
  const list = String(text ?? "").split("\n").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
  if (!list.length) return { error: "Isi paling sedikit satu kalimat." };
  if (list.length > MAKS_KALIMAT) return { error: `Paling banyak ${MAKS_KALIMAT} kalimat (sekarang ${list.length}).` };
  for (const s of list) try { susun(s); } catch (e) { return { error: `"${s.length > 40 ? `${s.slice(0, 39)}…` : s}": ${e.message}.` }; }
  return { list };
}

export function lembar(list) {
  const { w: W, h: H } = PETAK, o = [];
  const cap = (rows, x, y) => rows.map((r, a) => [...r.matchAll(/#+/g)].map((m) => `M${x + m.index * U} ${y + a * U}h${m[0].length * U}v${U}h-${m[0].length * U}z`).join("")).join("");
  list.forEach((teks, i) => {
    const y0 = i * H, [kertas, lipat] = KERTAS[i % KERTAS.length];
    o.push(kotak(4, y0 + 6, W - 6, H - 8, "#5e4128"), kotak(2, y0 + 4, W - 6, H - 8, kertas), kotak(2, y0 + H - 6, W - 6, 2, lipat),
      kotak(W / 2 - 4, y0, 6, 6, "#c0424e"), kotak(W / 2 - 4, y0, 2, 2, "#f38ba8")); // paku
    const baris = susun(teks), tinggi = baris.length * JARAK - (JARAK - TINGGI);
    const hias = baris.length <= 2, total = tinggi + (hias ? 9 : 0);
    let y = y0 + 6 + Math.floor((H - 12 - total * U) / 2 / U) * U, d = "";
    for (const b of baris) {
      let x = W / 2 - 1 - Math.floor(lebar(b) / 2) * U;
      for (const ch of b) { d += cap(pola(ch), x, y); x += (pola(ch)[0].length + 1) * U; }
      y += JARAK * U;
    }
    o.push(`<path d="${d}" fill="#2a2238"/>`);
    if (hias) o.push(`<path d="${cap(HIASAN[i % 2], W / 2 - 6, y + 2 * U)}" fill="${i % 2 ? "#c9822b" : "#c0424e"}"/>`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H * list.length}" viewBox="0 0 ${W} ${H * list.length}" shape-rendering="crispEdges">${o.join("")}</svg>\n`;
}
