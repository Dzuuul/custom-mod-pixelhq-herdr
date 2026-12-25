// Level staf dan piala, dari riwayat kanban. XP dikumpulkan per nama staf dan disimpan bareng riwayatnya
// (pixel-hq-kanban-history.json), jadi gak turun waktu riwayat yang lebih tua dari 90 hari dibuang.
// Yang menghitung cuma mesin kanban; mod lain membaca shared("pixel-hq.levels") = { staff: { nama: { lv, xp, next } }, trophies: [id] }.

// Task kelar 10 XP, ditambah kalau CEK lolos (5), REVIEW lolos (5), dan gak pernah disuruh benerin (3). Gagal = 0.
export function xpOf(run) {
  if (run?.outcome !== "kelar") return 0;
  return 10 + (run.check === "lolos" ? 5 : 0) + (run.review === "lolos" ? 5 : 0) + ((run.check === "lolos" || run.review === "lolos") && !run.fixes ? 3 : 0);
}
const need = (lv) => 20 * (lv - 1) ** 2; // XP buat sampai level itu: 0, 20, 80, 180, 320, ...
export function levelOf(xp) {
  const lv = Math.floor(Math.sqrt(Math.max(0, xp) / 20)) + 1;
  return { lv, xp, next: need(lv + 1) };
}

// Berapa kali berturut-turut dari yang paling baru `ok` benar; yang `skip` gak dihitung dan gak memutus.
const streak = (runs, ok, skip = () => false) => { let n = 0; for (let i = runs.length - 1; i >= 0; i--) { if (skip(runs[i])) continue; if (!ok(runs[i])) break; n++; } return n; };
const day = (ms) => new Date(ms).toDateString();
export const TROPHIES = [
  { id: "pertama", name: "Task pertama kelar", color: "#fab387", got: (runs, n) => n >= 1 },
  { id: "sibuk", name: "10 task kelar dalam sehari", color: "#f9b84a", got: (runs) => { const last = runs[runs.length - 1]; return Boolean(last) && runs.filter((r) => r.outcome === "kelar" && day(r.at) === day(last.at)).length >= 10; } },
  { id: "teliti", name: "10 task lolos review berturut-turut", color: "#74c7ec", got: (runs) => streak(runs, (r) => r.review === "lolos" && !r.fixes, (r) => !r.review) >= 10 },
  { id: "mulus", name: "20 task kelar berturut-turut tanpa gagal", color: "#a6e3a1", got: (runs) => streak(runs, (r) => r.outcome === "kelar", (r) => r.outcome === "dihentikan") >= 20 },
  { id: "seratus", name: "100 task kelar", color: "#f9e2af", got: (runs, n) => n >= 100 },
];

// Tambahkan entri baru ke catatan. h.score = { done, xp: { nama: angka }, trophies: { id: waktu } }; belum ada = dihitung
// dari riwayat yang tersimpan. `runs`: semua riwayat (termasuk `fresh`), urut waktu.
export function addScore(h, fresh, runs, now) {
  const old = h?.score && typeof h.score === "object" ? h.score : null;
  const s = { done: old?.done ?? 0, xp: { ...(old?.xp ?? {}) }, trophies: { ...(old?.trophies ?? {}) } };
  for (const r of old ? fresh : runs) {
    if (r.outcome !== "kelar") continue;
    s.done++;
    if (r.staff) s.xp[r.staff] = (s.xp[r.staff] ?? 0) + xpOf(r);
  }
  for (const t of TROPHIES) if (!s.trophies[t.id] && t.got(runs, s.done)) s.trophies[t.id] = now;
  return s;
}
export const levelsOf = (score) => ({
  staff: Object.fromEntries(Object.entries(score?.xp ?? {}).map(([k, xp]) => [k, levelOf(xp)])),
  trophies: TROPHIES.filter((t) => score?.trophies?.[t.id]).map(({ id, name, color }) => ({ id, name, color })),
});
