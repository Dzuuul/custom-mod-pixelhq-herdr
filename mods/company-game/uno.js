// Aturan UNO: kamu (pemain 0) lawan dua bot, 108 kartu, 7 kartu per orang. Tanpa "herdr", jadi bisa dites.
// Kartu = dua huruf: warna (m merah, k kuning, h hijau, b biru, w bebas) dan isi (0-9, s lewati, r balik arah, d +2,
// p pilih warna, f +4). Gak ada tumpuk +2/+4 dan gak ada tantangan +4: +4 cuma boleh kalau gak punya warna yang diminta.

export const WARNA = ["m", "k", "h", "b"];
export const NAMA_WARNA = { m: "merah", k: "kuning", h: "hijau", b: "biru" };
const PEMAIN = 3, AWAL = 7;

export function dek() {
  const d = [];
  for (const w of WARNA) {
    d.push(w + "0");
    for (const i of "123456789srd") d.push(w + i, w + i);
  }
  for (let i = 0; i < 4; i++) d.push("wp", "wf");
  return d;
}
export function kocok(d, acak = Math.random) {
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(acak() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

const TULIS = { s: "lewati", r: "balik arah", d: "+2", p: "pilih warna", f: "+4" };
export const namaKartu = (k) => (k[0] === "w" ? TULIS[k[1]] : `${TULIS[k[1]] ?? k[1]} ${NAMA_WARNA[k[0]]}`);

export function mulai(acak = Math.random) {
  const tumpuk = kocok(dek(), acak);
  const tangan = Array.from({ length: PEMAIN }, () => tumpuk.splice(0, AWAL));
  const i = tumpuk.findIndex((k) => /\d/.test(k[1])); // kartu pembuka selalu angka
  const atas = tumpuk.splice(i, 1)[0];
  // ambil: sudah ambil kartu di giliran ini; lupa: pemain yang sisa satu kartu tapi belum bilang UNO
  return { tumpuk, buang: [atas], tangan, warna: atas[0], giliran: 0, arah: 1, ambil: false, lupa: null, menang: null, kabar: "" };
}
export function sah(g) {
  if (!g || ![g.tumpuk, g.buang, ...(Array.isArray(g.tangan) ? g.tangan : [null])].every(Array.isArray)) return false;
  const semua = [...g.tumpuk, ...g.buang, ...g.tangan.flat()];
  return g.tangan.length === PEMAIN && g.buang.length > 0 && JSON.stringify(semua.sort()) === JSON.stringify(dek().sort())
    && WARNA.includes(g.warna) && [0, 1, 2].includes(g.giliran) && (g.arah === 1 || g.arah === -1);
}

export const atas = (g) => g.buang[g.buang.length - 1];
export function boleh(g, siapa, kartu) {
  if (g.menang !== null || g.giliran !== siapa) return false;
  if (g.ambil && kartu !== g.tangan[siapa][g.tangan[siapa].length - 1]) return false; // habis ambil, cuma kartu itu
  if (kartu === "wf") return !g.tangan[siapa].some((k) => k[0] === g.warna);
  return kartu[0] === "w" || kartu[0] === g.warna || kartu[1] === atas(g)[1];
}

function cabut(g, siapa, n, acak) {
  for (let i = 0; i < n; i++) {
    if (!g.tumpuk.length) { g.tumpuk = kocok(g.buang.splice(0, g.buang.length - 1), acak); }
    if (!g.tumpuk.length) return; // semua kartu di tangan
    g.tangan[siapa].push(g.tumpuk.pop());
  }
}
const lanjut = (g, n = 1) => { g.giliran = (g.giliran + g.arah * n + PEMAIN * 2) % PEMAIN; g.ambil = false; };

// Yang sisa satu kartu dan lupa bilang UNO kena 2 kartu, begitu pemain berikutnya mulai bergerak.
export function tagih(g, acak = Math.random) {
  const siapa = g.lupa;
  g.lupa = null;
  if (siapa === null || g.menang !== null) return null;
  cabut(g, siapa, 2, acak);
  return siapa;
}
export const bilangUno = (g, siapa) => { if (g.lupa === siapa) g.lupa = null; };

// Mainkan kartu ke-i. `warna` dipakai buat kartu bebas; `uno` = sudah bilang UNO sebelum kartunya turun.
export function main(g, siapa, i, { warna = null, uno = false, nama = (n) => `#${n}`, acak = Math.random } = {}) {
  const kartu = g.tangan[siapa][i];
  if (!kartu || !boleh(g, siapa, kartu) || (g.ambil && i !== g.tangan[siapa].length - 1)) return false;
  if (kartu[0] === "w" && !WARNA.includes(warna)) return false;
  g.tangan[siapa].splice(i, 1);
  g.buang.push(kartu);
  g.warna = kartu[0] === "w" ? warna : kartu[0];
  g.kabar = `${nama(siapa)}: ${namaKartu(kartu)}${kartu[0] === "w" ? ` → ${NAMA_WARNA[warna]}` : ""}`;
  if (!g.tangan[siapa].length) { g.menang = siapa; g.lupa = null; return true; }
  if (g.tangan[siapa].length === 1 && !uno) g.lupa = siapa;
  if (kartu[1] === "r" && kartu[0] !== "w") g.arah = -g.arah;
  const korban = (g.giliran + g.arah + PEMAIN) % PEMAIN;
  const kena = kartu === "wf" ? 4 : kartu[1] === "d" ? 2 : 0;
  if (kena) { cabut(g, korban, kena, acak); g.kabar += ` · ${nama(korban)} ambil ${kena}`; }
  else if (kartu[1] === "s") g.kabar += ` · ${nama(korban)} dilewati`;
  lanjut(g, kena || kartu[1] === "s" ? 2 : 1);
  return true;
}
// Ambil satu kartu. Kalau kartunya bisa dimainkan, giliran belum pindah (mainkan atau lewat).
export function ambil(g, siapa, { nama = (n) => `#${n}`, acak = Math.random } = {}) {
  if (g.menang !== null || g.giliran !== siapa || g.ambil) return false;
  const sebelum = g.tangan[siapa].length;
  cabut(g, siapa, 1, acak);
  g.kabar = `${nama(siapa)} ambil kartu`;
  g.ambil = true;
  if (g.tangan[siapa].length === sebelum || !boleh(g, siapa, g.tangan[siapa][sebelum])) lanjut(g);
  return true;
}
export function lewat(g, siapa) {
  if (g.menang !== null || g.giliran !== siapa || !g.ambil) return false;
  lanjut(g);
  return true;
}

// Giliran bot: kartu aksi dulu kalau lawan berikutnya hampir habis, kartu bebas disimpan, warna yang paling banyak dipilih.
export function bot(g, { nama, acak = Math.random } = {}) {
  const siapa = g.giliran, tangan = g.tangan[siapa];
  if (!siapa || g.menang !== null) return false;
  const banyak = (w) => tangan.filter((k) => k[0] === w).length;
  const berikut = g.tangan[(siapa + g.arah + PEMAIN) % PEMAIN].length;
  const nilai = (k) => (k[0] === "w" ? (berikut <= 2 && k === "wf" ? 50 : -10) : banyak(k[0]) + (/[sd]/.test(k[1]) ? (berikut <= 2 ? 30 : 2) : 0));
  const bisa = tangan.map((k, i) => ({ k, i })).filter(({ k, i }) => boleh(g, siapa, k) && (!g.ambil || i === tangan.length - 1)).sort((a, b) => nilai(b.k) - nilai(a.k))[0];
  if (!bisa) return g.ambil ? lewat(g, siapa) : ambil(g, siapa, { nama, acak });
  const warna = [...WARNA].sort((a, b) => banyak(b) - banyak(a))[0];
  return main(g, siapa, bisa.i, { warna, uno: true, nama, acak });
}
