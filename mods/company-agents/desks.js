// Tata letak meja di lantai kantor. Cuma hitungan (tanpa herdr dan gpui), jadi bisa dites: tests/js/desks.test.js.
// Aturannya satu: dua meja gak pernah bertumpuk, termasuk kursinya, label di bawahnya, dan meja yang digeser sendiri.

const SCALES = [1, 0.9, 0.8, 0.7], SMALL = [0.6, 0.5, 0.42];
const PET = 46;       // tinggi karakter di skala 1
const HEAD = 17;      // sandaran kursi yang menonjol di atas meja
const SEAT = 28;      // meja dan kaki kursi di bawah karakter
const GAP = 4;        // jarak minimal antar meja
// Tinggi tiap baris label di bawah meja (ukuran huruf x 1,618, plus marginnya).
const LINES = { name: 21, job: 18, topic: 16, model: 18 };
const VITALS = 10;
export const RUG_LABEL = 14; // papan nama karpet, di atas sandaran kursi

// Ukuran meja: yang paling besar yang masih muat semua. Kalau sempit, judul sesi lalu model disembunyikan dulu (dua-duanya
// tetap ada di tooltip) sebelum mejanya dibikin kecil sekali.
// `top` dan `bottom` = batas lantai yang boleh dipakai; `show` = label yang dibutuhkan; `widthOf` = lebar karakter dari tingginya.
export function planDesks({ width, top, bottom, count, show, widthOf }) {
  const plan = (sc, hide) => {
    const kk = (v) => Math.round(v * sc);
    const P = kk(PET), petW = widthOf(P), cellW = Math.max(petW + kk(24), 76), head = kk(HEAD);
    const lines = { job: Boolean(show.job), topic: Boolean(show.topic), model: Boolean(show.model) };
    for (const h of hide) lines[h] = false;
    const vitals = Boolean(show.vitals) && cellW >= 90;
    const cellH = head + P + kk(SEAT) + LINES.name + ["job", "topic", "model"].reduce((n, k) => n + (lines[k] ? LINES[k] : 0), 0) + (vitals ? VITALS : 0) + GAP;
    return { sc, PET: P, petW, cellW, cellH, head, lines, vitals,
      cols: Math.max(1, Math.floor((width - 8) / cellW)), rows: Math.max(1, Math.floor((bottom - top) / cellH)) };
  };
  const tries = [
    ...[[], ["topic"], ["topic", "model"]].flatMap((hide) => SCALES.map((sc) => [sc, hide])),
    ...SMALL.flatMap((sc) => [[], ["topic"], ["topic", "model"], ["topic", "model", "job"]].map((hide) => [sc, hide])),
  ];
  let last = null;
  for (const [sc, hide] of tries) {
    last = plan(sc, hide);
    if (last.cols * last.rows >= count) break;
  }
  const n = Math.min(count, last.cols * last.rows);
  const cols = Math.min(last.cols, Math.max(2, Math.ceil(n / last.rows))), rows = Math.max(1, Math.ceil(n / cols));
  return { ...last, width, top, bottom, seats: n, hidden: count - n, colsUsed: cols, rowsUsed: rows };
}

// Dua meja bertumpuk? `a` dan `b` = { left, top } pojok kiri atas karakternya.
const hits = (p, a, b) => Math.abs(a.left - b.left) < p.cellW - 4 && Math.abs(a.top - b.top) < p.cellH - GAP;

// Hasilnya { places: Map(id -> { left, top, seat }), gap: sisa jarak antar baris, labelW: lebar label }. `order` = urutan duduk; `saved` = meja yang pernah digeser,
// [id, [x, y]] (pecahan dari lebar dan tinggi panel), dari yang terlama ke yang terbaru.
// Meja yang digeser tetap di tempatnya (seat: null) selama semua meja lain masih kebagian kursi. Kalau gak, yang digeser
// pindah ke kursi terdekat, dan pemilik kursi itu dapat kursi yang kosong (jadi tukar tempat).
export function placeDesks(p, { order, saved = [], height }) {
  const { width, colsUsed, rowsUsed, petW, head, cellH } = p;
  const first = p.top + head, room = Math.max(0, p.bottom - p.top - cellH);
  // Kolom ganjil diturunkan sedikit, cuma kalau barisnya tetap gak saling masuk (karpet satu baris gak memotong label baris di atasnya).
  const stagger = rowsUsed === 2 && (room / (rowsUsed - 1 + 0.12)) * (1 - 0.12) >= cellH ? 0.12 : 0;
  const pitch = rowsUsed > 1 ? room / (rowsUsed - 1 + stagger) : 0;
  const seats = Array.from({ length: colsUsed * rowsUsed }, (_, i) => ({
    left: ((i % colsUsed) + 0.5) * (width / colsUsed) - petW / 2,
    top: first + (Math.floor(i / colsUsed) + ((i % colsUsed) % 2) * stagger) * pitch,
  }));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
  const spot = new Map();
  for (const [id, at] of saved) {
    if (!order.includes(id) || !Array.isArray(at) || !at.every(Number.isFinite) || at.length !== 2) continue;
    spot.set(id, { left: clamp(at[0] * width, Math.round(10 * p.sc), width - petW - Math.round(12 * p.sc)), top: clamp(at[1] * height, first, p.bottom - cellH + head) });
  }
  const moved = [...spot.keys()].reverse(); // yang terakhir digeser didahulukan
  const out = new Map();
  for (let k = moved.length; k >= 0; k--) {
    const free = moved.slice(0, k);
    if (free.some((a, i) => free.slice(i + 1).some((b) => hits(p, spot.get(a), spot.get(b))))) continue;
    const open = new Set(seats.keys());
    for (const i of seats.keys()) if (free.some((id) => hits(p, spot.get(id), seats[i]))) open.delete(i);
    if (open.size < order.length - k) continue; // k = 0 selalu cukup: kursinya minimal sebanyak mejanya
    const sit = (id, i) => { open.delete(i); out.set(id, { ...seats[i], seat: i }); };
    for (const id of free) out.set(id, { ...spot.get(id), seat: null });
    const far = (id, i) => Math.hypot(seats[i].left - spot.get(id).left, seats[i].top - spot.get(id).top);
    for (const id of moved.slice(k)) sit(id, [...open].reduce((best, i) => (far(id, i) < far(id, best) ? i : best)));
    const rest = order.filter((id) => !out.has(id));
    for (const id of rest) if (open.has(order.indexOf(id))) sit(id, order.indexOf(id));
    for (const id of rest) if (!out.has(id)) sit(id, [...open][0]);
    break;
  }
  return { places: out, gap: rowsUsed > 1 ? pitch * (1 - stagger) - cellH : 0, labelW: Math.max(p.cellW - 4, [...out.values()].some((d) => d.seat === null) ? 0 : Math.floor(width / colsUsed) - 6) };
}

// Ke mana staf yang istirahat boleh melangkah: { dx, dy } dari kursinya, atau null kalau di sekitarnya gak ada lantai kosong
// (dulu dia berdiri di atas meja sebelah).
export function stepOut(p, { places, labelW }, id) {
  const me = places.get(id);
  if (!me) return null;
  const kk = (v) => Math.round(v * p.sc), side = me.left + p.petW / 2 < p.width / 2 ? 1 : -1;
  const dx = p.petW + kk(30), dy = Math.round(p.PET * 0.42), boxW = Math.max(p.cellW, labelW);
  const fits = ({ dx, dy }) => {
    const x = me.left + dx, y = me.top + dy;
    if (x < 2 || x + p.petW > p.width - 2 || y + p.PET > p.bottom) return false;
    return [...places].every(([other, d]) => {
      if (other === id) return true;
      const ox = d.left + p.petW / 2 - boxW / 2, oy = d.top - p.head;
      return x + p.petW <= ox || x >= ox + boxW || y + p.PET <= oy || y >= oy + p.cellH;
    });
  };
  return [{ dx: side * dx, dy }, { dx: -side * dx, dy }, { dx: 0, dy: p.cellH - p.head }].find(fits) ?? null;
}

// Karpet buat dua meja atau lebih yang bersebelahan di satu baris dan satu proyek: [{ ids, folder }].
// Meja yang digeser bebas gak ikut.
export function rugGroups(p, { places }, folderOf) {
  const at = new Map([...places].filter(([, d]) => d.seat !== null).map(([id, d]) => [d.seat, id]));
  const out = [];
  for (let i = 0; i < p.colsUsed * p.rowsUsed;) {
    const folder = at.has(i) ? folderOf(at.get(i)) : null, row = Math.floor(i / p.colsUsed), ids = [at.get(i)];
    let j = i + 1;
    while (folder && Math.floor(j / p.colsUsed) === row && at.has(j) && folderOf(at.get(j)) === folder) ids.push(at.get(j++));
    if (ids.length > 1) out.push({ ids, folder });
    i = j;
  }
  return out;
}
