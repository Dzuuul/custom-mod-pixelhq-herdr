// PECAH: satu tujuan besar di Antrean dipecah Claude (claude -p, cuma alat baca) jadi beberapa task kecil. Hasilnya
// ditaruh di kartu itu (t.plan) buat kamu periksa dulu; baru jadi task beneran waktu kamu klik MASUKKAN di dialog.
import { claudeCommand, claudeResult } from "./kanban-review.js";

export const PLAN_MAX = 8;

export function planPrompt(t) {
  return "Kamu perencana kerja. Tujuan di bawah mau dikerjakan agent coding di folder ini, satu task per agent. "
    + "Lihat dulu kodenya seperlunya (kamu cuma punya alat baca), lalu pecah tujuannya jadi 2 sampai 6 task yang masing-masing bisa selesai dan dites sendiri. "
    + "Jangan bikin task yang cuma \"analisis\" atau \"rapat\", dan jangan nambah pekerjaan yang gak diminta. "
    + "Kalau tujuannya memang cuma cukup satu task, balas satu task aja.\n\n"
    + "Balas HANYA array JSON, tanpa teks lain. Tiap isi: "
    + "{\"title\": \"judul singkat berupa perintah\", \"detail\": \"apa yang harus dikerjakan, file mana, dan kapan dianggap selesai\", \"after\": nomor task (mulai dari 1) yang harus selesai dulu, atau null}. "
    + "Isi `after` cuma kalau memang butuh hasil task itu; yang gak saling butuh biar bisa jalan bareng. Pakai bahasa yang sama dengan tujuannya.\n\n"
    + `TUJUAN:\n${String(t.title).slice(0, 2000)}${t.detail ? `\n\n${String(t.detail).slice(0, 8000)}` : ""}`;
}
export const planCommand = (t, top, platform, machine) => claudeCommand(planPrompt(t), { top, model: t.model }, platform, machine);

// { plan: [{ title, detail, after }], cost } dengan after = indeks (mulai 0) task sebelumnya atau null, atau { why, cost }.
export function parsePlan(r) {
  const { text, why, cost } = claudeResult(r);
  if (why) return { why, cost };
  let l = null;
  try { l = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1)); } catch {}
  if (!Array.isArray(l)) return { why: "jawaban Claude bukan daftar task", cost };
  const plan = [], nth = new Map(); // nomor di jawaban -> indeks di plan (yang rusak dilewati)
  l.forEach((x, i) => {
    const title = typeof x?.title === "string" ? x.title.replace(/\s+/g, " ").trim().slice(0, 300) : "";
    if (!title || plan.length >= PLAN_MAX) return;
    // cuma boleh nunggu task sebelumnya, jadi gak mungkin saling nunggu
    const after = Number.isInteger(x.after) && x.after - 1 < i ? nth.get(x.after - 1) ?? null : null;
    nth.set(i, plan.length);
    plan.push({ title, detail: typeof x.detail === "string" ? x.detail.trim().slice(0, 4000) : "", after });
  });
  return plan.length ? { plan, cost } : { why: "Claude gak ngasih satu task pun", cost };
}
