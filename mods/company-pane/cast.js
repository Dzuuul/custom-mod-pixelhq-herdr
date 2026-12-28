// Karakter per staf: bentuknya ngikutin nama staf (names.js). Rusa bertanduk, Rangkong berparuh besar, Citra dan Budi jadi
// orang dengan rambut dan baju sendiri, Oreo jadi kucing hitam putih, Lampion jadi pahlawan super. Nama yang sama selalu dapat karakter yang sama.
//
// Di sini cuma gambarnya, sebagai data: kotak [x, y, w, h, warna] di kanvas badan 250 x 200 yang sama dengan duck.js.
// Gerak, mata, tangan, dan alat di mejanya tetap digambar duck.js. Waktu ngetik, laptop menutup mulai y = 100, jadi ciri
// tiap karakter ada di kepala. Berkas ini dan salinannya di company-pane harus sama persis (dicek tests/check_repo.py).

const STEP = 5; // piksel terkecil
const COLS = 50, ROWS = 40;

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
// t < 0 menggelapkan, t > 0 mencerahkan
export const tone = (c, t) => "#" + rgb(c).map((v) => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t).toString(16).padStart(2, "0")).join("");

// Kuas di kisi 25 x 20 (satu kotak = 10 satuan, setengah kotak boleh). `m` = kiri dan kanan sekaligus.
function painter() {
  const g = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const f = (x, y, w, h, c) => {
    for (let r = Math.max(0, Math.round(y * 2)); r < Math.min(ROWS, Math.round((y + h) * 2)); r++)
      for (let k = Math.max(0, Math.round(x * 2)); k < Math.min(COLS, Math.round((x + w) * 2)); k++) g[r][k] = c;
  };
  const m = (x, y, w, h, c) => { f(x, y, w, h, c); f(25 - x - w, y, w, h, c); };
  // kotak dengan sudut membulat
  const o = (x, y, w, h, c, r = 1) => { f(x + r, y, w - 2 * r, h, c); f(x, y + r, w, h - 2 * r, c); f(x + r / 2, y + r / 2, w - r, h - r, c); };
  const om = (x, y, w, h, c, r = 1) => { o(x, y, w, h, c, r); o(25 - x - w, y, w, h, c, r); };
  return { g, f, m, o, om };
}

const ANY = "*"; // petak yang bakal ketutup: boleh ditimpa warna apa aja

// Kisi jadi daftar kotak [x, y, w, h, warna], digambar berurutan. Warna yang paling luas duluan, dan kotaknya boleh menimpa
// tempat warna sesudahnya: sedikit kotak yang besar, tanpa celah di antara dua warna. Tiap kotak = satu elemen Herdr, dan
// jumlahnya penting: gambar yang lebih dari kira-kira 50 ms dihentikan ("This view could not be re-rendered").
function rects(g) {
  const count = new Map();
  for (const row of g) for (const c of row) if (c && c !== ANY) count.set(c, (count.get(c) ?? 0) + 1);
  const order = [...count.keys()].sort((a, b) => count.get(b) - count.get(a)), rank = new Map(order.map((c, i) => [c, i]));
  // nomor warna tiap petak dalam satu larik datar; -1 = kosong. Ditulis buat mesin JS Herdr yang gak punya JIT.
  const cells = new Int16Array(ROWS * COLS), out = [];
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) { const c = g[r][k]; cells[r * COLS + k] = c === ANY ? 999 : c ? rank.get(c) : -1; }
  const done = new Uint8Array(ROWS * COLS);
  const row = (r, k0, k1, i) => { for (let p = r * COLS + k0, e = r * COLS + k1; p <= e; p++) if (cells[p] < i) return false; return true; };
  const col = (k, r0, r1, i) => { for (let p = r0 * COLS + k, e = r1 * COLS + k; p <= e; p += COLS) if (cells[p] < i) return false; return true; };
  // melebar sejauh mungkin dari satu petak (ke samping dulu, atau ke bawah dulu) dan menghitung petak baru yang keisi
  const grow = (r, k, i, wide) => {
    let r0 = r, r1 = r, k0 = k, k1 = k, gain = 0;
    for (let turn = 0; turn < 2; turn++) {
      if (wide === (turn === 0)) { while (k0 > 0 && col(k0 - 1, r0, r1, i)) k0--; while (k1 < COLS - 1 && col(k1 + 1, r0, r1, i)) k1++; }
      else { while (r0 > 0 && row(r0 - 1, k0, k1, i)) r0--; while (r1 < ROWS - 1 && row(r1 + 1, k0, k1, i)) r1++; }
    }
    for (let y = r0; y <= r1; y++) for (let p = y * COLS + k0, e = y * COLS + k1; p <= e; p++) if (cells[p] === i && !done[p]) gain++;
    return [gain, r0, r1, k0, k1];
  };
  // petak tiap warna, sekali jalan
  const seeds = order.map(() => []);
  for (let p = 0; p < cells.length; p++) if (cells[p] >= 0 && cells[p] < 999) seeds[cells[p]].push(p);
  seeds.forEach((list, i) => {
    for (const p of list) {
      if (done[p]) continue;
      const r = Math.floor(p / COLS), k = p % COLS, h = grow(r, k, i, true), v = grow(r, k, i, false);
      const [, r0, r1, k0, k1] = v[0] > h[0] ? v : h;
      for (let y = r0; y <= r1; y++) for (let q = y * COLS + k0, e = y * COLS + k1; q <= e; q++) if (cells[q] === i) done[q] = 1;
      out.push([k0 * STEP, r0 * STEP, (k1 - k0 + 1) * STEP, (r1 - r0 + 1) * STEP, order[i]]);
    }
  });
  return out;
}

// `art` = seluruh badan; `desk` = waktu ngetik: yang ketutup laptop (x 40-210, y 100-190) gak usah digambar.
const arts = (g) => ({ art: rects(g), desk: rects(g.map((row, r) => (r < 20 || r >= 38 ? row : row.map((c, k) => (k < 8 || k >= 42 ? c : ANY))))) });

const INK = "#2A1A14", WHITE = "#FFFFFF", CREAM = "#F7F0E3", PINK = "#F2A0A8";

// ---- Orang ------------------------------------------------------------------

const SKIN = ["#F6D0AE", "#E9B68C", "#D39A6A", "#B57B50", "#8F5C3B"];
const HAIR = { hitam: "#2B2430", coklat: "#5A3A2A", tua: "#3D2A24", merah: "#A6492E", pirang: "#C99545", uban: "#B9BCC8", ungu: "#7A5AA8", biru: "#3F6FB5" };

const STYLES = {
  pendek: (p, c) => { p.o(4.5, 1, 16, 4, c, 1.5); p.m(4.5, 4, 1.5, 2.5, c); },
  belah: (p, c) => { p.o(4.5, 1, 16, 3, c, 1.5); p.f(4.5, 3, 9, 1.5, c); p.f(4.5, 4, 5, 1.5, c); p.m(4.5, 3, 1, 3.5, c); p.f(12.5, 1, .5, 2, tone(c, .25)); },
  jabrik: (p, c) => { p.f(5, 2, 15, 2, c); for (const [x, y] of [[4.5, 1], [7.5, 0], [11, 0], [14.5, 0], [17.5, 1]]) { p.f(x + .5, y, 1.5, 3, c); p.f(x, y + 1, 2.5, 2, c); } p.m(4.5, 3, 1, 3, c); p.m(8, 4, 1.5, .5, c); },
  jambul: (p, c) => { p.o(6, 0, 13, 4, c, 1.5); p.f(5, 2.5, 13, 1.5, c); p.m(4.5, 3.5, 1, 2, tone(c, .2)); p.f(8, .5, 6, .5, tone(c, .25)); },
  keriting: (p, c) => { p.o(3.5, .5, 18, 4.5, c, 1.5); for (const x of [4, 7.5, 11, 14.5, 18]) p.o(x, 0, 3, 2.5, c, .5); p.om(2.5, 3, 3, 4.5, c); p.f(7, 1.5, 1, .5, tone(c, .3)); p.f(12, 1, 1, .5, tone(c, .3)); p.f(16, 2, 1, .5, tone(c, .3)); },
  kribo: (p, c) => { p.o(1.5, 0, 22, 9.5, c, 2.5); p.o(5, 3.5, 15, 8.5, p.skin, 1.5); p.f(5, 3, 15, 1.5, c); p.f(6, 1, 3, .5, tone(c, .25)); p.f(14, 1.5, 3, .5, tone(c, .25)); },
  botak: (p) => { p.f(8, 3.5, 3, .5, tone(p.skin, .5)); p.f(7, 4, 1, 1, tone(p.skin, .5)); },
  cepol: (p, c, a) => { p.o(9.5, 0, 6, 2.5, c); p.f(10, 2, 5, .5, a); p.o(4.5, 2, 16, 2.5, c); p.m(4.5, 3.5, 2.5, 1.5, c); p.m(4.5, 4, 1, 4, c); },
  panjang: (p, c) => { p.f(5, 1.5, 15, 3, c); p.m(3.5, 3, 2, 11.5, c); p.f(5, 4, 4.5, 1, c); p.f(14.5, 4, 5.5, 1, c); p.o(4, 1, 17, 2.5, c); },
  bob: (p, c) => { p.o(3.5, 1, 18, 3.5, c, 1.5); p.f(5.5, 3.5, 14, 1, c); p.om(3, 3, 3, 8, c); },
  kuda: (p, c, a) => { p.o(4.5, 1, 16, 3, c, 1.5); p.f(4.5, 3, 11, 1.5, c); p.m(4.5, 3.5, 1, 2.5, c); p.f(20, 2, 1, 2, a); p.o(21, 1.5, 3.5, 8, c); },
  kuncir: (p, c, a) => { p.o(4.5, 1, 16, 3, c, 1.5); p.m(4.5, 3, 4.5, 1.5, c); p.m(3.5, 4, 1, 2, a); p.om(.5, 3.5, 3.5, 7, c); },
  poni: (p, c, a) => { p.o(4, 1, 17, 3.5, c, 1.5); p.f(5, 4, 15, .5, c); p.m(3.5, 3, 2, 8, c); p.f(4, 2.5, 17, 1, a); },
  hijab: (p, c) => { p.o(3.5, .5, 18, 13, c, 2); p.o(4.5, 11, 16, 5, c, 1.5); p.o(6, 3.5, 13, 8, p.skin, 1.5); p.f(6, 3, 13, 1, tone(c, -.18)); p.f(9, 13, 8, .5, tone(c, -.18)); p.f(11, 14.5, 7, .5, tone(c, -.18)); },
  peci: (p, c, a) => { p.f(5, 3, 15, 1.5, c); p.m(4.5, 4, 1, 2, c); p.f(6, 0, 13, 3.5, a); p.f(5.5, 1, 14, 2.5, a); p.f(6, 2.5, 13, .5, tone(a, .3)); },
  topi: (p, c, a) => { p.m(4.5, 4, 1, 2.5, c); p.o(5, .5, 15, 4, a, 1.5); p.f(2.5, 3.5, 12, 1, tone(a, -.25)); p.f(11, 1.5, 3, 1.5, CREAM); },
  kupluk: (p, c, a) => { p.m(4.5, 4, 1.5, 2.5, c); p.o(5, .5, 15, 4, a, 1.5); p.f(4.5, 3, 16, 1.5, tone(a, .3)); p.o(11, 0, 3, 1.5, CREAM, .5); for (const x of [6, 9, 12, 15, 18]) p.f(x, 3, .5, 1.5, a); },
  blangkon: (p, c, a) => { p.m(4.5, 4, 1, 2, c); p.o(4.5, .5, 16, 4, a, 1.5); p.f(5, 3.5, 15, 1, tone(a, -.3)); for (const x of [6, 9, 12, 15, 18]) { p.f(x, 1.5, 1, .5, "#E8C27A"); p.f(x + 1, 2.5, 1, .5, "#E8C27A"); } },
  udeng: (p, c, a) => { p.o(5, .5, 15, 3, c); p.f(4.5, 2, 16, 2, a); p.f(4.5, 3.5, 16, .5, "#E8B04A"); p.f(11, 0, 3, 2, a); p.f(9.5, .5, 1.5, 1.5, a); p.f(12, 2, 1, 1, "#E8B04A"); },
};

const EXTRAS = {
  kacamata: (p) => { for (const x of [6, 15]) { p.f(x, 4.5, 4, .5, INK); p.f(x, 8, 4, .5, INK); p.f(x, 4.5, .5, 4, INK); p.f(x + 3.5, 4.5, .5, 4, INK); p.f(x + .5, 5, 3, 3, tone(p.skin, .3)); } p.f(10, 6, 5, .5, INK); },
  headset: (p) => { p.f(5, .5, 15, .5, "#7486C4"); p.m(4, 1, 1, 4.5, "#7486C4"); p.om(2.5, 5, 2.5, 3.5, "#89B4FA"); },
  kumis: (p, c) => { p.f(9.5, 8.5, 6, .5, c); p.m(9, 9, 2.5, .5, c); },
  janggut: (p, c) => { p.o(5, 8.5, 15, 4, c, 1); p.f(8, 8, 9, 1, p.skin); p.f(9.5, 9, 6, 1.5, p.skin); },
  bunga: (p) => { p.f(17.5, 1.5, 3, 1, "#F38BA8"); p.f(18.5, .5, 1, 3, "#F38BA8"); p.f(18.5, 1.5, 1, 1, "#F9E2AF"); },
  pita: (p) => { p.f(16, .5, 1.5, 2.5, "#F38BA8"); p.f(18.5, .5, 1.5, 2.5, "#F38BA8"); p.f(17.5, 1.25, 1, 1, "#D9607F"); },
  anting: (p) => p.m(4, 8, .5, 1.5, "#F9E2AF"),
};

// Baju: polos, garis, kemeja (kerah), hoodie, rompi, batik, sarung.
const SARUNG = "#3A2A3C";
const TOPS = {
  polos: () => {},
  garis: (p, c) => { for (const y of [14, 16, 18]) p.f(4, y, 17, 1, tone(c, .55)); },
  kemeja: (p, c) => { p.f(9, 12, 3, 1.5, tone(c, .6)); p.f(13, 12, 3, 1.5, tone(c, .6)); p.f(12, 13, 1, 7, tone(c, -.2)); },
  hoodie: (p, c) => { p.f(7.5, 12, 10, 1.5, tone(c, -.2)); p.m(10, 13.5, .5, 2.5, CREAM); p.o(7.5, 16.5, 10, 3, tone(c, -.15)); },
  rompi: (p, c) => { p.f(10, 12, 5, 8, CREAM); p.f(12, 13, 1, 4, "#D9607F"); p.f(9.5, 12, .5, 8, tone(c, -.2)); p.f(15, 12, .5, 8, tone(c, -.2)); },
  // baju koko putih dan sarung batik gelap (kakinya ketutup sarung, lihat `skirt` di duck.js)
  sarung: (p, c) => {
    p.f(9, 12, 3, 1.5, tone(c, -.14)); p.f(13, 12, 3, 1.5, tone(c, -.14)); p.f(12, 13.5, 1, 3, tone(c, -.14));
    p.f(4, 16.5, 17, 3.5, SARUNG); p.f(4, 16.5, 17, .5, tone(SARUNG, .25));
    for (let x = 5.5; x < 18; x += 3) { p.f(x + .5, 17.5, 1, .5, "#C99A52"); p.f(x, 18, 2, .5, "#C99A52"); p.f(x + .5, 18.5, 1, .5, "#C99A52"); p.f(x + .5, 19.5, 1, .5, "#C99A52"); }
  },
  batik: (p, c) => { for (let y = 13; y < 20; y += 2) for (let x = 5 + ((y - 13) % 4); x < 20; x += 4) { p.f(x, y, 1.5, .5, "#E8C27A"); p.f(x + .5, y + .5, .5, .5, "#E8C27A"); } },
};

function person([style, hair, skin, top, cut = "polos", accent = "#F38BA8", ...extras]) {
  const p = painter(), c = HAIR[hair] ?? hair, s = SKIN[skin];
  p.skin = s;
  p.o(4, 12, 17, 8, top);
  TOPS[cut](p, top);
  p.f(10.5, 11.5, 4, 1.5, tone(s, -.12));
  p.o(5, 2, 15, 10, s, 1.5);
  p.m(4, 6, 1, 2, s);
  p.m(6, 8.5, 2, .5, tone(s, -.1));
  if (extras.includes("janggut")) EXTRAS.janggut(p, c);
  STYLES[style](p, c, accent);
  for (const e of extras) if (e !== "janggut") EXTRAS[e](p, c);
  return { ...arts(p.g), eye: INK, arm: top, hand: s, leg: "#39405E", mouth: "#8E3B3B", ...(cut === "sarung" ? { skirt: SARUNG, leg: s } : {}) };
}

// nama: [rambut, warna rambut, kulit, warna baju, potongan baju, warna aksesori, ...tambahan]
const PEOPLE = {
  Budi: ["pendek", "hitam", 2, "#4F7FD9", "kemeja"],
  Siti: ["hijab", "#F2A7B8", 1, "#7A4E8C"],
  Agus: ["peci", "hitam", 2, "#5E9E6E", "kemeja", "#25232E"],
  Dewi: ["panjang", "hitam", 1, "#D9607F", "polos", "#F38BA8", "bunga"],
  Rina: ["bob", "coklat", 1, "#45A89C", "garis"],
  Joko: ["blangkon", "hitam", 2, "#6B4A33", "batik", "#7A5230"],
  Wati: ["hijab", "#6FA8A0", 2, "#35605C"],
  Eko: ["topi", "hitam", 2, "#E0893B", "polos", "#3F6FB5"],
  Sari: ["cepol", "hitam", 2, "#C9569A", "polos", "#F9E2AF"],
  Tono: ["botak", "hitam", 2, "#8C98B8", "kemeja", "#F38BA8", "kumis"],
  Lina: ["kuncir", "coklat", 0, "#F0B94A", "polos", "#89B4FA"],
  Dimas: ["jabrik", "hitam", 1, "#D9503F", "hoodie"],
  Putri: ["panjang", "coklat", 0, "#B48BE0", "polos", "#F38BA8", "pita"],
  Bayu: ["belah", "tua", 2, "#3FA7C9", "garis"],
  Citra: ["poni", "hitam", 1, "#EE7FA0", "polos", "#F9E2AF"],
  Fajar: ["pendek", "coklat", 1, "#F29A3F", "hoodie", "#F38BA8", "headset"],
  Mega: ["keriting", "tua", 3, "#6C7FE0", "polos", "#F38BA8", "anting"],
  Rizki: ["kupluk", "hitam", 2, "#4B5878", "hoodie", "#D9503F"],
  Nadia: ["hijab", "#8FA3E8", 1, "#46508C"],
  Hendra: ["belah", "hitam", 1, "#3E4663", "rompi", "#F38BA8", "kacamata"],
  Yuni: ["bob", "hitam", 2, "#F2C94C", "polos", "#F38BA8", "kacamata"],
  Andi: ["jambul", "hitam", 2, "#3D9C70", "polos"],
  Maya: ["kuda", "coklat", 1, "#E8744F", "garis", "#F9E2AF"],
  Rudi: ["pendek", "tua", 3, "#7C5CC4", "polos", "#F38BA8", "janggut"],
  Intan: ["cepol", "coklat", 0, "#5CC0D9", "polos", "#EE7FA0", "kacamata"],
  Galih: ["blangkon", "hitam", 1, "#2F4F63", "batik", "#31506B"],
  Tika: ["kuncir", "hitam", 2, "#EE7FA0", "garis", "#F9E2AF"],
  Wawan: ["topi", "tua", 3, "#CFD5E6", "polos", "#D9503F", "kumis"],
  Bagas: ["jabrik", "coklat", 2, "#2F8F8A", "polos", "#F38BA8", "headset"],
  Ayu: ["panjang", "tua", 2, "#F29AB5", "batik", "#F38BA8", "bunga"],
  Danu: ["jambul", "coklat", 1, "#5B6CF0", "hoodie"],
  Sinta: ["kuda", "hitam", 0, "#9A5FD0", "polos", "#F38BA8"],
  Gilang: ["keriting", "hitam", 2, "#E8B04A", "polos"],
  Lestari: ["hijab", "#9CCB86", 1, "#4C7A46"],
  Ucok: ["kribo", "hitam", 3, "#D9503F", "garis"],
  Made: ["udeng", "hitam", 2, "#F4EFE6", "kemeja", "#F4EFE6"],
  Wayan: ["udeng", "tua", 3, "#8A3F55", "batik", "#B5485E", "kumis"],
  Tiara: ["bob", "ungu", 0, "#F4C6DC", "polos", "#F38BA8", "pita"],
  Rama: ["belah", "coklat", 3, "#B8433F", "rompi"],
  Nina: ["poni", "merah", 0, "#5E9E6E", "garis", "#A6E3A1"],
  Aldi: ["pendek", "biru", 1, "#2E3350", "hoodie"],
  Vina: ["kuda", "pirang", 0, "#3F6FB5", "polos", "#EE7FA0", "kacamata"],
  Kiki: ["kribo", "coklat", 2, "#F0B94A", "polos", "#F38BA8", "anting"],
  Reza: ["pendek", "hitam", 1, "#46606E", "polos", "#F38BA8", "janggut", "kacamata"],
  Dian: ["hijab", "#E8C27A", 2, "#9A6A3C"],
  Farhan: ["peci", "hitam", 1, "#CFE3DA", "kemeja", "#5A2E3A", "janggut"],
  Salsa: ["hijab", "#C9A2E0", 0, "#6B4A8C", "polos", "#F38BA8", "kacamata"],
  Yoga: ["botak", "hitam", 3, "#F29A3F", "polos", "#F38BA8", "janggut"],
  Mira: ["panjang", "merah", 0, "#3D8C8C", "polos", "#F38BA8", "anting"],
  Daus: ["pendek", "hitam", 3, "#FAFAF7", "sarung", "#F38BA8", "kacamata"],
  Teguh: ["pendek", "uban", 2, "#5A4638", "rompi", "#F38BA8", "kumis", "kacamata"],
};

// ---- Binatang ---------------------------------------------------------------
// Tiap gambar mengembalikan yang khusus aja: warna mata, tangan, kaki, atau geraknya (`fx`).

// Badan dengan perut, dan kepala bulat: dasar hampir semua binatang.
const body = (p, c, belly = tone(c, .4)) => { p.o(4, 11.5, 17, 8.5, c); p.o(8, 13, 9, 7, belly); };
const head = (p, c, y = 2, h = 10) => p.o(4, y, 17, h, c, 1.5);
const nose = (p, c = INK, y = 7.5) => { p.f(11, y, 3, 1, c); p.f(12, y + 1, 1, .5, c); };

const BEASTS = {
  Kancil: (p) => {
    const c = "#A8683A";
    body(p, c, CREAM); p.om(1.5, 1, 4, 5, c, 1.5); p.om(2.5, 2, 2, 3, PINK, .5); head(p, c);
    p.f(10.5, 2, 4, 3, tone(c, -.3)); p.o(8.5, 7, 8, 5, CREAM); nose(p);
    return { hand: "#4A2E20", leg: "#8A5530" };
  },
  Komodo: (p) => {
    const c = "#6E7B56", d = tone(c, -.25);
    body(p, c, "#C9C79A"); p.o(4, 2, 17, 8, c, 1.5); p.o(5.5, 6.5, 14, 5.5, c, 1.5);
    for (const [x, y] of [[6, 2.5], [9, 3.5], [12, 2.5], [15, 3.5], [18, 2.5], [4.5, 13], [19, 14], [5, 16], [18.5, 17]]) p.f(x, y, 1, 1, d);
    p.m(9.5, 7.5, 1, .5, INK); p.f(6.5, 9, 12, .5, d); p.f(12, 9, 1, 2.5, "#E8516A"); p.m(11, 11, 1, 1, "#E8516A");
    return { white: "#F2D25C", hand: d, leg: d };
  },
  Harimau: (p) => {
    const c = "#F08A35", k = "#2F2320";
    body(p, c, CREAM); p.om(3.5, .5, 4.5, 4, c); p.om(4.5, 1.5, 2, 2, PINK, .5); head(p, c);
    p.f(12, 2, 1, 2.5, k); p.m(9.5, 2, 1, 1.5, k); p.m(4, 6, 2, .5, k); p.m(4, 8, 2.5, .5, k); p.m(4, 10, 2, .5, k);
    p.m(4, 14, 2.5, .5, k); p.m(4, 16.5, 2.5, .5, k); p.o(8, 7.5, 9, 4, CREAM); nose(p, "#D9607F");
    return { hand: CREAM };
  },
  Elang: (p) => {
    const c = "#6B4530";
    body(p, c, tone(c, .18)); p.o(4, 1.5, 17, 10.5, "#F7F4EC", 2); p.f(9, .5, 7, 1.5, "#F7F4EC");
    p.m(5.5, 4, 4.5, .5, "#8A7A68"); p.f(10, 7, 5, 2, "#F5B52E"); p.f(11, 9, 3, 1, "#F5B52E"); p.f(11.5, 10, 1.5, 1, "#D98E1C");
    for (const x of [6, 9, 12, 15, 18]) p.f(x, 12, 1, 1, "#F7F4EC");
    return { hand: tone(c, -.25), leg: "#F5B52E" };
  },
  Badak: (p) => {
    const c = "#8E93A3", d = tone(c, -.2);
    body(p, c, tone(c, .15)); p.om(3, .5, 3.5, 4, c); p.om(4, 1.5, 1.5, 2, d, .5); head(p, c); p.o(6, 7, 13, 5, tone(c, .15), 1.5);
    p.f(11, 6, 3, 2.5, CREAM); p.f(11.5, 3.5, 2, 2.5, CREAM); p.f(12, 2, 1, 2, CREAM); p.m(9, 9.5, 1, 1, d); p.m(4, 14, 3, .5, d);
    return { hand: d, leg: d };
  },
  Bekantan: (p) => {
    const c = "#B5673A", s = "#F0BE95";
    body(p, c, "#E3C6A0"); p.om(3, 5, 2, 3, s); head(p, c); p.o(6, 4, 13, 8, s, 1.5); p.f(6, 1.5, 13, 1.5, tone(c, -.2));
    p.o(10.5, 5.5, 4, 5.5, "#E09A70"); p.f(11, 6, 1, 3, tone("#E09A70", .3)); p.m(11, 10, 1, .5, "#A8603E");
    return { hand: "#8A8478", leg: "#8A8478" };
  },
  Musang: (p) => {
    const c = "#8A8478", k = "#3A3430";
    body(p, c, "#D9D2C2"); p.om(3.5, .5, 4, 4, k); p.om(4.5, 1.5, 2, 2, "#C9BFAE", .5); head(p, c);
    p.f(11.5, 2, 2, 5.5, WHITE); p.om(5.5, 4, 5, 5, k); p.o(9, 7, 7, 4.5, WHITE); nose(p);
    return { eye: "#F9E2AF", hand: k, leg: k, glint: "#FFFFFF" };
  },
  Tapir: (p) => {
    const k = "#2F3038";
    p.o(4, 11.5, 17, 8.5, "#ECEBE6"); p.f(4, 11.5, 17, 2, k); p.om(3, .5, 3.5, 4, k); p.m(3.5, .5, 2.5, 1, WHITE); head(p, k);
    p.o(9.5, 6, 6, 6.5, "#474953", 1.5); p.m(10.5, 10.5, 1, 1, "#15161C");
    return { white: "#D8DAE4", hand: k, leg: k };
  },
  Jalak: (p) => {
    const w = "#F7F7F5", b = "#3D8FE0";
    body(p, w, WHITE); p.f(8, 0, 2, 3, w); p.f(11, 0, 2, 3, w); p.f(14, 0, 2, 3, w); p.o(4, 1.5, 17, 10.5, w, 2);
    p.om(5.5, 4, 5, 5, b); p.f(10.5, 7, 4, 1.5, "#F2C14E"); p.f(11.5, 8.5, 2, 1, "#D9A02E"); p.m(4, 17.5, 3, 2.5, INK);
    return { hand: INK, leg: "#7D8699", arm: w };
  },
  Murai: (p) => {
    const k = "#1F2338";
    p.f(18, 0, 1.5, 4, k); p.f(19.5, 0, 1.5, 6, WHITE); body(p, "#E0702E", "#F0914A"); p.f(4, 11.5, 17, 2, k); p.o(4, 1.5, 17, 10.5, k, 2); p.f(7, 2.5, 5, .5, "#56639C"); p.o(6, 8.5, 13, 3.5, "#E0702E", 1);
    p.f(10.5, 7, 4, 1.5, "#4A4F66"); p.f(11.5, 8.5, 2, 1, "#4A4F66"); p.m(4, 14, 2, 4, WHITE);
    return { white: WHITE, arm: k, hand: WHITE, leg: "#F0A58A" };
  },
  Kakaktua: (p) => {
    const w = "#FAFAF5", y = "#F7D046";
    body(p, w, "#FFF6CC"); p.f(8, 0, 2, 3, y); p.f(10.5, 0, 2, 3, y); p.f(13, 0, 2, 3, y); p.f(15.5, .5, 1.5, 2, y); p.f(6.5, .5, 1.5, 2, y);
    p.o(4, 2, 17, 10, w, 2); p.om(5.5, 8, 2.5, 2, "#FBD9A0", .5); p.o(10, 6.5, 5, 4.5, "#4A4D5A"); p.f(11, 10.5, 2, 1.5, "#4A4D5A"); p.f(11, 7, 1, 1.5, "#7C8092");
    return { hand: y, leg: "#7D8699" };
  },
  Penyu: (p) => {
    const c = "#7DB56B", s = "#4E7A4A";
    p.o(2.5, 11, 20, 9, "#6B4F35", 2); for (const [x, y] of [[4, 12.5], [9, 12.5], [14, 12.5], [6, 16], [11, 16], [16, 16]]) p.o(x, y, 4, 3, "#93704A", .5);
    p.o(8, 13, 9, 7, "#E3D59A"); p.o(5, 2, 15, 10, c, 2); for (const [x, y] of [[7, 2.5], [10, 3.5], [13.5, 2.5], [16.5, 3.5], [6, 9.5], [18, 9.5]]) p.f(x, y, 1.5, 1, s);
    p.m(11, 7.5, .5, .5, s); p.f(10, 9.5, 5, .5, s);
    return { arm: c, hand: s, leg: c };
  },
  Gajah: (p) => {
    const c = "#8FA6C4", d = tone(c, -.18);
    body(p, c, tone(c, .2)); p.om(0, 2, 6, 8, c, 1.5); p.om(1, 3.5, 4, 5, "#D9A9B8"); p.o(5, 1.5, 15, 10, c, 2);
    p.f(10.5, 6, 4, 9, c); p.f(10.5, 8, 4, .5, d); p.f(10.5, 10, 4, .5, d); p.f(10.5, 12, 4, .5, d); p.f(9, 14, 5.5, 2, c); p.m(10, 6, .5, 5, d); p.m(8.5, 9.5, 1.5, 3, WHITE);
    return { hand: d, leg: d };
  },
  Banteng: (p) => {
    const c = "#4A3430";
    body(p, c, tone(c, .12)); p.m(2, 3, 4, 1.5, CREAM); p.m(1, .5, 1.5, 3.5, CREAM); p.m(1.5, .5, .5, 1, INK); p.om(1.5, 5, 3.5, 2.5, c, .5); head(p, c, 1.5, 10.5);
    p.f(8, 1.5, 9, 1.5, tone(c, -.3)); p.o(7, 7.5, 11, 4.5, "#EDE3D2", 1.5); p.m(9, 8.5, 1.5, 1, "#3A2624"); p.f(11.5, 10.5, 2, 1, "#F2C94C");
    return { white: "#EDE3D2", hand: WHITE, leg: WHITE };
  },
  Rusa: (p) => {
    const c = "#C08048", t = "#D9BC92";
    body(p, c, CREAM); for (const [x, y] of [[5, 13], [6.5, 15], [5, 17], [19, 13], [17.5, 15], [19, 17]]) p.f(x, y, 1, 1, CREAM);
    p.m(6.5, 0, 1, 4, t); p.m(4, 1, 3, 1, t); p.m(4, 0, 1, 1.5, t); p.m(8, 1.5, 1.5, 1, t); p.m(9, .5, 1, 1.5, t);
    p.om(1.5, 3.5, 4, 2.5, c); p.m(2.5, 4.5, 2, .5, PINK); p.o(4.5, 3, 16, 9, c, 1.5); p.f(11, 3, 3, 3, tone(c, -.2)); p.o(8, 7.5, 9, 4.5, CREAM); nose(p, "#3A2620", 8);
    return { hand: "#4A2E20", leg: "#8A5530" };
  },
  Luwak: (p) => {
    const c = "#5A4334", l = "#C9AE8C";
    body(p, c, tone(c, .25)); p.om(3.5, 1, 4, 3.5, c); p.om(4.5, 2, 2, 2, "#2E211A", .5); head(p, c);
    p.m(5.5, 3.5, 5, 1, l); p.m(4.5, 9, 4, 1, l); p.o(9, 7, 7, 5, l); nose(p); p.f(11.5, 2, 2, 4, "#2E211A"); p.f(4, 16, 17, 1, "#2E211A");
    return { white: "#F2C94C", hand: "#2E211A", leg: "#2E211A" };
  },
  Bunglon: (p) => {
    const c = "#62C06A", d = tone(c, -.25);
    body(p, c, "#C6EBA0"); p.f(9.5, 0, 6, 2, d); p.f(8, 1, 9, 2, d); p.o(5, 2.5, 15, 9.5, c, 2); p.om(3.5, 3, 7, 6.5, tone(c, .35), 2);
    for (const [x, y] of [[4.5, 13], [18, 13], [5, 16.5], [18, 17]]) p.f(x, y, 2, 1, "#4FB8C9"); p.f(8, 10, 9, .5, d); p.m(7.5, 9.5, .5, .5, d);
    return { white: WHITE, hand: d, leg: d };
  },
  Cenderawasih: (p) => {
    const b = "#8A3B32", y = "#F7C93E", g = "#2F8F62";
    p.om(0, 7, 5, 12, "#F7A23E", 2); p.om(.5, 5, 3, 8, "#FBE08A", 1.5); body(p, b, tone(b, .15)); p.o(4, 1, 17, 9, y, 2); p.o(6, 7, 13, 5, g, 1.5);
    p.f(10.5, 6, 4, 2, "#A9C4E0"); p.f(11.5, 8, 2, 1.5, "#7D9CC0"); p.f(8, 1.5, 6, .5, "#FBE8A6");
    return { arm: b, hand: "#F7A23E", leg: "#8E7A9C" };
  },
  Trenggiling: (p) => {
    const c = "#9A7350", d = tone(c, -.28), s = "#E3C09A";
    p.o(4, 11.5, 17, 8.5, c); p.o(4, .5, 17, 11.5, c, 2);
    for (let y = 1, i = 0; y < 20; y += 2.5, i++) for (let x = 5 + (i % 2) * 2; x < 19; x += 4) { p.f(x, y + 1, 2.5, .5, d); p.f(x + 1, y + 1.5, .5, .5, d); }
    p.o(6, 4.5, 13, 7, s, 2); p.o(9.5, 8, 6, 4.5, tone(s, .15)); nose(p, INK, 9.5); p.o(8.5, 13.5, 8, 6.5, s);
    return { arm: c, hand: s, leg: d };
  },
  Rangkong: (p) => {
    const k = "#2B2D3A", y = "#F7C244";
    body(p, k, "#F4F0E4"); p.o(4, 2, 17, 10, k, 2); p.o(6, 4, 13, 6, "#F4E3B5", 1.5);
    p.o(9.5, 0, 9, 3.5, "#E8622E"); p.f(15.5, 0, 3, 1.5, y); p.o(10, 6, 5, 7, y); p.f(11, 12.5, 3, 1.5, y); p.f(10, 8.5, 5, .5, "#B87A1C"); p.f(10.5, 6.5, 1, 1.5, "#FBE08A");
    return { hand: "#F4F0E4", leg: "#7D8699" };
  },
  Pesut: (p) => {
    const c = "#7F9BB5";
    body(p, c, "#DCE6EE"); p.f(11, 0, 3, 2, tone(c, -.15)); p.o(3.5, 1, 18, 11, c, 3); p.f(8, 2, 5, .5, tone(c, .4)); p.o(7, 8, 11, 4, "#DCE6EE", 1.5); p.f(8.5, 9.5, 8, .5, "#5A748C"); p.m(8, 9, .5, .5, "#5A748C"); p.m(5, 8.5, 1.5, 1, "#E8A9B5");
    return { hand: tone(c, -.15), leg: tone(c, -.15) };
  },
  Anoa: (p) => {
    const c = "#6B4A38";
    body(p, c, tone(c, .15)); p.m(7, 0, 1.5, 4, "#2B211E"); p.m(6.5, 0, 1, 1.5, "#2B211E"); p.om(1.5, 3.5, 4, 3, c); p.m(2.5, 4.5, 2, 1, PINK); p.o(4.5, 2.5, 16, 9.5, c, 1.5);
    p.m(6, 9, 1.5, 1, CREAM); p.o(8, 7.5, 9, 4.5, "#3A2A22", 1.5); p.m(9.5, 8.5, 1, 1, "#9A7A68"); p.f(10, 11, 5, .5, CREAM);
    return { white: CREAM, hand: "#2B211E", leg: CREAM };
  },
  Lutung: (p) => {
    const k = "#34363F", s = "#9A9CA8";
    body(p, k, "#50535F"); for (const [x, y] of [[6, 1], [8.5, .5], [11.5, 0], [14.5, .5], [17, 1]]) p.f(x, y, 1.5, 3, k); p.om(2.5, 5, 3, 3.5, s); head(p, k);
    p.om(5.5, 4, 7, 5, s, 1.5); p.o(7.5, 7, 10, 4.5, s, 1.5); p.m(11, 8, 1, .5, INK); p.f(10, 9.5, 5, .5, INK); p.m(3.5, 9, 2, 1.5, "#6C6F7C");
    return { hand: "#1F2028", leg: "#1F2028" };
  },
  Kukang: (p) => {
    const c = "#C7A47C", k = "#6B4A34";
    body(p, c, CREAM); p.om(3, 2, 3, 3, c); head(p, c, 1.5, 10.5); p.f(11.5, 1.5, 2, 4, k); p.om(4.5, 3, 7, 7, k, 2); p.f(12, 5, 1, 4, CREAM); nose(p, "#3A2620", 8.5);
    return { big: true, white: "#F7D98A", hand: k, leg: c };
  },
  Walet: (p) => {
    const c = "#3A4A78";
    p.m(0, 12, 5, 1.5, c); p.m(0, 13, 3, 3, c); body(p, c, "#F0EEE6"); p.o(4, 1.5, 17, 10.5, c, 2.5); p.f(8, 2.5, 5, .5, "#6C80BD"); p.o(7, 8, 11, 4.5, "#C9593F", 1.5); p.o(9, 2, 7, 2, "#C9593F", .5); p.f(11, 7, 3, 1.5, INK);
    return { white: WHITE, hand: tone(c, -.3), leg: "#8E7A70" };
  },
  Belibis: (p) => {
    const c = "#A9713F";
    body(p, c, "#D9A66A"); p.o(4.5, 1, 16, 11, "#E0B988", 2.5); p.f(8, 1, 9, 2, "#5E3E26"); p.f(11, 1, 3, 4, "#5E3E26");
    p.o(8, 7, 9, 3, "#4A4F5E"); p.f(9, 7.5, 7, .5, "#7C8294"); p.m(4, 14, 2.5, .5, "#5E3E26"); p.m(4, 16, 2.5, .5, "#5E3E26");
    return { hand: "#5E3E26", leg: "#6E7486" };
  },
  "Ikan Koi": (p) => {
    const w = "#FBF6EE", r = "#EF5B34";
    p.om(.5, 5, 4, 5, "#FAD0C0"); p.f(10, 0, 5, 2, r); body(p, w, WHITE); p.o(4, 1.5, 17, 10.5, w, 2.5); p.o(9, 1.5, 8, 4, r, 1.5); p.f(5, 8.5, 2.5, 2, r); p.f(4, 14, 5, 3, r); p.f(16, 17, 5, 2.5, r);
    p.o(10, 8.5, 5, 2.5, "#F6A99A"); p.f(11, 9, 3, 1, "#8E3B3B"); p.m(8, 9.5, 1.5, .5, "#D9A24E");
    return { arm: "#FAD0C0", hand: r, leg: r };
  },
  Kumbang: (p) => {
    const r = "#E0413A", k = "#26232E";
    p.m(8, 0, .5, 3, k); p.m(6.5, 0, 1.5, 1, k); p.o(1.5, 2, 22, 18, r, 3); p.f(12, 2, 1, 18, k); p.om(2.5, 4.5, 2, 2.5, k, .5); p.om(7, 2.5, 2.5, 1.5, k, .5); p.om(5, 13.5, 3, 2.5, k, .5); p.om(8, 16.5, 3, 2.5, k, .5);
    p.o(5, 4, 15, 8, k, 2); p.m(6.5, 9, 1.5, .5, "#F2A0A8"); p.f(11, 9.5, 3, .5, "#F2A0A8");
    return { white: WHITE, arm: k, hand: k, leg: k };
  },
  Capung: (p) => {
    const c = "#3FB8A0";
    p.o(7, 11.5, 11, 8.5, c); for (const y of [13.5, 15.5, 17.5]) p.f(7, y, 11, .5, tone(c, -.3)); p.o(6, 3, 13, 9, c, 2); p.om(3, 1, 9, 8, "#D9503F", 2.5); p.om(4, 2, 2, 2, "#F2A08A", .5); p.f(10, 10, 5, .5, tone(c, -.45));
    return { white: "#FFE3D9", arm: tone(c, -.25), hand: tone(c, -.45), leg: tone(c, -.45), fx: "sayap" };
  },
  Kunang: (p) => {
    const k = "#3A3550";
    p.m(8, 0, .5, 3, k); p.m(7, 0, 1.5, .5, k); p.o(4, 11.5, 17, 8.5, k); p.o(4, 2, 17, 10, "#574E78", 2.5); p.f(8, 3, 4, .5, "#8A7EB8"); p.m(5.5, 8.5, 2, 1, "#E88FA0"); p.f(11, 9.5, 3, .5, "#2A2540");
    return { white: "#FFF6C2", arm: k, hand: k, leg: k, fx: "nyala" };
  },
};

// ---- Peliharaan ---------------------------------------------------------------

function cat(c, { belly = CREAM, ear = PINK, eye = "#2A1A14", white, muzzle = CREAM, tip, extra } = {}) {
  return (p) => {
    body(p, c, belly);
    p.m(4, .5, 1.5, 4, tip ?? c); p.m(5.5, 1, 1.5, 3, tip ?? c); p.m(7, 2, 1.5, 2, tip ?? c); p.m(5, 2, 1.5, 2, ear); head(p, c, 2.5, 9.5);
    extra?.(p);
    if (muzzle) p.o(9, 7.5, 7, 3.5, muzzle);
    p.f(11.5, 7.5, 2, 1, "#E07A8C"); p.f(12, 8.5, 1, 1, "#8E4A50"); p.m(10.5, 9.5, 1.5, .5, "#8E4A50");
    p.m(2.5, 8, 3, .5, "#FFFFFF"); p.m(2.5, 9.5, 3, .5, "#FFFFFF");
    return { eye, white, hand: belly, leg: c };
  };
}
function dog(c, { belly = CREAM, ear = tone(c, -.35), muzzle = CREAM, up, white, eye, extra } = {}) {
  return (p) => {
    body(p, c, belly); head(p, c, 1.5, 10.5);
    if (up) { p.om(4, 0, 4, 4, ear); } else p.om(2, 2, 4, 8, ear, 1.5);
    extra?.(p);
    p.o(8, 7, 9, 5, muzzle, 1.5); p.o(10.5, 6.5, 4, 2, INK, .5); p.f(12, 8.5, 1, 1, INK); p.m(10, 9.5, 2.5, .5, INK); p.f(12, 10, 2, 1.5, "#EE7F8E");
    p.f(5, 11.5, 15, 1, "#D9503F");
    return { eye, white, hand: belly, leg: c };
  };
}
function hamster(c, { belly = CREAM, cheek = PINK, extra } = {}) {
  return (p) => {
    body(p, c, belly); p.om(4, .5, 4, 4, c); p.om(5, 1.5, 2, 2, PINK, .5); p.o(3, 2, 19, 10.5, c, 2.5);
    extra?.(p);
    p.om(3.5, 7, 6.5, 5, belly, 1.5); p.o(8, 7.5, 9, 4.5, belly); p.om(4.5, 8.5, 2.5, 1.5, cheek, .5); p.f(11.5, 7.5, 2, 1, "#D9707C"); p.m(11, 9, 1, .5, "#8E4A50"); p.f(11.5, 9.5, 2, 1, WHITE);
    return { hand: PINK, leg: PINK };
  };
}
function bunny(c, { belly = CREAM, inner = PINK, extra } = {}) {
  return (p) => {
    body(p, c, belly); p.om(6, 0, 4, 6, c, 1); p.m(7.5, .5, 1.5, 4, inner); p.o(4, 3.5, 17, 8.5, c, 2);
    extra?.(p);
    p.o(8.5, 8, 8, 4, belly); p.f(11.5, 8, 2, 1, "#E07A8C"); p.f(11.5, 10, 2, 1.5, WHITE); p.m(5, 8.5, 2, 1, "#F7B8C0");
    return { hand: belly, leg: c };
  };
}
const dots = (list, c, w = 1, h = 1) => (p) => { for (const [x, y] of list) p.f(x, y, w, h, c); };

const PETS = {
  Mochi: cat("#FBF7F0", { belly: WHITE, muzzle: null, extra: (p) => p.om(5, 8.5, 2, 1, "#F7B8C0", .5) }),
  Kopi: dog("#7A5238", { belly: "#D9B48F", muzzle: "#D9B48F" }),
  Bubu: (p) => { // beruang
    const c = "#B98A5E";
    body(p, c, "#EBCFA6"); p.om(3, 0, 5, 5, c, 1.5); p.om(4.5, 1.5, 2, 2, "#EBCFA6", .5); head(p, c, 1.5, 10.5); p.o(8, 7, 9, 5, "#EBCFA6", 1.5); nose(p, INK, 7.5); p.f(4, 11.5, 17, 1.5, "#4F7FD9"); p.f(16, 13, 2.5, 3, "#4F7FD9");
    return { hand: tone(c, -.25), leg: c };
  },
  Oreo: cat("#2E2C36", { belly: WHITE, white: "#CFF08A", muzzle: WHITE, extra: (p) => { p.f(11.5, 2.5, 2, 5, WHITE); } }),
  Cimol: hamster("#F2D9A8"),
  Pudding: hamster("#F7D36A", { extra: (p) => { p.f(6, 2, 13, 2, "#A85A2A"); p.f(4.5, 3, 16, 1, "#A85A2A"); p.f(7, 4, 1.5, 1, "#A85A2A"); p.f(12, 4, 2, 1.5, "#A85A2A"); p.f(17, 4, 1.5, .5, "#A85A2A"); } }),
  Boba: cat("#C79A72", { belly: "#F2DEC2", muzzle: "#F2DEC2", tip: "#5A3A2A", extra: dots([[8, 3], [11, 3.5], [14.5, 3], [5, 4.5], [18.5, 4.5], [5, 14], [19, 15], [6, 17.5]], "#3A2620", 1.5, 1.5) }),
  Nugget: dog("#E8A94A", { belly: "#FBE6B8", muzzle: "#FBE6B8", ear: "#C9822E" }),
  Tempe: hamster("#D9C39A", { belly: "#F4EAD2", extra: dots([[7, 3], [10, 4], [13, 3], [16.5, 4], [18.5, 3], [5, 5]], "#8A6A45", 1.5, 1) }),
  Bakpao: hamster("#FCF8F2", { belly: WHITE, cheek: "#F5A0AE", extra: (p) => { p.f(11, 2, 3, 1, "#EFC3CB"); p.f(12, 1.5, 1, 2.5, "#EFC3CB"); } }),
  Cilok: dog("#E9DCC6", { belly: WHITE, muzzle: WHITE, up: true, ear: "#C9B08C" }),
  Donat: cat("#F29AC0", { belly: "#FBE3EE", muzzle: "#FBE3EE", extra: (p) => { for (const [x, y, c] of [[7.5, 3, "#F9E2AF"], [10, 4, "#89DCEB"], [13, 3, WHITE], [16, 4, "#A6E3A1"], [18, 5, "#F9E2AF"], [5.5, 5, "#89DCEB"], [5, 14, "#F9E2AF"], [19, 15, "#89DCEB"]]) p.f(x, y, 1.5, .5, c); } }),
  Kiwi: (p) => { // burung kiwi
    const c = "#8A6242";
    p.o(3.5, 9, 18, 11, c, 2.5); p.o(5, 1.5, 15, 10.5, "#A87A54", 2.5); for (const [x, y] of [[5, 13], [8, 15], [12, 13.5], [16, 15.5], [19, 13], [6, 17.5], [14, 17.5], [8, 3], [14, 2.5]]) p.f(x, y, .5, 1.5, tone(c, -.3));
    p.f(11, 7, 3, 2, "#EAD7B0"); p.f(11.5, 9, 2, 5, "#EAD7B0"); p.f(12, 14, 1, 1.5, "#C9B083"); p.f(16, 0, 1, 2, "#5E9E4E"); p.f(17, 0, 2, 1, "#7DC466");
    return { arm: c, hand: tone(c, -.2), leg: "#D9A24E" };
  },
  Momo: bunny("#FBF7F2", { belly: WHITE }),
  Ciko: dog("#F4EDE0", { belly: WHITE, muzzle: WHITE, ear: "#A8683A", extra: (p) => p.o(14, 3.5, 6, 6, "#A8683A", 1.5) }),
  Belang: cat("#FBF6EC", { belly: WHITE, muzzle: WHITE, extra: (p) => { p.o(4, 2.5, 7, 5, "#F0913F", 1.5); p.o(15, 2.5, 6, 6, "#3A3338", 1.5); p.f(4, 15, 4, 3, "#F0913F"); p.f(17, 13, 4, 3, "#3A3338"); } }),
  Manis: bunny("#F5B5C8", { belly: "#FDE6EE", inner: "#E8809C", extra: (p) => { p.f(16, 3, 1.5, 2.5, "#D9503F"); p.f(18.5, 3, 1.5, 2.5, "#D9503F"); p.f(17.5, 3.75, 1, 1, "#A8322A"); } }),
  Miko: cat("#EFE1C8", { belly: "#FBF3E3", muzzle: "#6B4A3A", tip: "#6B4A3A", eye: "#2E6FC0", white: "#BFE3FA", ear: "#8A6450", extra: (p) => p.o(6, 4.5, 13, 7, "#A88468", 2) }),
  Coklat: bunny("#6B432E", { belly: "#C99A72", inner: "#C98A78" }),
  Tuyul: (p) => {
    const s = "#CFE0D4";
    p.o(4, 12, 17, 8, s); p.f(4, 17, 17, 3, "#D9503F"); p.f(12, 15, 1, .5, "#8FA898"); p.m(2.5, 5.5, 2, 3, s); p.o(4, .5, 17, 11.5, s, 3); p.f(8, 1.5, 4, .5, WHITE); p.f(7, 2, 1, 1, WHITE); p.f(12, .5, 1, 1.5, "#4A5A52"); p.m(5.5, 8.5, 2, 1, "#F2A0A8");
    return { arm: s, hand: s, leg: s, mouth: "#8E3B3B" };
  },
  Pelangi: cat("#F28B82", { belly: WHITE, muzzle: WHITE, tip: "#F28B82", extra: (p) => { [["#F9B26A", 4], ["#F7E07A", 5], ["#9ADB8C", 6], ["#7FC4F2", 7.5], ["#B79AEE", 9.5]].forEach(([c, y]) => p.f(4, y, 17, y < 9 ? 1.5 : 1.5, c)); [["#F9B26A", 13], ["#F7E07A", 14.5], ["#9ADB8C", 16], ["#7FC4F2", 17.5]].forEach(([c, y]) => p.m(4, y, 4, 1.5, c)); } }),
  Cemong: cat("#B4B7C2", { belly: "#ECEDF2", muzzle: "#ECEDF2", extra: (p) => { p.o(14.5, 4, 5.5, 5, "#5A5D6B", 1.5); p.f(6, 3, 3, 1.5, "#5A5D6B"); p.f(8, 10.5, 3, 1, "#5A5D6B"); p.f(4, 14, 3, 2, "#5A5D6B"); } }),
  Gembul: hamster("#E59A52", { belly: "#FFF3DF", extra: (p) => { p.f(11.5, 2, 2, 5.5, "#FFF3DF"); } }),
  "Si Pus": cat("#F2A24E", { extra: (p) => { p.f(12, 2.5, 1, 2, "#C46F22"); p.m(9.5, 2.5, 1, 1.5, "#C46F22"); p.m(4, 6, 2, .5, "#C46F22"); p.m(4, 14, 2.5, 1, "#C46F22"); p.m(4, 17, 2.5, 1, "#C46F22"); } }),
  Molly: dog("#F6E7CF", { belly: WHITE, muzzle: WHITE, ear: "#D98A4A", extra: (p) => { p.m(5, 2, 4.5, 6, "#E8A562"); p.f(16, 0, 1.5, 2.5, "#EE7FA0"); p.f(18.5, 0, 1.5, 2.5, "#EE7FA0"); p.f(17.5, .75, 1, 1, "#C9567A"); } }),
  Bruno: dog("#4B4552", { belly: "#C98A52", muzzle: "#C98A52", up: true, ear: "#2E2A34", white: "#F4E9DC", extra: (p) => p.m(7, 3.5, 2.5, 1, "#C98A52") }),
  Luna: cat("#4A4A78", { belly: "#7C7CB0", muzzle: "#7C7CB0", white: "#F9E2AF", ear: "#8A8AC0", extra: (p) => { p.f(11.5, 2.5, 2.5, .5, "#F9E2AF"); p.f(11, 3, 1.5, 2, "#F9E2AF"); p.f(11.5, 5, 2.5, .5, "#F9E2AF"); } }),
  Simba: (p) => { // singa
    const c = "#F2B04E", n = "#A8522A";
    body(p, c, "#FBE3B0"); p.o(1.5, 0, 22, 13.5, n, 3); p.f(5, 0, 2, 1, tone(n, .2)); p.f(16, .5, 3, 1, tone(n, .2)); p.om(4.5, 2, 3, 3, c); p.o(5.5, 3, 14, 9, c, 2); p.o(8.5, 7.5, 8, 4, "#FBE3B0"); nose(p, "#7A3A2A", 7.5); p.m(10.5, 9.5, 1.5, .5, "#7A3A2A");
    return { hand: "#FBE3B0", leg: c };
  },
  Nala: (p) => { // singa betina
    const c = "#E8BE7A";
    body(p, c, "#FBEBC9"); p.om(3, .5, 5, 4.5, c, 1.5); p.om(4.5, 2, 2, 2, "#8A5A3A", .5); head(p, c); p.m(6, 9, 1, .5, "#B88848"); p.m(7, 10, 1, .5, "#B88848"); p.o(8.5, 7.5, 8, 4, "#FBEBC9"); nose(p, "#C9606C", 7.5); p.m(10.5, 9.5, 1.5, .5, "#8A5A3A"); p.f(16.5, 1, 3, 1, "#EE7FA0"); p.f(17.5, 0, 1, 3, "#EE7FA0"); p.f(17.5, 1, 1, 1, "#F9E2AF");
    return { hand: "#FBEBC9", leg: c };
  },
  Tobi: dog("#FAFAF7", { belly: WHITE, muzzle: WHITE, ear: "#2E2C36", extra: dots([[7, 2.5], [11, 3.5], [15, 2.5], [18, 5], [5, 13], [19, 14], [6, 17], [18, 17.5], [6.5, 9]], "#2E2C36", 1.5, 1.5) }),
};

// ---- Pahlawan super -------------------------------------------------------------
// Semuanya karakter orisinal: temanya benda dan alam, namanya bikinan sendiri.

const GOLD = "#F2B632", STEEL = "#B4BDCC", NIGHT = "#1B1D2B";
// Kostum: jubah di belakang lengan, badan, sabuk dengan kepalanya, dan kerah.
function suit(p, c, { cape, belt, buckle = GOLD, collar } = {}) {
  if (cape) { p.m(2.5, 12, 3, 8, cape); p.m(1, 15.5, 3, 4.5, cape); }
  p.o(4, 11.5, 17, 8.5, c);
  if (belt) { p.f(4, 17, 17, 1.5, belt); p.f(11, 16.5, 3, 2.5, buckle); }
  if (collar) p.f(7, 11.5, 11, 1, collar);
}

const HEROES = {
  Lampion: (p) => { // kepala lampion kertas yang menyala
    const r = "#E5533D", d = tone(r, -.25);
    suit(p, "#27336B", { cape: GOLD, belt: GOLD, buckle: r });
    p.o(3, 1, 19, 11, r, 3); for (const x of [6, 9, 15.5, 18.5]) p.f(x, 1.5, .5, 10, d);
    p.o(5, 4, 15, 5.5, "#FFDF94", 2); p.f(8, 0, 9, 1.5, GOLD); p.f(9, 11.5, 7, 1, GOLD); p.f(12, 12.5, 1, 3, r); p.f(11, 10, 3, .5, d);
    return { arm: "#27336B", hand: GOLD, leg: "#1D2650" };
  },
  Ombak: (p) => { // rambutnya ombak yang lagi pecah
    const b = "#1E86C8", w = "#E9FBFF", s = SKIN[2];
    suit(p, "#F58A5E", { belt: b, buckle: w }); p.f(6, 13.5, 2, 1, w); p.f(8, 14.5, 2, 1, w); p.f(10, 13.5, 2, 1, w);
    p.o(5, 2.5, 15, 9.5, s, 1.5); p.o(3, 1, 19, 4, b, 1.5); p.o(16, 0, 8.5, 7, b, 2.5); p.o(18, 2, 4, 3.5, w, 1.5); p.o(18, 3, 2.5, 2, b, .5);
    p.f(5, 0.5, 11, 1, w); p.f(3, 1.5, 3, 1, w); p.f(5, 5, 15, 3.5, "#134E86"); p.m(3.5, 4.5, 1.5, 3, b);
    return { white: WHITE, arm: "#F58A5E", hand: "#134E86", leg: "#134E86", mouth: "#8E3B3B" };
  },
  Karang: (p) => { // mahkota terumbu karang
    const k = "#FF7DA0", c = "#38BFAE";
    suit(p, "#6D45A8", { belt: k, buckle: WHITE }); for (const x of [6, 8, 10, 12]) p.f(x, 12.5, 1, 1, WHITE);
    p.m(5, 0, 1.5, 4, k); p.m(2.5, 1, 1, 2.5, k); p.m(2.5, 2.5, 3, 1, k); p.m(8, 1, 1.5, 3, k); p.f(12, 0, 1, 3, k); p.f(10.5, 1, 4, .5, k);
    p.o(4, 3, 17, 9, c, 2); p.om(2.5, 6, 2, 3, "#2A9789", .5); p.m(6, 3.5, 1.5, 1, "#8FEBD9"); p.m(5.5, 9, 2, 1, k); p.f(10.5, 9.5, 4, .5, "#1D6B62");
    return { white: "#EFFFFB", eye: "#1D3F5E", arm: "#6D45A8", hand: c, leg: "#4E2F80" };
  },
  "Nyi Kaktus": (p) => { // berduri, berbunga, bajunya pot tanah liat
    const g = "#55A85C", d = tone(g, -.25), pot = "#CF6B3F";
    p.o(4.5, 12, 16, 8, pot, 1); p.f(3.5, 11.5, 18, 2, tone(pot, .2)); for (let x = 5; x < 15; x += 3) p.f(x, 15.5, 1.5, 1, "#F4D9A0");
    p.om(.5, 3.5, 2.5, 4.5, g); p.m(2, 6.5, 3, 1.5, g); p.o(4, 1.5, 17, 10.5, g, 3); for (const x of [6, 12, 18]) p.f(x, 2.5, .5, 8.5, d);
    for (const [x, y] of [[9, 3], [15, 3], [5, 8.5], [9.5, 10], [15, 10], [19.5, 8.5]]) p.f(x, y, .5, 1, CREAM);
    p.f(10, 0, 5, 2, "#FF6FA6"); p.f(11.5, 0, 2, 1.5, "#FFE07A"); p.f(11, 9, 3, 1, "#C8324F");
    return { arm: g, hand: d, leg: d };
  },
  Meteor: (p) => { // batu angkasa dengan retakan menyala
    const v = "#5A5288", d = "#3E3863", c = "#62F2E4";
    suit(p, "#262442", { belt: c, buckle: WHITE });
    p.f(16, 0, 6, 2, "#FF7B3D"); p.f(18.5, 1, 6, 2.5, "#FFB347"); p.f(20, 3, 4, 2, "#FF7B3D"); p.f(20, 1.5, 3, 1, "#FFF0B0");
    p.o(4, 2, 17, 10, v, 2); p.o(5, 2.5, 3.5, 1.5, d, .5); p.o(16.5, 9, 3, 2, d, .5); p.f(13.5, 2.5, 2, 1, d);
    p.f(10.5, 2, .5, 3, c); p.f(11, 4.5, 2.5, .5, c); p.f(13, 5, .5, 2, c); p.f(5, 9.5, 3, .5, c); p.f(7.5, 10, .5, 2, c); p.f(11, 9.5, 3, .5, d);
    return { white: "#D9FFFA", eye: "#1C1A33", arm: d, hand: c, leg: d };
  },
  Beliung: (p) => { // angin puting beliung
    const a = "#CDEFE6", b = "#8ACBC0", d = "#5FA69C";
    suit(p, "#3A5876", { belt: "#FF8E42", buckle: a });
    p.o(6.5, 9, 12, 3, b); p.o(4.5, 6, 16, 4, a, 1.5); p.o(3, 3, 19, 4, b, 1.5); p.o(1, 0, 23, 4, a, 1.5);
    p.f(4, 1.5, 9, .5, d); p.f(16, 2, 5, .5, d); p.f(11, 4.5, 8, .5, d); p.f(10, 8.5, 5, .5, d); p.f(8, 10.5, 6, .5, d);
    p.f(5.5, 11.5, 14, 1.5, "#FF8E42"); p.f(20.5, 10.5, 4, 1.5, "#FF8E42"); p.f(22, 9.5, 3, 1, "#FF8E42");
    return { arm: "#3A5876", hand: a, leg: "#2C4560" };
  },
  Gerhana: (p) => { // penjahat: matahari yang ketutup bulan
    const k = "#171426", y = "#FFC24A";
    suit(p, "#41245C", { cape: "#A33349", belt: y, buckle: k });
    p.f(11.5, 0, 2, 13, y); p.o(2, .5, 21, 12, "#FF8038", 4); p.o(3, 1, 19, 11, y, 3.5); p.o(4.5, 1.5, 16, 10.5, k, 3);
    p.f(17, 1.5, 2, 2, WHITE); p.f(16, 2, 4, 1, WHITE); p.m(6, 4, 3, .5, "#A33349"); p.f(10, 9.5, 5, .5, y);
    return { white: "#FFE7A8", eye: "#A33349", arm: "#41245C", hand: k, leg: k };
  },
  Colokan: (p) => { // penjahat: colokan listrik
    const y = "#F5CB3B", k = "#2C2F3D";
    suit(p, k, { belt: y, buckle: STEEL }); p.o(6, 13, 6, 3, CREAM, 1); p.f(7.5, 14, 1, 1, k); p.f(9.5, 14, 1, 1, k);
    p.m(6.5, 0, 2.5, 4, STEEL); p.m(6.5, 0, .5, 4, WHITE); p.m(7.5, 1, 1, 1, k);
    p.o(3.5, 3, 18, 9, y, 1.5); p.f(4.5, 3, 16, 1, tone(y, -.25)); for (const x of [10, 12, 14]) p.f(x, 9.5, 1, 1.5, k); p.m(3.5, 6, .5, 3, tone(y, -.25)); p.m(5.5, 4.5, 4, .5, k);
    return { arm: k, hand: y, leg: "#1E202B" };
  },
  Kecubung: (p) => { // mahkota batu kecubung
    const a = "#8A48D0", b = "#B988F2", d = "#6630A3", s = "#F3D9EC";
    suit(p, "#2BA585", { cape: d, belt: b, buckle: a }); p.o(7, 13, 3, 3, b, 1);
    p.m(2.5, 3, 2, 7, d); p.m(5, 1, 2.5, 4, a); p.m(8, .5, 2.5, 4, d); p.f(11, 0, 3, 5, a); p.f(11.5, 0, 1, 4, b); p.m(5.5, 1.5, .5, 3, b); p.m(3, 4, .5, 4, b);
    p.o(5, 3.5, 15, 8.5, s, 1.5); p.f(5, 3.5, 15, 1, d); p.f(11.5, 3.5, 2, 1.5, "#4DF0C0"); p.m(5.5, 8.5, 2, 1, "#EFA3C6");
    return { eye: "#43206E", arm: "#2BA585", hand: s, leg: d, mouth: "#A8446F" };
  },
  Glitch: (p) => { // gambarnya geser dan ada piksel yang hilang
    const k = "#262A3B", m = "#FF3F78", c = "#2FDCE8", g = "#B9FF66";
    suit(p, "#4A5070", { belt: k, buckle: g }); p.f(6, 13, 3, 1.5, m); p.f(9, 14.5, 3, 1, c); p.f(5, 19, 4, 1, c);
    p.f(3, 2, 17, 9.5, m); p.f(5, 2.5, 17, 9.5, c); p.f(4, 2, 17, 10, k);
    p.f(1.5, 3, 5, 1, m); p.f(18, 9, 6, 1, c); p.f(9, .5, 4, 1, c); p.f(14, 1, 3, 1, m); p.f(2, 9.5, 2, 1, c); p.f(18.5, 2, 2.5, 1.5, null); p.f(4, 10.5, 2, 1.5, null);
    p.f(10, 9.5, 2, 1, g); p.f(12.5, 9.5, 1, 1, g); p.f(14, 9.5, 1, 1, g); p.f(8, 3, 6, .5, "#4A5070");
    return { white: g, eye: k, arm: k, hand: c, leg: m };
  },
  "Teko Blirik": (p) => { // penjahat berkumis: teko enamel hijau bintik putih
    const g = "#3E9470", k = "#2B2A33";
    suit(p, "#8E3040", { cape: "#EBDDBF", belt: k });
    p.f(.5, 3, 3, 1.5, g); p.f(1.5, 4, 2.5, 4.5, g); p.o(20, 3, 4.5, 7, k, 1); p.f(21, 4.5, 2, 4, null);
    p.o(4, 2.5, 17, 9.5, g, 2); p.f(6.5, 1.5, 12, 1.5, tone(g, -.25)); p.o(11, 0, 3, 2, k, .5);
    for (const [x, y] of [[6, 3.5], [10, 4], [14.5, 3.5], [19, 4.5], [5, 6.5], [12.5, 6], [19.5, 8], [5.5, 10], [18, 10.5]]) p.f(x, y, .5, .5, WHITE);
    p.m(8, 8.5, 4.5, 1, k); p.m(7, 8, 1.5, 1, k); p.f(11.5, 10, 2, .5, "#1F5A43");
    return { white: WHITE, arm: "#8E3040", hand: WHITE, leg: k };
  },
  Layang: (p) => { // layang-layang di belakang kepala, ekornya di bahu
    const a = "#FF5F8A", b = "#FFC53A", s = SKIN[1];
    suit(p, "#2F80D8", { belt: b, buckle: a });
    for (const [y, w, h] of [[0, 2.5, 1], [1, 5.5, 1], [2, 8.5, 1.5], [3.5, 11, 1.5], [5, 12.5, 1.5]]) { p.f(12.5 - w, y, w, h, a); p.f(12.5, y, w, h, b); }
    for (const [y, w, h] of [[6.5, 11.5, 1.5], [8, 9.5, 1.5], [9.5, 7.5, 1.5]]) { p.f(12.5 - w, y, w, h, b); p.f(12.5, y, w, h, a); }
    p.f(12, 0, 1, 4, "#8A4B2F"); p.o(5.5, 3.5, 14, 8.5, s, 1.5); p.f(5.5, 3.5, 14, 1, "#33263A"); p.f(5.5, 5, 14, 3.5, "#2F80D8");
    p.f(21.5, 11, 1.5, 1.5, b); p.f(23, 12.5, 1.5, 1.5, a); p.f(5.5, 13, 3, 1.5, b); p.f(8.5, 13, 3, 1.5, a);
    return { white: WHITE, arm: "#2F80D8", hand: a, leg: "#1F5CA3", mouth: "#8E3B3B" };
  },
  "Madam Payung": (p) => { // penjahat: payung lebar di atas kepala
    const u = "#7D2E68", d = tone(u, -.3), l = "#B8D94A", h = "#2E1B38", s = SKIN[0];
    suit(p, h, { cape: l, belt: u }); for (const x of [8, 10, 12, 14]) p.f(x, 12.5, 1, 1, WHITE);
    p.om(3.5, 5, 3, 7, h); p.o(5, 4, 15, 8, s, 1.5);
    p.o(6, .5, 13, 2.5, u); p.o(2.5, 1.5, 20, 2.5, u); p.f(.5, 2.5, 24, 1.5, u); p.f(12, 0, 1, 1, GOLD);
    p.f(10.5, 1, 4, 3, l); p.f(11, .5, 3, 1, l); p.m(3.5, 2.5, 3, 1.5, l); p.m(5, 1.5, 2.5, 1, l);
    for (const x of [.5, 6.5, 14.5, 20.5]) p.f(x, 4, 4, .5, d); p.f(10.5, 4, 4, .5, d);
    p.f(17, 9, 1, .5, h); p.f(11, 9, 3, 1, "#D12F56");
    return { arm: h, hand: l, leg: h };
  },
  Rantang: (p) => { // robot rantang susun
    const s = "#CBD3E0", d = "#8290A8", v = "#1D2536";
    suit(p, d, { belt: "#FF7A45", buckle: s }); p.o(6, 13, 5, 3, v, .5); p.f(7, 14, 1, 1, "#7CF29C"); p.f(9, 14, 1, 1, "#FFC53A");
    p.f(5, 0, 15, 1, "#FF7A45"); p.m(2.5, .5, 1, 11, "#5C6880"); p.m(3, .5, 3, .5, "#5C6880");
    for (const y of [1.5, 5, 8.5]) { p.o(4, y, 17, 3.5, s, .5); p.f(4, y + 3, 17, .5, d); p.f(6, y + .5, 4, .5, WHITE); }
    p.f(5, 5, 15, 3, v); p.m(2.5, 7.5, 1.5, 1.5, "#FF7A45"); for (const x of [9.5, 11, 12.5, 14]) p.f(x, 9.5, 1, 1, v);
    return { white: "#7CF29C", eye: "#12442A", arm: s, hand: "#FF7A45", leg: "#5C6880" };
  },
  "Kang Radio": (p) => { // kepalanya radio, matanya pengeras suara
    const t = "#2C9C93", k = "#1E2433", c = "#F6E6C2";
    suit(p, c, { belt: "#D9553A", buckle: k }); p.f(12, 12.5, 1, 4, "#D9CBA5"); p.m(6, 13.5, 1.5, .5, "#D9553A");
    p.f(18.5, 0, .5, 3, STEEL); p.f(18, 0, 1.5, 1, "#D9553A"); p.f(6, 1, 9, .5, STEEL); p.f(6, 1, .5, 2, STEEL); p.f(14.5, 1, .5, 2, STEEL);
    p.o(2.5, 2.5, 20, 9.5, t, 1); p.om(4.5, 3.5, 7, 6, c, 1); p.m(5, 4, 6, 5, k); p.f(5, 10.5, 15, .5, c); p.f(14, 10, 1, 1.5, "#D9553A");
    return { white: "#FFE9A8", eye: k, arm: c, hand: t, leg: k };
  },
  Gunungan: (p) => { // mahkota gunungan emas
    const m = "#8A2335", y = "#E9B03C", s = SKIN[2];
    suit(p, m, { cape: "#1F4F4A", belt: y, buckle: "#4DC9A8" }); p.om(1.5, 11, 4.5, 1.5, y, .5); p.o(7, 12.5, 4, 3, y, 1);
    p.f(12, 0, 1, 1, y); p.o(10, .5, 5, 2, y, .5); p.o(7, 1.5, 11, 3, y); p.o(3.5, 3, 18, 9, y, 2);
    p.o(8.5, 2.5, 8, 2, m, .5); p.f(12, 1.5, 1, 2, "#4DC9A8"); p.m(4.5, 5, 1, 5, m); p.o(6, 4.5, 13, 7.5, s, 1.5); p.f(6, 4, 13, 1, tone(y, -.25));
    return { arm: s, hand: y, leg: "#1F4F4A", mouth: "#8E3B3B" };
  },
  Satelit: (p) => { // sayapnya panel surya, topinya piringan antena
    const w = "#EEF2F8", b = "#2F62D9", o = "#FF8A33";
    suit(p, w, { belt: o, buckle: b }); p.f(6, 13, 5, 1, o); p.f(6, 14.5, 3, .5, b);
    p.m(3, 7, 2, 1, STEEL); p.m(0, 4, 3.5, 7, b); p.m(1.5, 4, .5, 7, "#8FB2FF"); p.m(0, 7, 3.5, .5, "#8FB2FF");
    p.o(8, 0, 9, 1.5, STEEL, .5); p.o(9.5, 1, 6, 1.5, "#8894A8", .5); p.f(12, 2, 1, 1.5, STEEL); p.f(12, 0, 1, 1, "#FF4D4D");
    p.o(4.5, 3, 16, 9, w, 2); p.o(5.5, 4, 14, 6, "#15233F", 1.5); p.f(12, 10.5, 1, .5, o);
    return { white: "#A8E6FF", eye: "#15233F", arm: w, hand: o, leg: STEEL };
  },
  "Tembok Api": (p) => { // firewall: tembok bata dengan api di atasnya
    const r = "#B54A34", l = "#E8C9A8", k = "#363A4C";
    suit(p, k, { belt: "#FF9A2E", buckle: l });
    p.f(5, 1.5, 15, 2.5, "#FF6A2B"); p.m(4.5, 1, 1.5, 3, "#FF6A2B"); p.m(8, 0, 2, 3, "#FF6A2B"); p.f(11.5, .5, 2, 3, "#FF6A2B"); p.m(6.5, 2, 1.5, 1.5, "#FFD24A"); p.f(10.5, 2, 4, 1.5, "#FFD24A");
    p.f(4, 3.5, 17, 8.5, r); for (const y of [5, 8.5, 10]) p.f(4, y, 17, .5, l);
    p.f(8, 3.5, .5, 1.5, l); p.f(16.5, 3.5, .5, 1.5, l); p.f(12, 5, .5, 3.5, l); p.f(8, 9, .5, 1, l); p.f(16.5, 9, .5, 1, l); p.f(12, 10.5, .5, 1.5, l);
    return { white: "#FFF1C9", arm: r, hand: "#FF9A2E", leg: k };
  },
  Tinta: (p) => { // penjahat: botol tinta yang bocor
    const k = "#1F2A78", g = "#CBE8F5", t = "#E8609C", c = "#C98B54";
    suit(p, "#2B2F45", { cape: t, belt: k, buckle: g }); p.f(6, 12, 1.5, 4, k); p.f(8.5, 12, 1.5, 2.5, k); p.f(11, 12, 1, 3.5, k); p.f(6, 16.5, 1, .5, k);
    p.o(8, 0, 9, 2.5, c, .5); p.f(8, 1.5, 9, .5, tone(c, -.3)); p.f(7, 2, 11, 1.5, g); p.o(3.5, 3, 18, 9, g, 1.5);
    p.o(4.5, 4.5, 16, 7, k, 1); p.f(5, 4.5, 4, .5, g); p.f(13, 4.5, 4, .5, g); p.f(4, 4.5, .5, 5, WHITE); p.f(9.5, 9.5, 6, .5, t); p.f(15, 9, 1, .5, t);
    return { white: WHITE, eye: k, arm: "#2B2F45", hand: k, leg: "#1B1D2B" };
  },
  Gembok: (p) => { // penjaga pintu: gembok kuningan
    const y = "#DDA233", d = tone(y, -.28), k = "#33384C";
    suit(p, k, { cape: "#2E8060", belt: STEEL, buckle: y });
    p.o(6, 0, 13, 6, STEEL, 2); p.f(6.5, 1.5, .5, 3, WHITE); p.o(8.5, 1.5, 8, 5, null, 1);
    p.o(3.5, 4, 18, 8, y, 1); p.f(4.5, 4, 16, .5, tone(y, .45)); p.f(4, 11, 17, 1, d); p.m(4.5, 5, .5, .5, d); p.m(4.5, 10, .5, .5, d);
    p.o(11.5, 6, 2, 2, NIGHT, .5); p.f(12, 7.5, 1, 2.5, NIGHT); p.m(6, 4.5, 3.5, .5, d);
    return { arm: k, hand: y, leg: NIGHT };
  },
};

// ---- Dari nama ke karakter ----------------------------------------------------

export const GROUPS = [
  { id: "binatang", label: "Binatang", names: Object.keys(BEASTS) },
  { id: "orang", label: "Orang", names: Object.keys(PEOPLE) },
  { id: "peliharaan", label: "Peliharaan", names: Object.keys(PETS) },
  { id: "pahlawan", label: "Pahlawan super", names: Object.keys(HEROES) },
];

// Kata umum yang dikenali juga di nama bikinan sendiri ("Kucing Oren", "Pak Singa").
const ALIAS = { kucing: "Si Pus", pus: "Si Pus", anjing: "Nugget", guguk: "Nugget", kelinci: "Momo", hamster: "Gembul", beruang: "Bubu", singa: "Simba", macan: "Harimau", koi: "Ikan Koi", ikan: "Ikan Koi",
  kura: "Penyu", monyet: "Lutung", lumba: "Pesut", bebek: "Belibis", burung: "Walet", kunang: "Kunang", kadal: "Komodo", sapi: "Banteng", kerbau: "Anoa", kijang: "Rusa", kepik: "Kumbang" };

const KNOWN = new Map(GROUPS.flatMap((g) => g.names).map((n) => [n.toLowerCase(), n]));
const STYLE_IDS = Object.keys(STYLES).filter((s) => !["peci", "blangkon", "udeng", "hijab"].includes(s));
const TOP_COLORS = ["#4F7FD9", "#D9607F", "#45A89C", "#E0893B", "#7C5CC4", "#5E9E6E", "#D9503F", "#3FA7C9", "#F0B94A", "#46508C"];
const PLAIN_HAIR = ["hitam", "tua", "coklat", "hitam", "merah", "pirang"];

const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return (h ^ (h >>> 13)) >>> 0; };

// Nama yang gak dikenal: orang yang dirakit dari namanya, jadi tetap sama tiap kali dibuka.
function stranger(name) {
  let h = hash(name);
  const pick = (list) => { const v = list[h % list.length]; h = hash(`${h}`); return v; };
  return [pick(STYLE_IDS), pick(PLAIN_HAIR), pick([0, 1, 2, 3, 4]), pick(TOP_COLORS), pick(Object.keys(TOPS).filter((t) => t !== "sarung")), pick(["#F38BA8", "#F9E2AF", "#89B4FA", "#A6E3A1"]), ...pick([[], [], ["kacamata"], ["headset"], []])];
}

// Karakter yang dipakai sebuah nama: "Rusa 2" = Rusa, "kucing oren" = Si Pus; null = dirakit sendiri.
export function castName(name) {
  const plain = String(name ?? "").trim().toLowerCase().replace(/\s+\d+$/, "");
  if (KNOWN.has(plain)) return KNOWN.get(plain);
  for (const w of plain.split(/[^\p{L}]+/u)) { const hit = KNOWN.get(w) ?? ALIAS[w]; if (hit) return hit; }
  return null;
}

const made = new Map();
// { art, eye, arm, hand, leg, ... } buat duck.js, atau null kalau gak ada namanya.
export function castOf(name) {
  const plain = String(name ?? "").trim().toLowerCase();
  if (!plain) return null;
  const known = castName(plain), key = known ?? `?${plain}`;
  let look = made.get(key);
  if (look) return look;
  if (!known || PEOPLE[known]) look = person(PEOPLE[known] ?? stranger(plain));
  else {
    const p = painter(), own = (BEASTS[known] ?? PETS[known] ?? HEROES[known])(p);
    const art = arts(p.g), skin = p.g[26][8] ?? CREAM; // warna badan di bahu kiri
    look = { ...art, ...own, eye: own.eye ?? INK, arm: own.arm ?? skin, hand: own.hand ?? skin, leg: own.leg ?? skin };
  }
  if (made.size > 400) made.clear(); // nama yang terus diganti-ganti gak numpuk
  made.set(key, look);
  return look;
}

// Herdr menghentikan gambar yang lebih dari kira-kira 50 ms, dan satu karakter baru butuh beberapa ms. Jadi kantor dan galeri
// cuma memesan yang belum ada (castSoon: null dulu), lalu dibuat di timer lewat castQueue, di luar waktu gambar.
const queue = new Set();
export function castSoon(name) {
  const plain = String(name ?? "").trim().toLowerCase();
  if (!plain) return null;
  const look = made.get(castName(plain) ?? `?${plain}`);
  if (!look) queue.add(plain);
  return look ?? null;
}
// Membuat pesanan selama `ms`. true = ada yang baru, gambar ulang.
export function castQueue(ms) {
  const end = Date.now() + ms;
  let any = false;
  for (const n of queue) {
    queue.delete(n);
    castOf(n);
    any = true;
    if (Date.now() >= end) break;
  }
  return any;
}
