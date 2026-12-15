// Tes jatah harian usage mingguan (company-status/budget.js, sama persis dengan company-usage/budget.js). Jalankan: sh tests/run-js.sh
import { M, reset } from "./mock.js";
import {
  budgetSettings, saveBudget, weekWindow, budgetWeek, budgetAlert, stepAlloc, fitAlloc, fmtPct, fmtDayTime, BUDGET_KEY, BUDGET_PRESETS,
} from "./budget.js";

let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else { failed++; print(`GAGAL: ${msg}`); } };
const H = 3600000, D = 24 * H;
const at = (y, mo, d, h, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const sec = (ms) => Math.floor(ms / 1000);
// reset mingguan Jumat 4 Des 2026 19:00 (waktu komputer ini), minggunya mulai Jumat 27 Nov 19:00
const END = at(2026, 12, 4, 19), START = END - 7 * D;
const usage = (used, nowMs) => ({ at: sec(nowMs), session: { used: 10, resets: sec(nowMs + 2 * H) }, week: { used, resets: sec(END) } });
const EVEN = BUDGET_PRESETS[0].alloc;

// --- jendela minggu ---
{
  const now = at(2026, 12, 1, 10);
  let w = weekWindow(usage(0, now), now);
  ok(w.end === END && w.start === START, "jendela dari waktu reset");
  w = weekWindow({ week: { resets: sec(END) } }, END + 3 * D);
  ok(w.start === END && w.end === END + 7 * D, "data minggu lalu: jendela digeser ke minggu ini");
  w = weekWindow({ week: { resets: sec(END) } }, END);
  ok(w.start === END, "tepat di jam reset = minggu baru");
  w = weekWindow({ week: { resets: sec(END + 14 * D) } }, now);
  ok(w.end === END, "reset jauh di depan digeser mundur");
  w = weekWindow(null, now);
  ok(w.end === END && new Date(w.end).getDay() === 5 && new Date(w.end).getHours() === 19, "tanpa data: Jumat 19:00 berikutnya");
  w = weekWindow(null, at(2026, 12, 4, 20));
  ok(w.start === END, "tanpa data, Jumat 20:00: minggu baru udah mulai");
}

// --- pemakaian per hari ---
{
  const now = at(2026, 12, 1, 10); // Selasa pagi: hari "Sel" = Sen 19:00 sampai Sel 19:00
  const hist = [
    [sec(START - H), 5, 90],              // minggu lalu: gak dihitung
    [sec(at(2026, 11, 28, 9)), 20, 4],    // Sab
    [sec(at(2026, 11, 28, 18)), 30, 10],  // Sab
    [sec(at(2026, 11, 30, 21)), 40, 18],  // Sel (Sen malam)
    [sec(at(2026, 12, 1, 8)), 50, 25],    // Sel
  ];
  const w = budgetWeek(usage(29, now), hist, EVEN, now);
  ok(w.days.map((d) => d.name).join() === "Sab,Min,Sen,Sel,Rab,Kam,Jum", `nama hari: ${w.days.map((d) => d.name).join()}`);
  ok(w.days[0].start === START && w.days[6].end === END, "tujuh hari pas satu minggu");
  ok(w.days[0].used === 10 && w.days[1].used === 0 && w.days[2].used === 0, `Sab 10, Min 0, Sen 0: ${w.days.map((d) => d.used)}`);
  ok(w.today === w.days[3] && w.today.used === 19, `hari ini Sel: 29 - 10 = 19 (${w.today?.used})`);
  ok(w.days[4].used === null && w.days[6].used === null, "hari yang belum mulai = null");
  ok(w.known && w.used === 29, "angka minggu terakhir");
  ok(Math.abs(w.plan - 4 * 100 / 7) < 1e-9, `jatah sampai hari ini: ${w.plan}`);
  ok(w.today.over && !w.days[0].over, "lewat jatah: Sel 19 > 14.3, Sab 10 enggak");

  const w2 = budgetWeek(usage(29, now), hist, [0, 0, 30, 0, 0, 0, 10], now);
  ok(w2.today.alloc === 30 && !w2.today.over && w2.days[0].alloc === 10, "jatah Sel 30%: 19% belum lewat; Sab dapat jatah Sab");
}

// jatah dipetakan per nama hari: Min=0 ... Sab=6
{
  const now = at(2026, 12, 1, 10);
  const alloc = [1, 2, 3, 4, 5, 6, 7];
  const w = budgetWeek(usage(0, now), [], alloc, now);
  ok(w.days.map((d) => d.alloc).join() === "7,1,2,3,4,5,6", `jatah ikut nama hari: ${w.days.map((d) => d.alloc)}`);
  ok(w.today.name === "Sel" && w.today.alloc === 3, "Sel = indeks 2");
}

// belum ada data minggu ini / data dari minggu lalu
{
  const now = END + 2 * H; // Jumat malam setelah reset
  const old = usage(80, END - H);
  const w = budgetWeek(old, [[sec(END - H), 50, 80]], EVEN, now);
  ok(!w.known && w.used === null && w.today === w.days[0] && w.today.used === 0, "minggu baru tanpa data: belum diketahui");
  ok(budgetAlert(old, [], { on: true, alloc: EVEN }, now) === null, "minggu baru tanpa data: gak ada notifikasi");
  const fresh = { at: sec(now), week: { used: 3, resets: sec(END + 7 * D) } };
  const w2 = budgetWeek(fresh, [], EVEN, now);
  ok(w2.known && w2.today.used === 3, "minggu baru mulai dari 0%");
}

// angka minggu turun (mis. reset lebih awal) gak bikin pemakaian negatif
{
  const now = at(2026, 12, 1, 10);
  const w = budgetWeek(usage(5, now), [[sec(at(2026, 11, 30, 10)), 1, 40]], EVEN, now);
  ok(w.today.used === 0, `pemakaian gak negatif: ${w.today.used}`);
}

// --- notifikasi ---
{
  const now = at(2026, 12, 1, 10), u = usage(20, now), b = { on: true, alloc: EVEN };
  ok(budgetAlert(u, [], { on: false, alloc: EVEN }, now) === null, "mati: gak ada notifikasi");
  ok(budgetAlert(usage(14, now), [], b, now) === null, "di bawah jatah: gak ada notifikasi");
  const a = budgetAlert(u, [], b, now);
  ok(a && a.key === `daily:${START + 3 * D}` && /20% dari 14.3%/.test(a.title), `lewat jatah: ${JSON.stringify(a)}`);
  ok(a && /Claude tetap jalan/.test(a.body) && a.body.includes(fmtDayTime(END - 3 * D)), `isi notifikasi: ${a?.body}`);
  ok(budgetAlert(u, [], b, now, { [a.key]: 1 }) === null, "sekali per hari");
  ok(budgetAlert({ ...u, at: sec(now - 2 * H) }, [], b, now) === null, "data lebih dari 1 jam: dilewati");
  ok(budgetAlert(usage(1, now), [], { on: true, alloc: [0, 0, 0, 0, 0, 0, 0] }, now) !== null, "jatah 0% dan kepakai: diberi tahu");
}

// --- pengaturan ---
{
  reset();
  let b = budgetSettings();
  ok(b.on === false && b.alloc.length === 7 && Math.abs(b.alloc.reduce((s, n) => s + n, 0) - 100) < 1e-9, "bawaan: mati, dibagi rata");
  M.shared[BUDGET_KEY] = { on: true, alloc: [1, 2, 3] };
  b = budgetSettings();
  ok(b.on === true && b.alloc[0] === 100 / 7, "jatah rusak: balik rata, nyala tetap");
  saveBudget({ on: 1, alloc: [10, -5, 200, "x", 20, 20, 20] });
  ok(JSON.stringify(M.shared[BUDGET_KEY]) === '{"on":true,"alloc":[10,0,100,0,20,20,20]}', `disimpan rapi: ${JSON.stringify(M.shared[BUDGET_KEY])}`);
  ok(stepAlloc(EVEN, 1, 1)[1] === 15.5 && stepAlloc(EVEN, 1, -1)[1] === 13.5 && stepAlloc(EVEN, 1, 1)[0] === EVEN[0], "+/- per hari, dibulatkan 0,5");
  ok(stepAlloc([0, 0, 0, 0, 0, 0, 0], 3, -1)[3] === 0 && stepAlloc([100, 0, 0, 0, 0, 0, 0], 0, 1)[0] === 100, "jatah 0..100");
  const f = fitAlloc([0, 10, 10, 10, 10, 10, 0]);
  ok(f[0] === 0 && f[1] === 20 && Math.abs(f.reduce((s, n) => s + n, 0) - 100) < 1e-9, `pas-kan 100%: ${f}`);
  ok(fitAlloc([0, 0, 0, 0, 0, 0, 0])[3] === 100 / 7, "pas-kan semua 0: dibagi rata");
  for (const p of BUDGET_PRESETS) ok(Math.abs(p.alloc.reduce((s, n) => s + n, 0) - 100) < 1e-9, `preset ${p.label} total 100%`);
  ok(fmtPct(100 / 7) === "14.3" && fmtPct(15) === "15" && fmtPct(7.5) === "7.5", "format persen");
}

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
