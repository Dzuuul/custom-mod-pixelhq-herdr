// Timer fokus di jam dinding dan target kecil harian. Hitungannya saja; tampilannya di main.js dan scene.js.
export const FOKUS_MS = 25 * 60000, ISTIRAHAT_MS = 5 * 60000;
const TELAT_MS = 2 * 60000; // Herdr ditutup atau laptop tidur melewati akhirnya: dicatat tanpa bunyi

// Keadaan timer: { day, n } = sesi yang kelar hari itu; { phase: "fokus" | "istirahat", end } kalau lagi jalan.
export const sesi = (s, day) => (s?.day === day ? s.n ?? 0 : 0);
export const mulai = (s, now, day) => ({ day, n: sesi(s, day), phase: "fokus", end: now + FOKUS_MS });
export const berhenti = (s, day) => ({ day, n: sesi(s, day) });
// Yang terjadi kalau waktunya habis: { state, event }, atau null kalau belum ada yang habis.
export function maju(s, now, day) {
  if (!s?.phase || !(now >= s.end)) return null;
  const telat = now - s.end > TELAT_MS;
  if (s.phase !== "fokus") return { state: berhenti(s, day), event: telat ? null : "lanjut" };
  const n = sesi(s, day) + 1;
  return telat ? { state: { day, n }, event: null } : { state: { day, n, phase: "istirahat", end: now + ISTIRAHAT_MS }, event: "istirahat" };
}
export const sisa = (s, now) => { const d = Math.max(0, Math.ceil((s.end - now) / 1000)); return `${Math.floor(d / 60)}:${String(d % 60).padStart(2, "0")}`; };

// Target: { text, done: hari dicentang }. Teksnya tetap besok, centangnya kosong lagi.
export const MAKS_TARGET = 60;
export const ubahTarget = (t, text) => { const s = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, MAKS_TARGET); return !s ? null : s === t?.text ? t : { text: s, done: null }; };
export const centang = (t, day) => ({ ...t, done: t.done === day ? null : day });
