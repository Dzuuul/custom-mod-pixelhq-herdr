// Staf di aplikasi HP: isi terminal agent mana pun (di kanban atau bukan), dialog izin dan pertanyaan Claude yang bisa
// dijawab dari HP, plus kabar kuota dan rekap harian. Cuma mengolah data; yang membaca terminal dan mengirim ada di kanban.js.
import { shared } from "herdr";
import { cut, tail, sizeOf, digest, MAX_PLAIN } from "./hp.js";

// Dialog Claude Code di layar `text`: { body, options: [{ n, label, free }], whole, multi }, atau null kalau bukan dialog bernomor.
// Batas atasnya garis penuh selebar terminal dari kolom pertama. Isi dialog selalu menjorok, jadi perintah yang berisi garis
// atau "1. Yes" palsu gak bisa memotong isi yang kamu lihat. whole = seluruh isinya kebaca. Di panel kecil dialog yang tinggi
// kepotong ("↑ 12 more lines"): isinya gak utuh, jadi gak boleh disetujui dari HP.
const NUM = /^\s*(?:[❯›]\s*)?(\d)\.\s+(.+)$/;
const FREE = /^(type something else|tell claude what to change|type here)/i;
// sep: di antara pilihan dan keterangan di bawahnya (di dialog izin, baris bawahnya itu lanjutan teks yang kepotong).
export function dialogOf(text, cols, sep = " ") {
  const lines = String(text ?? "").replace(/\r/g, "").split("\n").map((l) => l.trimEnd());
  const num = (i) => NUM.exec(lines[i] ?? "");
  let last = lines.length - 1, top = lines.length - 1;
  while (last >= 0 && !num(last)) last--;
  while (top >= 0 && !(/^[─▔]+$/.test(lines[top]) && [...lines[top]].length === cols)) top--;
  if (last < 0 || last <= top || !lines.slice(last).some((l) => /\besc\b/i.test(l))) return null;
  const at = [];
  for (let i = last, want = Number(num(last)[1]); i > top && want > 0; i--) if (Number(num(i)?.[1]) === want) { at.unshift(i); want--; }
  if (Number(num(at[0])[1]) !== 1) return null;
  const options = at.map((from, i) => {
    const more = [];
    for (let j = from + 1; j < (at[i + 1] ?? lines.length) && lines[j].trim(); j++) if (!/(shift|ctrl|esc|enter|tab)\b.* to |^\s*[↑↓] /.test(lines[j])) more.push(lines[j].trim());
    const label = [num(from)[2].trim(), more.join(" ")].filter(Boolean).join(sep);
    return { n: i + 1, label, free: FREE.test(label) };
  });
  const body = lines.slice(top + 1, at[0]).filter((l) => !/^\s*[╌─]{8,}$/.test(l)).map((l) => l.replace(/^ │ ?/, "").replace(/^ {1,3}/, ""))
    .join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { body, options, whole: top >= 0 && !lines.slice(last).some((l) => /^\s*[↑↓] \d+ more line/.test(l)), multi: options.some((o) => /^\[.?\]/.test(o.label)) };
}
// Setelah nomor `n` ditekan: kolom isiannya udah kepilih, jadi teks yang dikirim memang masuk ke situ?
export const picked = (text, n) => String(text ?? "").split("\n").some((l) => new RegExp(`^\\s*[❯›]\\s*${n}\\.\\s`).test(l));

// Satu staf buat HP (versi pesannya 3). a: { addr, name, program, status, kind, claude, screen, cols, text }; text = balasan
// terakhir atau isi layarnya. `k` = sidik isi yang dilihat: perintahnya ditolak kalau isinya udah berubah.
// w: 1 = isinya gak muat atau gak kebaca utuh (cuma boleh menolak), 2 = cuma bisa dijawab di komputer, 3 = ada pilihan yang disembunyikan.
export function staffView(a, now, max = MAX_PLAIN) {
  const d = { i: a.addr, n: cut(a.name, 24), g: cut(a.program, 16), s: a.status, ...(a.folder ? { p: tail(a.folder, 160) } : {}) }, out = { v: 3, at: now, id: "", d };
  const fits = () => sizeOf(out) + 40 <= max; // 40: id perintahnya, diisi waktu dikirim
  const shrink = (key, s) => { for (let n = 2200; n > 40; n = Math.round(n * 0.8)) { d[key] = tail(s, n); if (fits()) return; } };
  const dl = a.status === "blocked" && a.claude ? dialogOf(a.screen, a.cols, a.kind === "question" ? " · " : " ") : null;
  if (!dl) {
    d.k = digest(a.text);
    if (a.status === "blocked") d.w = 2;
    shrink("r", a.text);
    return out;
  }
  const pick = (l) => l.map((o) => [o.n, o.label, ...(o.free ? [1] : [])]), short = dl.options.filter((o) => o.label.length <= 300);
  d.h = a.kind === "question" ? "tanya" : "izin";
  d.k = digest(`${d.h}\n${dl.body}\n${dl.options.map((o) => o.label).join("\n")}`);
  d.b = dl.body;
  if (dl.multi) d.w = 2;
  else { d.o = pick(short); if (short.length < dl.options.length) d.w = 3; }
  if (!dl.whole || !fits()) {
    d.w = dl.multi ? 2 : 1;
    if (d.o) d.o = d.h === "izin" ? pick(short.filter((o) => /^No\b/.test(o.label))) : [];
    shrink("b", dl.body);
  }
  return out;
}
// Kalimat notifikasi dari laporan status Claude Code ("approve Bash: ...", "answer: ...")
export function askText(kind, msg) {
  const s = String(msg ?? "").trim(), m = /^approve (\S+): ([\s\S]+)$/.exec(s);
  if (kind === "question") return s.replace(/^answer:\s*/, "") || "Nanya sesuatu";
  return s === "approve plan" ? "Rencananya siap, nunggu persetujuanmu" : m ? `Minta izin ${m[1]}: ${m[2]}` : "Minta izin";
}

// Ambang peringatan usage dari dialog Usage. Belum pernah diatur = 80 dan 95, [] = mati.
const USAGE_ALERTS = [80, 95];
export function usageThresholds() {
  const v = shared("pixel-hq.usage-thresholds");
  return Array.isArray(v) ? v.filter((n) => typeof n === "number" && n > 0 && n <= 100).sort((a, b) => a - b) : USAGE_ALERTS;
}
// Kuota Claude: sekali tiap ambang (setelan PERINGATAN di dialog Usage), dan sekali waktu kuota yang tadinya hampir habis reset.
// old/next: { session|week: { r: reset (detik), h: ambang terakhir } }
export function quotaNews(u, old, ths, now) {
  const next = {}, news = [], top = Math.max(...ths);
  if (!ths.length) return { next, news };
  for (const [id, label] of [["session", "sesi 5 jam"], ["week", "minggu ini"]]) {
    let s = old?.[id] ?? null;
    if (s && s.r * 1000 <= now) {
      if (s.h >= top && now - s.r * 1000 < 6 * 3600000) news.push({ t: `Kuota Claude ${label} udah reset`, b: "Kerjaan yang ketahan bisa lanjut lagi." });
      s = null;
    }
    const w = u?.[id], live = typeof w?.used === "number" && typeof w.resets === "number" && w.resets * 1000 > now && now / 1000 - (u.at ?? 0) < 3600;
    const hit = live ? ths.filter((x) => w.used >= x).pop() : undefined;
    if (s && live && Math.abs(s.r - w.resets) > 600) s = null;
    if (hit !== undefined && !(s?.h >= hit)) { s = { r: w.resets, h: hit }; news.push({ t: `Kuota Claude ${label} udah ${Math.round(w.used)}%`, reset: w.resets }); }
    if (s) next[id] = s;
  }
  return { next, news };
}

// Rekap hari ini, atau null kalau gak ada yang dikerjakan. runs = riwayat kanban, sessions = catatan sesi Claude Code.
export const RECAP_HOUR = 21;
export const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function recapOf(runs, sessions, now) {
  const from = new Date(now).setHours(0, 0, 0, 0), today = (Array.isArray(runs) ? runs : []).filter((r) => r?.at >= from);
  const ok = today.filter((r) => r.outcome === "kelar"), bad = today.filter((r) => r.outcome !== "kelar");
  const used = (Array.isArray(sessions) ? sessions : []).filter((s) => s?.updated * 1000 >= from);
  if (!today.length && !used.length) return null;
  const lines = [];
  if (today.length) {
    lines.push(`Kanban: ${ok.length} kelar${bad.length ? `, ${bad.length} gagal atau dihentikan` : ""}`);
    for (const [mark, l] of [["✗", bad], ["✓", ok]]) for (const r of l.slice(-4)) lines.push(`${mark} ${cut(r.title, 60)}`);
  }
  if (used.length) {
    // biaya sesi yang mulai sebelum hari ini gak bisa dipisah per hari, jadi gak dihitung
    const cost = used.filter((s) => s.start * 1000 >= from).reduce((n, s) => n + (s.cost > 0 ? s.cost : 0), 0);
    lines.push(`Claude: ${used.length} sesi dipakai${cost ? `, sekitar $${cost.toFixed(2)} dari sesi yang mulai hari ini` : ""}`);
  }
  return { t: "Rekap hari ini", b: lines.join("\n") };
}
