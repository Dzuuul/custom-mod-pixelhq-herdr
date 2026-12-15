// Jatah harian dari usage mingguan Claude Code. Jendela mingguan (mis. reset tiap Jumat 19:00) dibagi 7 hari yang
// mulai di jam reset, jadi tiap hari pas 24 jam dan ketujuhnya pas satu minggu. Tiap hari dinamai hari yang paling banyak
// dicakupnya (hari di titik tengahnya): reset Jumat 19:00 -> Jum 19:00 sampai Sab 19:00 = "Sab".
// Jatah disimpan per nama hari (0 = Min ... 6 = Sab, persen dari kuota mingguan) di shared("pixel-hq.usage-daily"):
// { on: true/false, alloc: [7 angka] }. Belum pernah diatur = mati, dibagi rata.
// Pemakaian satu hari = angka MINGGU terakhir di hari itu dikurangi angka terakhir sebelum hari itu mulai
// (riwayat claude-usage-history.json, [waktu detik, sesi %, minggu %], plus claude-usage.json yang terbaru).
// Lewat jatah cuma diberi tahu (notifikasi sekali per hari, chip HARI merah): Claude dan kanban tetap jalan.
// File ini ada di company-status dan company-usage dengan isi yang sama (mod gak bisa impor dari folder mod lain).
import { shared, setShared } from "herdr";

export const BUDGET_KEY = "pixel-hq.usage-daily";
export const DAY_NAMES = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const DAY = 86400000, WEEK = 7 * DAY;
export const BUDGET_PRESETS = [
  { label: "RATA", tip: "Tiap hari 1/7 dari kuota mingguan (14,3%)", alloc: Array(7).fill(100 / 7) },
  { label: "HARI KERJA", tip: "Sen-Jum 17%, Sab dan Min 7,5%", alloc: [7.5, 17, 17, 17, 17, 17, 7.5] },
  { label: "LIBUR AKHIR PEKAN", tip: "Sen-Jum 20%, Sab dan Min 0%", alloc: [0, 20, 20, 20, 20, 20, 0] },
];

const okAlloc = (a) => Array.isArray(a) && a.length === 7 && a.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100);
export function budgetSettings() {
  const v = shared(BUDGET_KEY);
  return { on: v?.on === true, alloc: okAlloc(v?.alloc) ? v.alloc.slice() : BUDGET_PRESETS[0].alloc.slice() };
}
export function saveBudget(b) {
  setShared(BUDGET_KEY, { on: Boolean(b.on), alloc: b.alloc.map((n) => Math.max(0, Math.min(100, Number(n) || 0))) });
}
// Ubah jatah satu hari (`wd` = 0 Min ... 6 Sab) sebanyak `delta` persen, dibulatkan ke 0,5.
export const stepAlloc = (alloc, wd, delta) => alloc.map((n, i) => (i === wd ? Math.max(0, Math.min(100, Math.round((n + delta) * 2) / 2)) : n));
// Skalakan semua jatah biar totalnya 100% (hari yang 0 tetap 0). Semua 0 = dibagi rata.
export function fitAlloc(alloc) {
  const tot = alloc.reduce((s, n) => s + n, 0);
  return tot > 0 ? alloc.map((n) => (n * 100) / tot) : BUDGET_PRESETS[0].alloc.slice();
}
// 14.2857 -> "14.3", 15 -> "15"
export const fmtPct = (n) => { const r = Math.round(n * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const two = (n) => String(n).padStart(2, "0");
export const fmtDayTime = (ms) => { const d = new Date(ms); return `${DAY_NAMES[d.getDay()]} ${two(d.getHours())}:${two(d.getMinutes())}`; };

// Jendela minggu yang berisi `nowMs` ({start, end} dalam ms). Diambil dari waktu reset di claude-usage.json, digeser per
// 7 hari kalau datanya udah lewat reset; tanpa itu Jumat 19:00 waktu komputer ini.
export function weekWindow(u, nowMs) {
  let end = Number(u?.week?.resets) * 1000;
  if (!(end > 0)) {
    const d = new Date(nowMs);
    d.setHours(19, 0, 0, 0);
    d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
    end = d.getTime();
  }
  if (end <= nowMs) end += Math.ceil((nowMs - end + 1) / WEEK) * WEEK;
  else if (end - WEEK > nowMs) end -= Math.ceil((end - WEEK - nowMs) / WEEK) * WEEK;
  return { start: end - WEEK, end };
}

// Minggu ini per hari: { start, end, known, used, days, today, plan }.
// days[i] = { start, end, wd, name, alloc, used (null = belum mulai), today, over }. used = angka MINGGU terakhir yang
// diketahui (null kalau belum ada data minggu ini). plan = total jatah dari awal minggu sampai akhir hari ini.
export function budgetWeek(u, history, alloc, nowMs) {
  const { start, end } = weekWindow(u, nowMs);
  const samples = [];
  for (const r of Array.isArray(history) ? history : []) {
    const t = Number(r?.[0]) * 1000;
    if (Array.isArray(r) && typeof r[2] === "number" && t >= start && t < end && t <= nowMs) samples.push([t, r[2]]);
  }
  const at = Number(u?.at) * 1000;
  if (typeof u?.week?.used === "number" && Number(u.week.resets) * 1000 === end && at >= start && at <= nowMs) samples.push([at, u.week.used]);
  samples.sort((a, b) => a[0] - b[0]);
  // angka minggu terakhir sebelum waktu t; minggu mulai dari 0%
  const before = (t) => { let v = 0; for (const [s, x] of samples) { if (s >= t) break; v = x; } return v; };
  const days = [];
  for (let i = 0; i < 7; i++) {
    const a = start + i * DAY, b = a + DAY, wd = new Date(a + DAY / 2).getDay(), today = a <= nowMs && nowMs < b;
    const used = a > nowMs ? null : Math.max(0, before(today ? Infinity : b) - before(a));
    days.push({ start: a, end: b, wd, name: DAY_NAMES[wd], alloc: alloc[wd] ?? 0, used, today, over: used != null && used > (alloc[wd] ?? 0) + 1e-9 });
  }
  const ti = days.findIndex((d) => d.today);
  return {
    start, end, days, today: days[ti] ?? null,
    known: samples.length > 0, used: samples.length ? before(Infinity) : null,
    plan: days.slice(0, ti + 1).reduce((s, d) => s + d.alloc, 0),
  };
}

// Notifikasi lewat jatah hari ini, sekali per hari: { key, title, body } atau null. `fired` = kunci yang udah muncul.
// Data yang lebih tua dari 1 jam gak dipakai (angkanya bisa udah jauh berubah).
export function budgetAlert(u, history, b, nowMs, fired = {}) {
  if (!b?.on || !u || nowMs / 1000 - (u.at ?? 0) > 3600) return null;
  const w = budgetWeek(u, history, b.alloc, nowMs), d = w.today;
  if (!w.known || !d?.over) return null;
  const key = `daily:${d.start}`;
  if (fired[key]) return null;
  return {
    key,
    title: `Jatah harian Claude kelewat: ${fmtPct(d.used)}% dari ${fmtPct(d.alloc)}%`,
    body: `Minggu ini udah ${fmtPct(w.used)}% (jatah sampai hari ini ${fmtPct(w.plan)}%). Hari baru mulai ${fmtDayTime(d.end)}. `
      + "Cuma pengingat, Claude tetap jalan. Klik buat lihat detail.",
  };
}
