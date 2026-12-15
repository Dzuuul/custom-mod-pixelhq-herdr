// Tes tata letak meja kantor (company-agents/desks.js): dua meja gak boleh bertumpuk, dalam keadaan apa pun. Jalankan: sh tests/run-js.sh
import { planDesks, placeDesks, stepOut, rugGroups } from "./desks.js";

let failed = 0, passed = 0;
const ok = (c, m) => { if (c) passed++; else { failed++; print(`GAGAL: ${m}`); } };

const widthOf = (h) => Math.round((h * 368) / 240); // sama dengan duckWidth di duck.js
const ALL = { job: true, topic: true, model: true, vitals: true };
const ids = (n) => Array.from({ length: n }, (_, i) => `t${i + 1}`);
const setup = (width, height, n, { show = ALL, saved = [] } = {}) => {
  const p = planDesks({ width, top: Math.round(height * 0.3) + 3, bottom: height - 38, count: n, show, widthOf });
  return [p, placeDesks(p, { order: ids(p.seats), saved, height })];
};
// Kotak satu meja: dari sandaran kursi sampai label terakhir.
const box = (p, d) => ({ x: d.left + p.petW / 2 - p.cellW / 2, y: d.top - p.head, w: p.cellW, h: p.cellH });
const stacked = (p, { places }) => {
  const b = [...places.values()].map((d) => box(p, d));
  return b.some((a, i) => b.slice(i + 1).some((c) => Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x) > 4.01 && Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y) > 4.01));
};
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// Susunan otomatis, semua ukuran panel yang masuk akal
let bad = 0, lost = 0;
for (let w = 160; w <= 1600; w += 45) for (let h = 380; h <= 1200; h += 70) for (let n = 1; n <= 30; n++) {
  const [p, d] = setup(w, h, n);
  if (stacked(p, d)) bad++;
  if (d.places.size !== p.seats || p.seats + p.hidden !== n) lost++;
}
ok(bad === 0, `susunan otomatis: ${bad} ukuran bertumpuk`);
{
  // Baris meja gak saling masuk, biar karpet satu baris gak memotong label baris di atasnya
  let cross = 0;
  for (let w = 160; w <= 1200; w += 60) for (let h = 380; h <= 1200; h += 60) for (let n = 2; n <= 12; n++) if (setup(w, h, n)[1].gap < -0.01 && setup(w, h, n)[0].rowsUsed > 1) cross++;
  ok(cross === 0, `baris meja saling masuk (${cross})`);
}
ok(lost === 0, `semua staf kebagian meja atau dihitung "+N lagi" (${lost} salah)`);

// Meja yang digeser ke mana aja, termasuk beberapa sekaligus
bad = 0;
for (let i = 0; i < 20000; i++) {
  const n = 1 + Math.floor(rnd() * 14);
  const saved = ids(n).filter(() => rnd() < 0.5).map((id) => [id, [rnd() * 1.1, rnd() * 1.1]]);
  const [p, d] = setup(200 + rnd() * 700, 400 + rnd() * 700, n, { saved });
  if (stacked(p, d) || d.places.size !== p.seats) bad++;
}
ok(bad === 0, `meja yang digeser: ${bad} dari 20000 bertumpuk`);

// Kejadian nyata: posisi yang titiknya hampir sama (warisan terminal lama)
{
  const [p, d] = setup(268, 430, 6, { saved: [["t1", [0.117, 0.362]], ["t2", [0.147, 0.356]], ["t3", [0.623, 0.355]], ["t4", [0.617, 0.341]]] });
  ok(!stacked(p, d) && d.places.size === 6, "posisi hampir sama dipisah");
}
// Digeser ke lantai kosong: tetap persis di situ. Dijatuhkan di meja lain: tukar tempat.
{
  const [p, d] = setup(600, 900, 2, { saved: [["t1", [0.5, 0.7]]] });
  const at = d.places.get("t1");
  ok(at.seat === null && Math.abs(at.left - 300) < 0.01 && Math.abs(at.top - 630) < 0.01, "di lantai kosong gak dipindah");
  const [q, before] = setup(268, 430, 6), target = before.places.get("t5");
  const [, after] = setup(268, 430, 6, { saved: [["t1", [target.left / 268, target.top / 430]]] });
  const near = (a, b) => Math.hypot(a.left - b.left, a.top - b.top) < 1;
  ok(near(after.places.get("t1"), target) && near(after.places.get("t5"), before.places.get("t1")), "dijatuhkan di meja lain: tukar tempat");
  ok(["t2", "t3", "t4", "t6"].every((id) => near(after.places.get(id), before.places.get(id))), "meja lain gak ikut pindah");
  ok(q.seats === 6, "enam meja kebagian");
}
// Isi penyimpanan yang rusak diabaikan
{
  const [p, d] = setup(268, 640, 3, { saved: [["t1", null], ["t2", ["x", 1]], ["t3", [0.5]], ["t99", [0.1, 0.1]]] });
  ok(d.places.size === 3 && [...d.places.values()].every((x) => x.seat !== null) && !stacked(p, d), "posisi rusak diabaikan");
}
// Panel sempit: label yang kurang penting disembunyikan dulu; panel lega: semua tampil
ok(setup(268, 1000, 2)[0].lines.topic && setup(268, 1000, 2)[0].sc === 1, "panel lega: semua label, ukuran penuh");
ok(!setup(268, 430, 6)[0].lines.topic && setup(268, 430, 6)[0].lines.job, "panel sempit: judul sesi disembunyikan, proyek tetap");

// Staf yang istirahat cuma melangkah ke lantai kosong
bad = 0;
let walks = 0;
for (let i = 0; i < 5000; i++) {
  const n = 1 + Math.floor(rnd() * 10), [p, d] = setup(200 + rnd() * 700, 400 + rnd() * 700, n);
  for (const [id, me] of d.places) {
    const to = stepOut(p, d, id);
    if (!to) continue;
    walks++;
    const x = me.left + to.dx, y = me.top + to.dy;
    if (x < 0 || x + p.petW > p.width || y + p.PET > p.bottom) bad++;
    for (const [other, o] of d.places) {
      const b = box(p, o);
      if (other !== id && x < b.x + b.w && x + p.petW > b.x && y < b.y + b.h && y + p.PET > b.y) bad++;
    }
  }
}
ok(bad === 0 && walks > 1000, `langkah istirahat: ${bad} kena meja lain (${walks} langkah)`);
{
  const [p, d] = setup(268, 430, 6);
  ok(ids(6).every((id) => stepOut(p, d, id) === null), "lantai penuh: gak ada yang jalan-jalan");
}

// Karpet: cuma yang bersebelahan di satu baris dan satu proyek
{
  const [p, d] = setup(268, 430, 6), folder = { t1: "A", t2: "A", t3: "B", t4: "B", t5: "C", t6: null };
  const g = rugGroups(p, d, (id) => folder[id]);
  ok(p.colsUsed === 3 && g.length === 1 && g[0].folder === "A" && g[0].ids.join() === "t1,t2", "karpet gak nyambung antar baris");
}

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
