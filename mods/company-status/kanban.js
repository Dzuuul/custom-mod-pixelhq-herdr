// Mesin kanban: tiap beberapa detik cek task yang ada di kolom "doing".
// Belum terkirim -> kirim ke agent yang nganggur di space-nya (hc send), atau buka agent baru kalau space itu belum punya.
// Sudah terkirim -> pantau; kalau agent-nya balik idle/done, task pindah ke "selesai".
// Tambahan: urutan prioritas, task yang nunggu task lain, batas waktu (bisa sekalian menghentikan), status gagal,
// hasil kerja dari hook Stop (claude-activity.py), dan model/effort staf dikembalikan ke setelan sebelumnya.
// Tombol STOP di kartu cuma menandai `stopWanted`; mesin ini yang menekan tombol stop agent (hc interrupt),
// supaya gak balapan dengan pengecekan "staf udah nganggur = task kelar".
// Juga: task ditahan kalau usage Claude hampir habis, balasan yang berupa pertanyaan bikin kartu nunggu jawaban,
// biaya/token per task dari label statusline, dan task dari terminal (pixel-hq-task) lewat pixel-hq-kanban-inbox.json.
// Versi 2.8: CEK otomatis setelah agent berhenti (gagal = agent disuruh benerin), batas biaya, bawa hasil task
// sebelumnya, jadwal (jam mulai, tiap hari, hari kerja), worktree per task dan ringkasan diff, HASIL dari layar buat
// agent selain Claude, space di mesin lain (hc machine), notifikasi ke HP, dan riwayat buat rekap di dialog Usage.
// Versi 2.9: REVIEW otomatis oleh Claude kedua (kanban-review.js), GABUNG hasil worktree (kanban-git.js), dan pilihan
// AGENT per task (Codex, OpenCode, dll.).
// Versi 3.0: aplikasi HP (hp.js), PECAH satu tujuan jadi beberapa task (kanban-plan.js), SISA KUOTA, BUAT PR dan BUANG
// worktree (kanban-git.js), level staf dan piala (level.js), dan worktree di WSL dari Herdr Windows.
// Versi 3.2: kanban di aplikasi HP (tambah task, KERJAKAN, HAPUS, ULANGI, GABUNG, BUAT PR, detail kartu, kuota, staf).
// Versi 3.5: buka proyek dari HP, minta perbaikan dari halaman perubahan kode, dan balas agent dari notifikasi.
// Versi 3.4: hentikan agent mana pun dan lihat perubahan kode dari HP.
// Versi 3.3: jawab agent mana pun dari HP (hp-staf.js), kabar kuota, rekap harian, template, dan foto dari HP.
import { agents, terminals, spaces, panes, shared, setShared, hc, run, exec, window, home, appHome, readTextFile, writeTextFile, notify, knownAgents } from "herdr";
import { POWER, NOTE_LIMIT_MS, NOTE_PROMPT, powerBusy, powerStep, powerCommand } from "./power.js";
import * as fs from "fs/promises";
import { readState } from "./state.js";
import { opts, makeWorktree, gitStart, gitDiff, diffFiles, diffOf, mergeWorktree, dropWorktree, discardWorktree, firstRepo, openPr, prState } from "./kanban-git.js";
import { reviewCommand, parseReview, reviewFixPrompt, REVIEW_FIXES } from "./kanban-review.js";
import { planCommand, parsePlan } from "./kanban-plan.js";
import { mapCommand, parseMap, impactCommand, parseImpact, mapHint } from "./kanban-map.js";
import { HpLink, newCode, parseCode, snapshot, detailOf, actionsOf, stampOf, spaceNamed, spaceNames, usageOf, crewOf, cut, leafOf, templateOf, filesOf, pieceOf, projectsOf, sizeOf, FRESH, FRESH_MS, STAFF_MS } from "./hp.js";
import { staffView, askText, picked, quotaNews, recapOf, dayOf, usageThresholds, RECAP_HOUR } from "./hp-staf.js";
import { addScore, levelsOf } from "./level.js";

const file = () => `${appHome()}/pixel-hq-kanban.json`;
// Ditulis cuma oleh pixel-hq-task (mods/company-kanban/pixel-hq-task.*); mesin ini cuma membacanya.
const inboxFile = () => `${appHome()}/pixel-hq-kanban-inbox.json`;
// Riwayat task yang udah kelar/gagal, buat rekap di dialog Usage. Cuma mesin ini yang menulisnya.
export const historyFile = () => `${appHome()}/pixel-hq-kanban-history.json`;
// Template dan gambar lampiran milik dialog kanban (company-kanban/main.js: tplFile, IMG_DIR). Foto dari HP ikut disimpan di situ.
const tplFile = () => `${appHome()}/pixel-hq-kanban-templates.json`;
const IMG_DIR = "pixel-hq-kanban-img";
const LIVE_MAX = 150, SPARE_FROM = 200; // pesan sehari ke HP yang boleh langsung, dan sisa buat yang penting (lihat sendHp)
const templateNamed = (l, name) => l.find((x) => cut(x.name, 40) === name) ?? null;
// File di ~/.local/state/pixel-hq (ditulis statusline dan hook Claude Code), dibaca lewat readState: di Windows
// juga dari WSL, tempat Claude Code-nya bisa jalan (cuma dari distro yang lagi jalan). Itu manggil wsl.exe, jadi
// yang dicek terus-terusan di-cache, di sini dan di state.js (dibagi dengan status bar).
const USAGE = "claude-usage.json";
// Terminal di mesin lain alamatnya "mesin/t7"; hook di mesin itu menulis pakai id terminal di sana (t7).
export const termOf = (addr) => { const s = String(addr ?? ""); return s.slice(s.lastIndexOf("/") + 1); };
const lastOf = (addr) => `last/${termOf(addr)}.json`;
const staffName = (a) => {
  const own = (shared("pixel-hq.names") ?? {})[a.pane]?.name; // nama acak/pilihan sendiri (company-agents/names.js)
  if (own) return own;
  const tab = (a.tab_name ?? "").trim();
  if (tab && !/^\d+$/.test(tab)) return tab;
  const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
  return a.pane_name || clean(a.title) || a.program?.name || a.address;
};
// Gambar lampiran task (task.images, file di pixel-hq-kanban-img/ relatif ke folder Herdr) ditulis sebagai jalur
// file di akhir prompt, biar agent membukanya sendiri.
export const imagesOf = (t) => (Array.isArray(t?.images) ? t.images.map((x) => x?.file).filter((f) => typeof f === "string" && f) : []);
export const textOf = (t, paths = imagesOf(t).map((f) => `${appHome()}/${f}`)) => {
  const base = t.detail ? `${t.title}\n\n${t.detail}` : t.title;
  return paths.length ? `${base}\n\nGambar lampiran (buka file-nya):\n${paths.join("\n")}` : base;
};
const PRI = { tinggi: 0, normal: 1, rendah: 2 };
export const sortTasks = (a, b) => (PRI[a.priority ?? "normal"] - PRI[b.priority ?? "normal"]) || ((a.order ?? a.created) - (b.order ?? b.created));
export const fmtDur = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60);
  if (h) return `${h} jam ${m % 60} mnt`;
  if (m) return `${m} mnt ${s % 60} dtk`;
  return `${s} dtk`;
};
const MAX_TRIES = 5;
const MODELS = ["opus", "sonnet", "haiku", "fable"];
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
// Label agent.model berisi nama tampilan ("Opus 5.5"); /model butuh alias ("opus").
const modelAlias = (display) => { const w = String(display ?? "").trim().toLowerCase().split(/\s+/)[0]; return MODELS.includes(w) ? w : null; };
// Folder kerja sebuah terminal: laporan statusline (agent.cwd), lalu folder panelnya. null = gak ketahuan: di Windows, panel yang
// menjalankan wsl.exe cuma tahu folder Windows, jadi yang itu gak dipakai.
const folderAt = (addr) => {
  try {
    const k = terminals().find((x) => x.address === addr), said = k?.labels?.["agent.cwd"];
    if (said || !addr || /(^|[\\/])wsl(\.exe)?$/i.test(String(k?.foreground?.argv?.[0] ?? k?.foreground?.name ?? ""))) return said || null;
    const a = agents().find((x) => x.address === addr);
    return (a && panes().find((p) => p.pane === a.pane)?.cwd) || null;
  } catch { return null; }
};
const labelsOf = (addr) => { try { return terminals().find((x) => x.address === addr)?.labels ?? {}; } catch { return {}; } };
const isFree = (a) => a.status === "idle" || a.status === "done";
const isClaude = (a) => /claude/i.test(`${a.app ?? ""} ${a.program?.name ?? ""}`);
// Pilihan AGENT di task (t.app = kunci di programs.json Herdr, mis. "codex"). Kosong = agent apa aja, tab baru = Claude.
const wantsClaude = (t) => !t.app || t.app === "claude";
const fitsApp = (t, a) => !t.app || (t.app === "claude" ? isClaude(a) : a.program?.key === t.app || a.app === t.app);
// Jawaban yang jelas-jelas error dari Claude Code, bukan hasil kerja.
const AGENT_ERROR = /^(API Error|Claude AI usage limit reached|.*usage limit reached)/i;
// Perintah buat ngembaliin model/effort staf ke setelan sebelum task.
const backOf = (t) => [t.prevModel && `/model ${t.prevModel}`, t.prevEffort && `/effort ${t.prevEffort}`].filter(Boolean);
// Agent baru buat space yang belum punya staf: model/effort langsung lewat argumen claude (--model, --effort).
export const newAgentArgv = (t) => ["claude", ...(t.model ? ["--model", t.model] : []), ...(t.effort ? ["--effort", t.effort] : [])];
// Buka Claude di sebuah proyek dari daftar TIM. Sama dengan openSpec di company-agents/team.js (mod gak bisa saling impor).
export function openProjectArgs(e, resume, platform) {
  const cmd = resume ? "claude --continue" : "claude", bash = ["bash", "-lic", `${cmd}; exec bash -i`];
  if (platform !== "windows") return { folder: e.cwd, argv: bash };
  if (!e.cwd.startsWith("/")) return { folder: e.cwd, argv: ["powershell.exe", "-NoExit", "-Command", cmd] };
  return { argv: ["wsl.exe", ...(e.distro ? ["-d", e.distro] : []), "--cd", e.cwd, "-e", ...bash] };
}
// Koreksi dari HP buat task yang udah kelar. fresh = agent-nya baru, belum tahu apa-apa soal task ini.
const correctionPrompt = (t, c, fresh) => [
  fresh ? `Task "${t.title}" udah dikerjakan agent lain di folder ini, dan perubahannya masih ada. Isi task-nya:\n${String(t.detail || t.title).slice(0, 3000)}\n` : `Ada koreksi buat task "${t.title}" yang tadi kamu kerjakan.`,
  `${c.f ? `Soal file ${c.f}: ` : ""}${c.x}`].join("\n");
// Folder WSL dari Herdr Windows: Herdr gak bisa membuka terminal di "/home/...", jadi lewat wsl.exe dan shell login (biar
// `claude` ketemu). Prompt-nya argumen sendiri, gak pernah lewat teks perintah shell. Agent yang butuh pilihan khusus
// buat prompt pertamanya: sama dengan agentTaskArgv di company-agents/crew.js.
export function wslArgv(argv, folder, prompt) {
  const bin = String(argv[0] ?? "");
  const lead = /opencode/i.test(bin) ? ["--prompt"] : /agy|antigravity/i.test(bin) ? ["-i"] : /hermes/i.test(bin) ? [...(argv.includes("chat") ? [] : ["chat"]), "-q"] : [];
  return ["wsl.exe", "--cd", folder, "-e", "bash", "-lic", 'exec "$@"', "bash", ...argv, ...lead, prompt];
}
const num = (v) => { const n = Number.parseFloat(v); return Number.isFinite(n) ? n : null; };
// Biaya (USD) dan token sesi staf sekarang, dari label claude-statusline (agent.cost, agent.tokens). null = gak dilaporkan.
const meterOf = (addr) => { const L = labelsOf(addr); return { cost: num(L["agent.cost"]), tok: num(L["agent.tokens"]) }; };

// Usage Claude ditahan dari angka ini: task yang belum terkirim ke Claude ditunda sampai jendelanya reset.
export const HOLD_AT = 95;
const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
export const fmtClock = (sec, nowMs) => {
  const d = new Date(sec * 1000), p = (n) => String(n).padStart(2, "0"), hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
  return sec * 1000 - nowMs > 20 * 3600000 ? `${HARI[d.getDay()]} ${hm}` : hm;
};
// Jendela usage yang udah >= HOLD_AT dan belum reset (yang resetnya paling lama, kalau dua-duanya), atau null.
// Persennya cuma bisa naik sampai reset, jadi data lama pun masih benar selama waktu resetnya belum lewat.
export function usageHold(u, nowMs) {
  let hit = null;
  for (const [label, w] of [["sesi 5 jam", u?.session], ["minggu ini", u?.week]]) {
    if (typeof w?.used !== "number" || w.used < HOLD_AT || typeof w.resets !== "number" || w.resets * 1000 <= nowMs) continue;
    if (!hit || w.resets > hit.resets) hit = { label, used: Math.round(w.used), resets: w.resets };
  }
  return hit;
}

// SISA KUOTA: task ini baru jalan di 24 jam terakhir sebelum kuota mingguan reset, kalau kuotanya masih ada (yang gak
// kepakai hangus). Satu-satu, dan sesi 5 jam disisakan buat kamu. "" = boleh jalan, selain itu alasannya.
const SPARE_MS = 86400000, SPARE_WEEK = 85, SPARE_SESSION = 70;
export function spareWait(u, nowMs) {
  const w = u?.week, s = u?.session;
  if (typeof w?.used !== "number" || typeof w.resets !== "number" || w.resets * 1000 <= nowMs) return "Sisa kuota: nunggu data usage Claude";
  if (w.resets * 1000 - nowMs > SPARE_MS) return `Sisa kuota: mulai dicek ${fmtClock(w.resets - SPARE_MS / 1000, nowMs)}, 24 jam sebelum reset`;
  if (w.used >= SPARE_WEEK) return `Sisa kuota: minggu ini udah ${Math.round(w.used)}%, nunggu minggu depan`;
  if (s?.used >= SPARE_SESSION && s.resets * 1000 > nowMs) return `Sisa kuota: sesi 5 jam udah ${Math.round(s.used)}%, dicek lagi setelah reset ${fmtClock(s.resets, nowMs)}`;
  return "";
}

// Balasan agent yang baris terakhirnya pertanyaan: kemungkinan dia nunggu jawaban, bukan kelar.
// Penutup markdown (**, _, `, kurung, kutip) di ujung baris diabaikan.
export function asksBack(text) {
  const lines = String(text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const last = (lines.pop() ?? "").replace(/[\s*_`"'”’)\]]+$/u, "");
  return /[?？]$/.test(last);
}

// Tombol jawaban cepat buat kartu PERLU JAWABAN, dari pertanyaan agent. [] = gak ada yang jelas (kotak isian tetap ada).
//  1. pilihan bernomor/berhuruf tepat sebelum pertanyaan yang minta milih ("1. ...", "B) ...", "- **A.** ...")
//  2. "X atau Y?" / "X or Y?" (juga "A, B, atau C?") di kalimat terakhir
//  3. pertanyaan ya/gak ("Mau lanjut?", "Should I commit?")
const plain = (s) => String(s ?? "").replace(/[*_`]+/g, "").replace(/\s+/g, " ").trim();
const ASK_LEAD = /^(?:(?:jadi|oke|ok|terus|nah|kalau gitu|kalau begitu|so|then)[, ]+)?(?:kamu |anda |lo |lu )?(?:mau|maunya|apakah|boleh|perlu|sebaiknya|enaknya|lebih baik|lebih suka|prefer|should i|do you want(?: me)? to|would you like(?: me)? to|would you prefer|shall i|want me to|do you prefer)\s+/i;
const PICK_LEAD = /^(?:pakai|pake|pilih|ambil|use|go with)\s+/i;
const PICKS = /pilih|yang mana|mana yang|opsi|nomor|which|option|prefer/i;
const YES_NO = /^(?:(?:kamu|anda|lo|lu)\s+)?(?:mau|apakah|apa|boleh|perlu|lanjut|bisa|oke|setuju|saya|aku|(?:gimana|bagaimana) kalau|should|do you|shall|want|would you|can i|may i|is it ok|is that ok|ready|siap)\b/i;
// Awal pertanyaannya bisa di tengah kalimat: "Setelah dicoba dan cocok, boleh saya commit?"
const MID_ASK = /^.*?,\s+(?=(?:(?:kamu|anda) )?(?:mau|maunya|apakah|boleh|perlu|sebaiknya|setuju|should i|do you want|shall i|would you|can i|may i)\b)/i;
// Minta isian ("berapa batasnya?"): ya/gak gak menjawabnya, jadi sarannya nyerahin ke staf.
const OPEN_ASK = /(?:^|\s)(?:berapa|kapan|siapa|mana|(?:gimana|bagaimana)(?!\s+kalau)|kenapa|mengapa)\b|\sapa\b|(?:^|\band )(?:what|which|how|when|where|who)\b/i;
const OPTION = /^(?:[-*•]\s+)?(?:\*\*|__)?(?:opsi |option |pilihan )?([1-9]|[A-Ea-e])(?:\*\*|__)?[.):](?:\*\*|__)?\s+(.+)$/i;

// Pertanyaannya aja dari balasan yang diakhiri pertanyaan: kalimat tanya di ujungnya, plus pilihannya kalau disuruh milih.
// Pertanyaan yang pendek banget ("Lanjut?") dibawa bareng kalimat sebelumnya, biar jelas lanjut apa.
export function questionOf(text) {
  const lines = String(text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return "";
  const clean = (s) => s.replace(/\*\*|`/g, "").replace(/^(?:#+|[-*•>])\s+/, "").trim();
  const parts = clean(lines[lines.length - 1]).split(/(?<=[.!?？])\s+(?=["'“(]?\p{Lu})/u);
  let from = parts.length - 1;
  while (from > 0 && /[?？]["'”)]*$/.test(parts[from - 1])) from--;
  if (parts.slice(from).join(" ").length < 25 && from > 0) from--;
  let ask = parts.slice(from).join(" ");
  const before = lines.slice(-13, -1), opts = before.filter((l) => OPTION.test(l)).slice(-5);
  if (PICKS.test(lines[lines.length - 1]) && opts.length >= 2) return [...opts.map((l) => cut(clean(l), 160)), ask.slice(-600)].join("\n");
  if (ask.length < 25 && before.length) ask = `${clean(before[before.length - 1]).slice(-300)}\n${ask}`;
  return ask.slice(-600);
}
export function answerChoices(text) {
  const lines = String(text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const last = plain(lines[lines.length - 1]).replace(/[?？\s]+$/u, "");
  if (PICKS.test(last)) {
    const opts = [];
    for (const l of lines.slice(-13, -1)) {
      const m = OPTION.exec(l);
      if (m) opts.push(`${m[1]}. ${plain(m[2])}`.slice(0, 300));
    }
    if (opts.length >= 2) return opts.slice(-5);
  }
  const whole = last.split(/[.!:;]\s+/).pop() ?? "", sentence = YES_NO.test(whole) ? whole : whole.replace(MID_ASK, "");
  const parts = sentence.replace(ASK_LEAD, "").split(/\s+(?:atau|or)\s+/i);
  if (parts.length >= 2 && parts.length <= 4 && parts[0]) {
    const list = parts[0].split(/,\s*/); // "A, B, atau C"
    const head = list[0].replace(PICK_LEAD, ""), words = head.split(/\s+/);
    const n = Math.max(1, Math.min(4, parts[1].split(/\s+/).length));
    const first = words.length > 6 ? words.slice(-n).join(" ") : head;
    const all = [first, ...list.slice(1), ...parts.slice(1)].map((s) => s.replace(PICK_LEAD, "").replace(/^[,\s]+|[,\s]+$/g, "")).filter(Boolean);
    if (all.length >= 2 && all.every((s) => s.length <= 60)) return all.slice(0, 5);
  }
  if (OPEN_ASK.test(sentence)) return ["Pakai saranmu aja"];
  if (YES_NO.test(sentence)) return ["Ya, lanjut", "Gak usah"];
  return [];
}

// HASIL buat agent yang gak punya hook Stop (Codex, dll., atau Claude tanpa hook): baris terakhir layarnya (hc read).
// Garis bingkai dan baris kosong dibuang. Gak dipakai buat deteksi nanya balik/error: isinya bisa kecampur prompt.
const BORDER = /^[\s─━│┃╭╮╰╯┌┐└┘├┤┬┴┼═║╔╗╚╝▀▄█░▒▓▔▁·•=~_-]+$/u;
const SCREEN_AFTER = 20000; // Claude: tunggu hook-nya selama ini sebelum pakai layar
export function screenText(raw) {
  const lines = String(raw ?? "").replace(/\r/g, "").split("\n").map((l) => l.replace(/\s+$/, "")).filter((l) => l.trim() && !BORDER.test(l));
  return lines.slice(-40).join("\n").slice(-4000).trim();
}

// Isi yang dikirim ke agent. "Bawa hasil" (carry): hasil task yang ditunggu (SETELAH) ditempel di bawahnya.
// `paths`: jalur gambar lampirannya (bawaan: di komputer ini).
export function promptOf(t, byId, paths) {
  const dep = t.carry && t.after ? byId.get(t.after) : null;
  const res = String(dep?.result ?? "").trim();
  return res ? `${textOf(t, paths)}\n\nHasil task sebelumnya ("${String(dep.title).slice(0, 80)}"):\n\n${res}` : textOf(t, paths);
}
// Prompt buat terminal `address`. Terminal di mesin lain (vps/t7) gak bisa membuka file di komputer ini: gambarnya
// dikirim ke sana dulu (hc put), yang ditulis jalur di mesin itu.
async function promptFor(t, address, byId) {
  const files = imagesOf(t);
  if (!files.length || !String(address).includes("/")) return promptOf(t, byId);
  const paths = [];
  for (const f of files) {
    const r = await hc(["put", address, `${appHome()}/${f}`, "--json"]).catch(() => null);
    let p = null;
    try { p = r?.code === 0 ? JSON.parse(r.stdout).path : null; } catch {}
    if (p) paths.push(p);
  }
  return promptOf(t, byId, paths);
}

// CEK otomatis: perintah (mis. `npm test`) yang dijalankan di folder agent setelah dia berhenti.
// Lolos (kode 0) = kelar. Gagal = output-nya dikirim balik ke agent buat dibenerin, paling banyak CHECK_FIXES kali.
export const CHECK_FIXES = 3;
const CHECK_TIMEOUT = 600000; // 10 menit, batas exec Herdr
export const tailOf = (text, lines = 60, chars = 3000) => {
  const s = String(text ?? "").replace(/\r/g, "").split("\n").slice(-lines).join("\n").trim();
  return s.length > chars ? `…${s.slice(-chars)}` : s;
};
// Cara menjalankan perintah cek: sh di Linux/macOS dan di mesin lain; di Windows PowerShell, atau WSL kalau folder
// agent-nya jalur WSL (Claude Code jalan di WSL).
export function checkCommand(cmd, cwd, platform, machine) {
  if (machine || platform !== "windows") return { cmd: "sh", args: ["-c", cmd], cwd };
  if (cwd && cwd.startsWith("/")) return { cmd: "wsl.exe", args: ["--cd", cwd, "-e", "sh", "-c", cmd], cwd: null };
  return { cmd: "powershell.exe", args: ["-NoProfile", "-NonInteractive", "-Command", cmd], cwd };
}
export const fixPrompt = (t, r) => `Cek otomatis \`${t.check}\` gagal (kode ${r.code}). Perbaiki sampai cek itu lolos. Output terakhirnya:\n\n\`\`\`\n${tailOf(`${r.stdout ?? ""}\n${r.stderr ?? ""}`)}\n\`\`\``;

// GABUNG bentrok: agent membereskannya di worktree-nya sendiri, repo utama gak disentuh.
const MERGE_FIXES = 2;
export const mergePrompt = (t, r) => `Branch ini (${t.wtBranch}) mau digabung ke ${r.into}, tapi bentrok di:\n${r.conflict.slice(0, 50).join("\n")}\n\n`
  + `Jalankan \`git merge ${r.into}\` di folder ini, bereskan semua konfliknya tanpa membuang perubahan dari salah satu sisi, lalu commit. Jangan ubah branch ${r.into}.`;

// Jadwal: task di Antrean dengan `startAt` pindah sendiri ke "Sedang dikerjakan" waktu jamnya tiba.
// Dengan `repeat`, task itu jadi jadwal: tiap jamnya tiba, salinannya dijalankan dan jadwalnya maju ke hari berikutnya.
export const REPEATS = { harian: "tiap hari", kerja: "hari kerja" };
export function parseClock(s) {
  const m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(String(s ?? ""));
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}
// Waktu (ms) berikutnya setelah `fromMs` dengan jam `atTime` ("HH:MM", waktu lokal). Hari kerja = Senin sampai Jumat.
export function nextRun(atTime, repeat, fromMs) {
  const [h, m] = String(atTime).split(":").map(Number);
  const d = new Date(fromMs);
  d.setHours(h, m, 0, 0);
  if (d.getTime() <= fromMs) d.setDate(d.getDate() + 1);
  if (repeat === "kerja") while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  d.setHours(h, m, 0, 0); // pergantian jam musim panas
  return d.getTime();
}
// Hasil dari satu kali jalan, dibuang waktu task dijalankan (lagi). Sama persis dengan RUNTIME di company-kanban/main.js (dicek v32.test.js).
export const RUNTIME = ["sentAt", "agent", "seen", "byTab", "oldPanes", "finishedAt", "preIdx", "prevSaved", "prevModel", "prevEffort", "tries", "failed", "failedAt", "overdue", "result", "resultWanted", "resultAt",
  "startedAt", "stopWanted", "stopped", "asking", "askingSince", "askedMs", "held", "noHold", "notifyDone", "cost", "tokens", "costStart", "tokStart",
  "checkWanted", "checking", "checkAt", "checkRounds", "checkOk", "checkLog", "idleAt", "fixAt", "overCost", "resultFrom", "choices", "question", "diff", "git", "logged", "agentName", "ranModel",
  "reviewing", "reviewSkip", "reviewRounds", "reviewOk", "reviewErr", "reviewLog", "reviewCost", "mergeWanted", "merging", "mergeNext", "mergeRounds", "mergeErr", "merged", "dropWanted",
  "answered", "fromSpare", "splitWanted", "plan", "planErr", "planCost", "prWanted", "prBusy", "prUrl", "prDraft", "prState", "prCi", "trashWanted", "trashTries", "trashed", "duelWon", "duelLost", "impact", "impactWanted"];
// Jalankan (atau ulangi) task: sama dengan KERJAKAN dan ULANGI di dialog kanban.
export function startTask(t, note, now) {
  for (const k of [...RUNTIME, "restore"]) delete t[k];
  if (t.column === "todo") for (const k of ["startAt", "atTime", "repeat", "runNow", "spare"]) delete t[k];
  t.column = "doing"; t.startedAt = now; t.note = note;
}
const COPY = ["review", "app", "appName", "title", "detail", "space", "spaceName", "model", "effort", "priority", "limitMin", "limitStop", "costMax", "check", "worktree", "target", "targetName", "images"];
export function runCopy(t, at) {
  const c = { id: `k${at.toString(36)}${Math.random().toString(36).slice(2, 5)}`, column: "doing", created: at, order: at, startedAt: at, fromRepeat: t.id,
    note: `Dari jadwal ${REPEATS[t.repeat] ?? ""} ${t.atTime ?? ""}, nunggu dikirim…`.replace(/\s+/g, " ") };
  for (const k of COPY) if (t[k] !== undefined) c[k] = t[k];
  return c;
}

// Notifikasi ke HP: shared("pixel-hq.push") = { url, mode: "away" (bawaan: cuma kalau jendela Herdr gak dilihat) | "always" }.
// Lewat curl (ada di Linux, macOS, dan Windows 10+). Format dari alamatnya: Discord, Slack, Telegram, selain itu ntfy.
export function pushArgs(url, n) {
  const u = String(url ?? "").trim(), title = String(n?.title ?? "Pixel HQ").slice(0, 200), body = String(n?.body ?? "").slice(0, 1500);
  const base = ["-fsS", "-m", "10", "-X", "POST"];
  // JSON-nya ASCII semua (\uXXXX): curl Windows yang lama membaca argumen pakai code page, huruf non-ASCII bisa rusak
  const ascii = (x) => JSON.stringify(x).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  const json = (obj, to) => [...base, "-H", "Content-Type: application/json", "--data-raw", ascii(obj), to];
  if (/^https:\/\/(?:[\w-]+\.)?discord(?:app)?\.com\/api\/webhooks\//i.test(u)) return json({ content: `**${title}**\n${body}`.slice(0, 1900) }, u);
  if (/^https:\/\/hooks\.slack\.com\//i.test(u)) return json({ text: `*${title}*\n${body}` }, u);
  const tg = /^(https:\/\/api\.telegram\.org\/bot[^/?#]+\/sendMessage)\?(?:[^#]*&)?chat_id=([^&#]+)/i.exec(u);
  if (tg) return json({ chat_id: decodeURIComponent(tg[2]), text: `${title}\n${body}` }, tg[1]);
  const tag = n?.level === "error" ? "x" : n?.level === "warning" ? "warning" : "white_check_mark";
  const sep = u.includes("?") ? "&" : "?";
  return [...base, "-H", "Content-Type: text/plain; charset=utf-8", "--data-raw", body || title,
    `${u}${sep}title=${encodeURIComponent(title)}&priority=${n?.level === "error" ? "high" : "default"}&tags=${tag}`];
}

// Riwayat (rekap): satu entri per kali jalan (id + waktu kirim), disimpan 90 hari, dijaga di bawah 1 MiB (batas readTextFile).
export const HISTORY_DAYS = 90;
const HISTORY_MAX = 2000, HISTORY_BYTES = 900000;
export function historyEntry(t, outcome, now) {
  const end = t.finishedAt ?? t.failedAt ?? now;
  const e = { id: t.id, run: t.sentAt ?? t.startedAt ?? end, at: end, title: String(t.title ?? "").slice(0, 100), space: t.spaceName ?? "", outcome };
  if (t.sentAt) e.ms = Math.max(0, end - t.sentAt - (t.askedMs ?? 0));
  if (t.agentName) e.staff = t.agentName;
  const model = t.ranModel ?? t.model;
  if (model) e.model = model;
  if (typeof t.cost === "number") e.cost = t.cost;
  if (typeof t.tokens === "number") e.tokens = t.tokens;
  if (t.reviewCost) e.cost = Math.round(((e.cost ?? 0) + t.reviewCost) * 10000) / 10000;
  if (t.check) e.check = t.checkOk ? "lolos" : "gagal";
  if (t.reviewOk) e.review = "lolos"; else if (t.reviewRounds) e.review = "gagal";
  const fixes = (t.checkRounds ?? 0) + (t.reviewRounds ?? 0);
  if (fixes) e.fixes = fixes;
  if (t.source) e.source = t.source;
  if (t.diff) e.diff = t.diff;
  return e;
}
export function addHistory(h, entries, now) {
  const runs = Array.isArray(h?.runs) ? h.runs.filter((r) => r && typeof r === "object") : [];
  const seen = new Set(runs.map((r) => `${r.id}:${r.run}`));
  const fresh = [];
  for (const e of entries) { const k = `${e.id}:${e.run}`; if (!seen.has(k)) { runs.push(e); fresh.push(e); seen.add(k); } }
  const score = addScore(h, fresh, runs, now);
  const cut = now - HISTORY_DAYS * 86400000;
  let out = runs.filter((r) => (r.at ?? 0) >= cut).slice(-HISTORY_MAX);
  while (out.length > 10 && JSON.stringify(out).length > HISTORY_BYTES) out = out.slice(Math.ceil(out.length / 10));
  return { v: 1, runs: out, score };
}

// Task dari terminal (pixel-hq-task) masuk lewat pixel-hq-kanban-inbox.json: daftar task yang cuma ditulis perintah itu.
// Yang udah diambil dicatat di `imported` (id) di file papan, jadi task yang kamu hapus gak muncul lagi,
// dan pixel-hq-task membuang entri yang udah diambil dari inbox.
export const MAX_IMPORTED = 500;
const INBOX_MAX_AGE = 7 * 86400000;
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
function spaceFor(e, sps, pns) {
  if (e.spaceName) {
    const want = String(e.spaceName).trim().toLowerCase();
    const s = sps.find((x) => String(x.name ?? "").toLowerCase() === want);
    if (s) return { sp: s };
  }
  if (e.fromTerminal) {
    // dijalankan dari terminal Herdr: masuk ke space terminal itu
    const p = pns.find((x) => x.terminal === e.fromTerminal);
    const s = p && sps.find((x) => (x.tabs ?? []).some((tb) => tb.id === p.tab));
    if (s) return { sp: s, missed: Boolean(e.spaceName) };
  }
  const s = sps.find((x) => x.active) ?? sps[0];
  return s ? { sp: s, missed: Boolean(e.spaceName) } : null;
}
export function importInbox(d, entries, sps, pns, now) {
  if (!Array.isArray(entries)) return 0;
  const seen = new Set([...(Array.isArray(d.imported) ? d.imported : []), ...d.tasks.map((t) => t.id)]);
  let added = 0;
  for (const e of entries) {
    if (!e || typeof e.id !== "string" || !/^[\w-]{1,40}$/.test(e.id) || seen.has(e.id)) continue;
    if (typeof e.created === "number" && now - e.created > INBOX_MAX_AGE) continue; // pixel-hq-task juga membuangnya
    const title = str(e.title, 2000);
    const where = title ? spaceFor(e, sps, pns) : null;
    if (title && !where) continue; // belum ada space sama sekali: coba lagi nanti
    seen.add(e.id);
    d.imported = [...(Array.isArray(d.imported) ? d.imported : []), e.id].slice(-MAX_IMPORTED);
    if (!title) continue;
    const at = now + added;
    const t = { id: e.id, title, detail: str(e.detail, 8000), space: where.sp.id, spaceName: where.sp.name, column: e.column === "doing" ? "doing" : "todo", created: at, order: at, source: e.source === "hp" ? "hp" : "terminal" };
    const from = t.source === "hp" ? "HP" : "terminal";
    if (MODELS.includes(e.model)) t.model = e.model;
    if (EFFORTS.includes(e.effort)) t.effort = e.effort;
    if (e.priority === "tinggi" || e.priority === "rendah") t.priority = e.priority;
    if (Number.isInteger(e.limitMin) && e.limitMin > 0 && e.limitMin <= 1440) t.limitMin = e.limitMin;
    if (typeof e.costMax === "number" && e.costMax > 0 && e.costMax <= 1000) t.costMax = Math.round(e.costMax * 100) / 100;
    if (e.limitStop === true && (t.limitMin || t.costMax)) t.limitStop = true;
    const check = str(e.check, 500);
    if (check) t.check = check;
    if (e.worktree === true) t.worktree = true;
    if (e.review === true) t.review = true;
    if (typeof e.app === "string" && /^[a-z0-9_-]{1,40}$/.test(e.app)) { t.app = e.app; t.appName = e.app; }
    if (e.spare === true) { t.spare = true; t.column = "todo"; }
    const clock = parseClock(e.atTime);
    if (clock) { t.atTime = clock; if (REPEATS[e.repeat]) t.repeat = e.repeat; t.startAt = nextRun(clock, t.repeat, now); t.column = "todo"; }
    const missed = where.missed ? ` (space "${str(e.spaceName, 60)}" gak ada, masuk ke ${where.sp.name})` : "";
    if (t.column === "doing") { t.startedAt = at; t.note = `Dari ${from}, nunggu dikirim ke agent…${missed}`; }
    else if (t.startAt) t.note = `Dijadwalkan dari ${from}: ${t.repeat ? `${REPEATS[t.repeat]} ${t.atTime}` : fmtClock(t.startAt / 1000, now)}${missed}`;
    else t.note = `Ditambah dari ${from}${missed}`;
    d.tasks.push(t);
    added++;
  }
  return added;
}

// Perubahan satu task dari `a` ke `b`: kunci yang diisi/diubah dan kunci yang dibuang. null kalau sama.
export function patchOf(a, b) {
  const set = {}, del = [];
  for (const k of Object.keys(b)) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) set[k] = b[k];
  for (const k of Object.keys(a)) if (!(k in b)) del.push(k);
  return Object.keys(set).length || del.length ? { set, del } : null;
}

// SAMPAH: task yang dihapus disimpan di `trash` (file papan yang sama) selama TRASH_DAYS hari, bisa dipulihkan dari dialog.
// Yang nunggu task itu dilepas, dan dicatat di `waiters` biar tersambung lagi waktu dipulihkan.
// trashTasks sama dengan company-kanban/main.js (tests/js/trash.test.js membandingkan keduanya).
export const TRASH_DAYS = 30;
export function trashTasks(d, ids, now, unlink = true) {
  const gone = d.tasks.filter((t) => ids.includes(t.id));
  if (!gone.length) return;
  d.tasks = d.tasks.filter((t) => !ids.includes(t.id));
  const trash = (Array.isArray(d.trash) ? d.trash : []).filter((x) => !ids.includes(x.id));
  for (const t of gone) {
    const waiters = [];
    if (unlink) for (const x of d.tasks) if (x.after === t.id) { waiters.push({ id: x.id, ...(x.carry ? { carry: true } : {}) }); delete x.after; delete x.afterTitle; delete x.carry; }
    trash.push({ ...t, deletedAt: now, ...(waiters.length ? { waiters } : {}) });
  }
  d.trash = trash;
}
export function purgeTrash(d, now) {
  if (!Array.isArray(d.trash)) return false;
  const keep = d.trash.filter((t) => now - t?.deletedAt < TRASH_DAYS * 86400000);
  if (keep.length === d.trash.length) return false;
  d.trash = keep;
  return true;
}

// Terapkan perubahan mesin ke isi file yang lebih baru (yang barusan ditulis dialog kanban).
// Task yang dihapus, dipindah kolom, atau diulang sejak mesin membacanya dilewati: pilihan kamu menang.
// Perubahan lain dari dialog (prioritas, urutan, STOP) tetap ada, karena cuma kunci yang diubah mesin yang ditimpa.
// Task baru dari mesin (dari terminal, salinan jadwal) ditambahkan kalau belum ada, dan daftar `imported` digabung.
// `gone`: task Antrean yang dihapus dari HP (masuk Sampah); yang keburu dijalankan dibiarkan.
// `trashed`: isi Sampah versi mesin, buat mempertahankan `waiters` (patch di atas udah melepas `after`-nya).
export function mergeInto(fresh, patches, added = [], imported = null, gone = [], trashed = []) {
  if (!Array.isArray(fresh.tasks)) fresh.tasks = [];
  for (const { id, before, patch } of patches) {
    const cur = fresh.tasks.find((x) => x.id === id);
    if (!cur || cur.column !== before.column || cur.startedAt !== before.startedAt) continue;
    for (const k of patch.del) delete cur[k];
    Object.assign(cur, patch.set);
  }
  const drop = gone.filter((id) => fresh.tasks.some((x) => x.id === id && x.column === "todo"));
  trashTasks(fresh, drop, Date.now());
  for (const t of trashed) {
    const x = drop.includes(t.id) && fresh.trash.find((y) => y.id === t.id);
    if (x && t.waiters) x.waiters = t.waiters;
  }
  for (const t of added) if (!fresh.tasks.some((x) => x.id === t.id)) fresh.tasks.push(t);
  if (Array.isArray(imported) && imported.length) {
    fresh.imported = [...new Set([...(Array.isArray(fresh.imported) ? fresh.imported : []), ...imported])].slice(-MAX_IMPORTED);
  }
  return fresh;
}

const parse = (r) => { try { return r ? JSON.parse(r) : null; } catch { return null; } };
const readJson = async (path) => parse(await readTextFile(path).catch(() => null));

export class KanbanEngine {
  // sleep: jeda (cx.sleep), biar pekerjaan panjang gak menahan jendela Herdr
  constructor(sleep = () => Promise.resolve()) {
    this.sleep = sleep;
    this.photo = null; // foto dari HP yang lagi diambil (satu task sekaligus): { id, done, images, why }
    this.tpl = { at: 0, list: [] };
    this.others = { at: 0, list: [] };
    this.busy = false; this.counts = { todo: 0, doing: 0, failed: 0, asking: 0, held: 0, checking: 0 }; this.reads = new Map();
    this.checks = new Map(); // cek yang lagi jalan: `${id}:${sentAt}:${putaran}` -> { at, done, result }
    this.testedPush = 0;
    this.merge = null; // GABUNG yang lagi jalan (satu-satu): { id, done, result }
    this.pr = null;    // BUAT PR, sama
    this.maps = new Map(); // PETA KODE: "mesin|folder" -> { at, graph, why }, dibangun satu-satu di belakang
    this.mapBusy = false; this.mapSeen = new Set();
    this.prAt = new Map(); // id task -> kapan keadaan PR-nya terakhir dicek
    this.hp = new HpLink({
      get: (topic) => { const x = shared("pixel-hq.hp-last"); return x?.topic === topic ? x.id : null; },
      set: (topic, id) => setShared("pixel-hq.hp-last", { topic, id }),
      count: (x) => (x ? setShared("pixel-hq.hp-sent", x) : shared("pixel-hq.hp-sent")),
    });
    this.news = []; this.acks = []; this.loud = new Set(); this.rung = new Set(); this.hpSig = ""; this.hpAt = 0; this.hpBusy = false; this.hpForce = false;
    this.crewSig = ""; this.dirSig = ""; this.hpSeen = 0; this.since = new Map(); // since: alamat staf -> { status, at }, buat gambar staf di HP
    this.scored = false;
  }

  // Isi file state (JSON), dibaca ulang paling cepat tiap `maxAge` ms. 0 = selalu baca.
  // `machine`: dari mesin lain (space di `hc machine`), lewat exec di sana.
  async state(rel, maxAge = 0, machine = null) {
    const key = `${machine ?? ""}\n${rel}`, c = this.reads.get(key), now = Date.now();
    if (maxAge && c && now - c.at < maxAge) return c.value;
    const value = parse(machine ? await this.remote(machine, rel) : await readState(rel, maxAge).catch(() => null));
    this.reads.set(key, { at: now, value });
    if (this.reads.size > 200) this.reads.delete(this.reads.keys().next().value);
    return value;
  }

  async remote(machine, rel) {
    const r = await exec("sh", ["-c", 'cat "$HOME/.local/state/pixel-hq/$1" 2>/dev/null', "sh", rel], { on: machine, timeout: 8000 }).catch(() => null);
    return r && r.code === 0 && r.stdout?.trim() ? r.stdout : null;
  }

  // Layar terminal (hc read), buat HASIL agent yang gak punya hook. "" kalau gak kebaca.
  async screen(addr) { return screenText(await this.rawScreen(addr, 80)); }
  async rawScreen(addr, lines = 0) {
    const r = await hc(["read", addr, "--json", ...(lines ? ["--lines", String(lines)] : [])]).catch(() => null);
    if (!r || r.code !== 0 || !r.stdout) return "";
    try { const j = JSON.parse(r.stdout); if (typeof j?.text === "string") return j.text; } catch {}
    return r.stdout;
  }

  // ---- staf buat aplikasi HP
  // Isi satu staf: dialognya kalau lagi nunggu kamu, selain itu balasan terakhir (hook Claude) atau layarnya.
  async staff(a, machine, now) {
    const r = await hc(["get", a.address, "--json"]).catch(() => null), x = (r?.code === 0 && parse(r.stdout)) || {};
    const claude = isClaude(a), status = String(x.status?.state ?? a.status ?? "idle"), screen = await this.rawScreen(a.address);
    let text = "";
    if (claude && (status === "idle" || status === "done")) text = str((await this.state(lastOf(a.address), 0, machine))?.text, 4000);
    return staffView({ addr: a.address, name: staffName(a), program: a.program?.name ?? a.app ?? "", status, kind: x.status?.kind, claude, screen, cols: x.cols, folder: folderAt(a.address), text: text || screenText(screen) }, now);
  }
  // Balasan atau pilihan dialog dari HP. Terminalnya dibaca lagi: isinya harus sama dengan yang dilihat di HP.
  async answerStaff(c, a, machine, now, ack) {
    const { d } = await this.staff(a, machine, now), who = staffName(a);
    if (d.k !== c.k) { ack("Isinya udah berubah, cek lagi"); return; }
    const press = (args) => hc(args).then((r) => r?.code === 0, () => false);
    if (c.c === "pesan") {
      if (d.s === "working" || d.s === "blocked") { ack(d.s === "working" ? `${who} lagi kerja` : `${who} nunggu pilihan, bukan pesan`); return; }
      if (await press(["send", a.address, c.x])) ack(`Dikirim ke ${who}`, true); else ack("Gagal kirim ke terminal staf");
      return;
    }
    const o = (d.o ?? []).find((x) => x[0] === c.n);
    if (!o) { ack("Pilihan itu cuma bisa dari komputer"); return; }
    if (o[2] && !c.x) { ack("Isi dulu jawabannya"); return; }
    if (!await press(["keys", a.address, String(c.n)])) { ack("Gagal menekan tombol di terminal staf"); return; }
    if (o[2]) {
      let ready = false;
      for (let i = 0; i < 15 && !ready; i++) { await this.sleep(80); ready = picked(await this.rawScreen(a.address), c.n); }
      if (!ready) { ack("Kolom isiannya gak kebuka, jawab di komputer"); return; }
      if (!await press(["send", "--force", a.address, c.x])) { ack("Gagal kirim ke terminal staf"); return; }
    }
    // dijawab dari notifikasi: kalau dia nanya lagi, kabari lagi
    const x = this.since.get(a.address);
    if (c.r && x) { x.told = false; x.at = now; }
    ack(`${who}: ${o[1].slice(0, 60)}`, true);
  }
  // Kabar staf di luar kanban, waktu kamu lagi gak di depan Herdr: nunggu kamu, atau selesai setelah kerja semenit lebih.
  // Ditunggu 10 detik dulu, biar yang cuma sebentar gak bunyi.
  staffNews(ag, now, away, machineOf) {
    for (const a of ag) {
      const x = this.since.get(a.address), asks = a.status === "blocked";
      if (!x || x.told || now - x.at < 10000 || a.status === "working" || (asks && !away)) continue;
      x.told = true;
      let sub = false; try { sub = Boolean(terminals().find((q) => q.address === a.address)?.parent); } catch {}
      if (sub || !away || (!asks && (x.mine || x.ran < 60000))) continue;
      const dir = leafOf(folderAt(a.address)), at = dir ? ` · ${dir}` : "";
      // re: { k, o }: bisa dibalas langsung dari notifikasinya (sidik isinya, dan pilihan jawabannya)
      const say = (t, b, l, re = {}) => { this.news = [...this.news, { t, b: b.replace(/\s+/g, " ").slice(0, 300), l, s: a.address, ...re }].slice(-10); };
      if (asks) hc(["get", a.address, "--json"]).then((r) => parse(r.stdout)?.status, () => null).then(async (q) => {
        const d = q?.kind === "question" ? (await this.staff(a, machineOf(a.address), now).catch(() => null))?.d : null;
        say(`${staffName(a)} nunggu kamu${at}`, askText(q?.kind, q?.msg), "warning", d?.h === "tanya" && !d.w && d.o?.length && JSON.stringify(d.o).length < 700 ? { k: d.k, o: d.o } : {});
      });
      else this.staff(a, machineOf(a.address), now).then(({ d }) => say(`${staffName(a)} selesai${at}`, d.r ?? "", "info", { k: d.k }), () => {});
    }
  }
  async templates(now) {
    if (now - this.tpl.at > 15000) {
      const l = (await readJson(tplFile()))?.templates;
      this.tpl = { at: now, list: (Array.isArray(l) ? l : []).filter((x) => x && typeof x.name === "string" && x.name.trim() && x.f && typeof x.f === "object").slice(-12) };
    }
    return this.tpl.list;
  }
  // Agent selain Claude yang terpasang di komputer ini, buat pilihan di form HP: [[kunci, nama]]
  async otherAgents(now) {
    if (now - this.others.at > 300000) {
      const l = await knownAgents().catch(() => null);
      this.others = { at: now, list: (Array.isArray(l) ? l : []).filter((x) => x?.installed && x.run?.length && x.key !== "claude").slice(0, 6).map((x) => [x.key, cut(x.name, 20)]) };
    }
    return this.others.list;
  }
  // Ambil foto-foto satu task dari server ntfy, simpan sebagai lampiran.
  async fetchPhotos(list) {
    const out = [];
    await fs.mkdir(`${appHome()}/${IMG_DIR}`, { recursive: true }).catch(() => {});
    for (const g of list) {
      const b = await this.hp.photo(g, this.sleep), rel = `${IMG_DIR}/k-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`, path = `${appHome()}/${rel}`;
      await fs.writeFile(path, b);
      if ((await fs.readFile(path)).length !== b.length) throw new Error("gagal disimpan di komputer");
      out.push({ file: rel, w: g[3], h: g[4], bytes: b.length });
    }
    return out;
  }

  // Kirim notifikasi ke HP kalau diatur. `force`: tes dari dialog (abaikan mode, laporkan hasilnya).
  phone(n, force = false) {
    let cfg = null;
    try { cfg = shared("pixel-hq.push"); } catch {}
    const url = typeof cfg?.url === "string" ? cfg.url.trim() : "";
    if (!/^https?:\/\//i.test(url)) return null;
    if (!force && !this.away(cfg.mode)) return null;
    return exec("curl", pushArgs(url, n), { timeout: 15000 }).then((r) => r, (e) => ({ code: -1, stdout: "", stderr: String(e?.message ?? e) }))
      .then((r) => {
        if (force) try { setShared("pixel-hq.push-result", { at: Date.now(), ok: r.code === 0, msg: String(r.stderr ?? "").trim().split("\n").pop().slice(0, 160) }); } catch {}
        return r;
      });
  }

  // Papan ke aplikasi HP. Dikirim kalau ada yang berubah; yang gak mendesak dikumpulkan dulu (ntfy.sh membatasi 250 pesan sehari).
  async sendHp(tasks, cfg, now, crew, sps) {
    if (this.hpBusy) return;
    if (this.away(cfg.mode)) for (const t of tasks) if (t.asking && !t.failed) this.loud.add(`${t.id}:${t.resultAt ?? 0}`);
    for (const k of this.loud) if (!tasks.some((t) => t.asking && `${t.id}:${t.resultAt ?? 0}` === k)) this.loud.delete(k);
    // kabar yang bawa pilihan jawaban bisa panjang: yang gak muat di satu pesan ntfy ikut pesan berikutnya
    let room = 1500;
    const cutAt = this.news.findIndex((x, i) => (room -= sizeOf(x)) < 0 && i > 0), news = this.news.slice(0, cutAt < 0 ? 5 : Math.min(5, cutAt)), acks = this.acks.slice(0, 10);
    const use = usageOf(await this.state(USAGE, 20000), now), z = spaceNames(sps), y = (await this.templates(now)).map((x) => cut(x.name, 40)), g = await this.otherAgents(now);
    const snap = snapshot(tasks, { now, loud: this.loud, folderOf: folderAt, extra: { x: 35, z, f: crew, ...(y.length ? { y } : {}), ...(g.length ? { g } : {}), ...(use ? { u: use } : {}), ...(news.length ? { n: news } : {}), ...(acks.length ? { r: acks } : {}) } });
    const sig = JSON.stringify([snap.b.map(({ d, ...c }) => c), z, y, g]), crewSig = JSON.stringify(crew.map((x) => x.slice(0, 6))), dirSig = JSON.stringify([crew.map((x) => x[6]), snap.b.map((c) => c.d)]), rung = new Set(snap.b.filter((c) => c.l).map((c) => `${c.i}:${c.k}`)), ring = [...rung].some((k) => !this.rung.has(k));
    const urgent = news.length > 0 || acks.length > 0 || this.hpForce || ring;
    // Selama aplikasinya kebuka (HP-nya lapor tiap 4 menit), kartu dan staf yang berubah langsung dikirim. ntfy.sh membatasi 250
    // pesan sehari, jadi setelah LIVE_MAX dijarangkan, dan sisanya disimpan buat pertanyaan, kabar, dan jawaban perintah. Aplikasinya ketutup: staf ikut papan berikutnya, atau paling sering 10
    // menit sekali kalau ada widget di HP.
    const open = now - this.hpSeen < 300000, sent = this.hp.sentToday(now);
    const gap = sent >= SPARE_FROM ? 300000 : !open ? 20000 : sent < LIVE_MAX ? 2500 : 30000;
    const watching = crewSig !== this.crewSig && (open || (shared("pixel-hq.hp-widget") && now - this.hpAt >= 600000))
      || (dirSig !== this.dirSig && open && now - this.hpAt >= 30000); // agent bisa pindah folder terus: yang ini gak langsung
    if (!urgent && ((sig === this.hpSig && !watching) || now - this.hpAt < gap)) return;
    this.hpBusy = true;
    try {
      if (await this.hp.publish(snap, now)) {
        this.hpSig = sig; this.crewSig = crewSig; this.dirSig = dirSig; this.rung = rung; this.hpAt = now; this.hpForce = false;
        this.news = this.news.filter((x) => !news.includes(x)); this.acks = this.acks.filter((x) => !acks.includes(x));
      }
    } finally { this.hpBusy = false; }
  }
  // Keadaan tiap staf buat strip di HP. `since` dihitung sejak mesin ini melihat keadaannya berganti.
  // ran: lamanya kerja sebelum keadaan ini, mine: kerjanya buat task kanban (kabarnya udah dari kartunya).
  crew(ag, now, claimed) {
    for (const k of this.since.keys()) if (!ag.some((a) => a.address === k)) this.since.delete(k);
    return crewOf(ag.map((a) => {
      let x = this.since.get(a.address);
      if (x?.status !== a.status) this.since.set(a.address, x = { status: a.status, at: now, ran: x?.status === "working" ? now - x.at : 0, mine: a.status !== "working" && Boolean(x?.mine) });
      if (claimed.has(a.address)) x.mine = true;
      return { name: staffName(a), program: a.program?.key ?? a.program?.name ?? a.app ?? "", status: String(a.status ?? "idle"), since: x.at, addr: a.address, space: a.space_name, folder: folderAt(a.address) };
    }));
  }
  hpStatus(seen) {
    try {
      const old = shared("pixel-hq.hp-status") ?? {}, next = { online: this.hp.online, err: this.hp.sendErr || this.hp.err || "", seen: seen ?? old.seen ?? 0 };
      if (JSON.stringify(old) !== JSON.stringify(next)) setShared("pixel-hq.hp-status", next);
    } catch {}
  }
  // Jendela Herdr lagi gak kamu lihat (atau pengaturannya "selalu")
  away(mode) {
    if (mode === "always") return true;
    let w = null;
    try { w = window(); } catch {}
    return !(w?.active && w.visible !== false);
  }

  startCheck(key, t, cwd, machine) { return this.startJob(key, checkCommand(t.check, cwd, window()?.platform, machine), machine); }

  // Peta kode repo di folder `dir` (jalur graph.json), atau null kalau belum siap. Yang belum ada dibangun, yang udah lewat
  // semenit diperbarui, di belakang: task gak pernah nunggu ini.
  mapOf(dir, machine, now) {
    const c = mapCommand(dir, window()?.platform, machine);
    if (!c) return null;
    const key = `${machine ?? ""}|${dir}`, e = this.maps.get(key) ?? { at: 0, graph: null };
    this.maps.set(key, e);
    if (!this.mapBusy && now - e.at > (e.graph ? 60000 : 600000)) {
      e.at = now; this.mapBusy = true;
      exec(c.cmd, c.args, opts({ cwd: c.cwd, on: machine, timeout: CHECK_TIMEOUT })).then((r) => r, (x) => ({ code: null, stderr: String(x?.message ?? x) })).then((r) => {
        const m = parseMap(r);
        this.mapBusy = false; e.why = m.why;
        if (m.graph) { e.graph = m.graph; this.maps.set(`${machine ?? ""}|${m.main}`, e); }
        try { if (r.code !== 4 && shared("pixel-hq.map-status") !== m.why) setShared("pixel-hq.map-status", m.why); } catch {}
      });
    }
    return e.graph;
  }
  startJob(key, c, machine) {
    const job = { at: Date.now(), done: false, result: null };
    this.checks.set(key, job);
    exec(c.cmd, c.args, opts({ cwd: c.cwd, on: machine, timeout: CHECK_TIMEOUT }))
      .then((r) => r, (e) => ({ code: null, stdout: "", stderr: String(e?.message ?? e) }))
      .then((r) => { job.done = true; job.result = r; });
    return job;
  }

  async writeHistory(entries, now) {
    for (let i = 0; i < 3; i++) {
      const raw = await readTextFile(historyFile()).catch(() => null);
      const old = parse(raw), h = addHistory(old, entries, now);
      try { await writeTextFile(historyFile(), JSON.stringify(h), raw); } catch { continue; }
      this.showLevels(h.score, addHistory(old, [], now).score.trophies);
      return true;
    }
    return false;
  }

  // Level dan piala dibagi ke mod lain. Piala yang belum ada di `had` = baru: kasih tahu.
  showLevels(score, had) {
    const next = levelsOf(score);
    try { if (JSON.stringify(shared("pixel-hq.levels")) !== JSON.stringify(next)) setShared("pixel-hq.levels", next); } catch {}
    for (const t of next.trophies) if (!had[t.id]) try { notify({ title: "Piala baru buat kantor", body: t.name, level: "success", timeout: 12000 }); } catch {}
  }

  async tick() {
    if (this.busy) return false;
    this.busy = true;
    try {
      // tes notifikasi HP dari dialog kanban (tombol TES)
      try {
        const want = shared("pixel-hq.push-test");
        if (typeof want === "number" && want > this.testedPush && Date.now() - want < 60000) {
          this.testedPush = want;
          this.phone({ title: "Tes notifikasi Pixel HQ", body: "Kalau ini muncul di HP, notifikasi kanban udah nyambung.", level: "info" }, true);
        }
      } catch {}
      if (!this.scored) {
        // sekali waktu Herdr dibuka: level dari riwayat yang udah ada (riwayat versi lama dihitung dari isinya)
        this.scored = true;
        // pilihan hibernate/shutdown gak pernah terbawa dari Herdr yang dibuka sebelumnya
        try { for (const k of ["pixel-hq.power", "pixel-hq.note"]) if (shared(k)) setShared(k, null); setShared("pixel-hq.power-status", null); } catch {}
        const h = await readJson(historyFile());
        if (h) { const x = addHistory(h, [], Date.now()); this.showLevels(x.score, x.score.trophies); }
      }
      let hpCfg = null;
      try { hpCfg = shared("pixel-hq.hp"); } catch {}
      // "baru" = HUBUNGKAN HP di dialog. Kode buatan 3.0.0 di Herdr Windows 0.1.21 (huruf pemeriksanya salah) ikut diganti.
      if (typeof hpCfg?.code === "string" && !hpCfg.code.includes("@") && !parseCode(hpCfg.code)) { hpCfg = { ...hpCfg, code: newCode() }; setShared("pixel-hq.hp", hpCfg); }
      const hpOn = this.hp.sync(typeof hpCfg?.code === "string" ? hpCfg.code : null, Date.now());
      const raw = await readTextFile(file()).catch(() => null);
      let d;
      if (raw) { try { d = JSON.parse(raw); } catch { return false; } } // file rusak: jangan ditimpa
      else d = { tasks: [] }; // belum ada papan: bisa jadi dibuat kalau ada task dari terminal
      if (!Array.isArray(d.tasks)) return false;
      const before = new Map(raw ? JSON.parse(raw).tasks.map((t) => [t?.id, t]) : []); // salinan buat tahu apa yang diubah mesin
      const importedBefore = JSON.stringify(d.imported ?? []);
      const now = Date.now(), ag = agents(), name = staffName;
      let sps = [], pns = [];
      try { sps = spaces(); pns = panes(); } catch {}
      const byId = new Map(d.tasks.map((t) => [t.id, t]));
      const hold = usageHold(await this.state(USAGE, 20000), now);
      // staf yang lagi dipakai: task jalan yang sudah pegang staf, atau yang masih nunggu model/effort-nya dikembalikan
      const claimed = new Set(d.tasks.filter((t) => t.agent && ((t.column === "doing" && !t.failed) || t.restore?.length)).map((t) => t.agent));
      let changed = purgeTrash(d, now);
      const note = (t, n) => { if (t.note !== n) { t.note = n; changed = true; } };
      const tell = (n, quiet = false) => {
        try { notify(n); } catch {}
        this.phone(n);
        // `quiet`: aplikasi HP udah tahu sendiri dari kartunya (staf nanya balik)
        if (hpOn && !quiet && this.away(hpCfg.mode)) this.news = [...this.news, { t: n.title, b: String(n.body ?? "").slice(0, 200), l: n.level ?? "info" }].slice(-10);
      };
      // task berhenti (kelar, gagal, dihentikan): model/effort staf yang sempat diganti dikembalikan
      const giveBack = (t) => { const back = backOf(t); if (t.agent && back.length) t.restore = back; };
      const fail = (t, why) => {
        t.failed = why; t.failedAt = now; note(t, why); changed = true; giveBack(t);
        tell({ title: "Task gagal", body: `${t.title}: ${why}`, level: "error", timeout: 15000 });
      };
      const missed = (t, why) => { t.tries = (t.tries ?? 0) + 1; changed = true; if (t.tries >= MAX_TRIES) fail(t, `${why} (${MAX_TRIES}x)`); else note(t, `${why}, nyoba lagi…`); };
      // mesin tempat space task itu (null = komputer ini), atau dari alamat terminalnya ("mesin/t7")
      const machineOf = (t, addr = t.agent) => {
        const m = sps.find((s) => s.id === t.space)?.machine;
        if (m) return m;
        const a = String(addr ?? "");
        return a.includes("/") ? a.slice(0, a.lastIndexOf("/")) : null;
      };
      // folder kerja staf: label statusline (agent.cwd), lalu folder panel-nya
      const cwdOf = (addr) => {
        const a = ag.find((x) => x.address === addr);
        return labelsOf(addr)["agent.cwd"] || (a && pns.find((p) => p.pane === a.pane)?.cwd) || null;
      };
      // folder space: tempat terminal barunya mulai, atau folder terminal pertamanya
      const spaceCwd = (t) => {
        const s = sps.find((x) => x.id === t.space);
        if (s?.folder) return s.folder;
        const tabs = new Set((s?.tabs ?? []).map((x) => x.id));
        return pns.find((p) => tabs.has(p.tab) && p.cwd)?.cwd ?? null;
      };
      // folder repo buat space itu. Folder kerja agent-nya ikut dicoba: di Windows, repo di WSL cuma ketahuan dari situ.
      const repoDir = (t) => firstRepo([spaceCwd(t), ...ag.filter((a) => a.space === t.space && !inWorktree(a)).map((a) => cwdOf(a.address))], machineOf(t));
      // PETA KODE (graphify): "mati", "agent" (petunjuknya juga ditempel di prompt), atau kosong = nyala
      let mapMode = null;
      try { mapMode = shared("pixel-hq.map"); } catch {}
      const mapOn = mapMode !== "mati";
      const hintFor = (dir, m) => { const g = mapOn && dir ? this.mapOf(dir, m, now) : null; return g && mapMode === "agent" ? mapHint(g) : ""; };
      // DAMPAK: siapa yang memakai fungsi yang diubah task ini. true = udah dihitung (kosong = gak ada, atau petanya belum ada)
      const impacted = (t) => {
        if (!t.impactWanted) return true;
        const key = `${t.id}:${t.sentAt}:dampak`, m = machineOf(t);
        let job = this.checks.get(key);
        if (!job) {
          const c = mapOn ? impactCommand(t.git, window()?.platform, m) : null;
          if (c) job = this.startJob(key, c, m);
        }
        if (job && !job.done) return false;
        this.checks.delete(key); delete t.impactWanted; t.impact = parseImpact(job?.result); changed = true;
        return true;
      };
      // biaya/token task = angka sesi staf sekarang dikurangi angka waktu task dikirim (sesi baru = mulai dari 0)
      const trackMeter = (t) => {
        if (!t.agent || t.costStart == null) return;
        const m = meterOf(t.agent);
        if (m.cost != null) { const c = Math.round((m.cost >= t.costStart ? m.cost - t.costStart : m.cost) * 10000) / 10000; if (t.cost !== c) { t.cost = c; changed = true; } }
        if (m.tok != null) { const k = Math.round(m.tok >= (t.tokStart ?? 0) ? m.tok - (t.tokStart ?? 0) : m.tok); if (t.tokens !== k) { t.tokens = k; changed = true; } }
      };
      // staf gak nunggu jawaban lagi: lamanya nunggu dicatat, biar gak dihitung ke batas waktu dan durasi
      const endAsking = (t) => {
        if (!t.asking) return;
        t.askedMs = (t.askedMs ?? 0) + Math.max(0, now - (t.askingSince ?? now));
        delete t.asking; delete t.askingSince; delete t.choices; delete t.question;
      };
      // agent yang kerjanya kilat (di antara dua putaran mesin) gak pernah kelihatan "working": balasannya yang lebih baru
      // dari pesan terakhir mesin juga berarti dia udah selesai
      const replied = async (t, a) => {
        const j = isClaude(a) ? await this.state(lastOf(a.address), 5000, machineOf(t, a.address)) : null;
        return Boolean(j?.at) && j.at * 1000 > (t.fixAt ?? t.sentAt);
      };
      // agent di tab yang dibuka mesin buat task `t` (byTab). Tab lama bernama sama (oldPanes) bukan punyanya.
      const inOwnTab = (t, a) => a.space === t.space && a.tab_name === t.byTab && !t.oldPanes?.includes(a.pane);
      const stopTask = async (t, a, why) => {
        // staf yang lagi nunggu jawaban gak ditekan tombol stop-nya: bisa menghapus jawaban yang lagi kamu ketik
        if (a && t.sentAt && !t.asking) await hc(["interrupt", a.address]).catch(() => null);
        endAsking(t);
        t.failed = why; t.stopped = true; t.failedAt = now; delete t.held; delete t.checking; delete t.reviewing; delete t.checkWanted; changed = true;
        note(t, a ? `${why}, ${name(a)} disuruh berhenti` : why);
        if (a) giveBack(t);
      };
      const done = (t, a, why) => {
        if (t.mergeNext) { delete t.mergeNext; t.mergeWanted = true; } // bentroknya udah diberesin: gabung lagi
        t.column = "done"; t.finishedAt = now; t.notifyDone = true; note(t, why); changed = true; giveBack(t);
        if (t.git && !t.impact) { t.impactWanted = true; impacted(t); }
      };
      // agent berhenti dan semua pemeriksaan beres
      const passed = (t, a) => done(t, a, [`Kelar oleh ${name(a)}`, t.checkOk && "cek lolos", t.reviewOk && "review lolos", t.reviewErr && `review gak jalan (${t.reviewErr})`].filter(Boolean).join(", "));
      // suruh agent benerin (cek gagal, temuan review, bentrok waktu digabung), lalu pantau lagi
      const sendFix = async (t, a, prompt, text, failText) => {
        const s = await hc(["send", a.address, prompt]).catch(() => null);
        if (!s || s.code !== 0) { fail(t, failText); return; }
        t.seen = false; t.fixAt = now; changed = true;
        note(t, text);
      };
      // REVIEW: mulai, atau catat kenapa gak bisa. Gak bisa direview = task tetap kelar, tapi ditandai di kartunya.
      const startReview = async (t, a) => {
        delete t.reviewErr; changed = true;
        const df = t.git ? await gitDiff(t.git, machineOf(t, a.address)) : null;
        if (!t.git) t.reviewErr = "folder agent bukan repo git";
        else if (!df) t.reviewErr = "git diff gagal";
        else if (!df.files && !df.fresh) t.reviewErr = "gak ada file yang berubah";
        else if (hold) t.reviewErr = `usage ${hold.label} ${hold.used}%`;
        if (t.reviewErr) passed(t, a); else { t.reviewing = true; t.impactWanted = true; impacted(t); note(t, "Direview Claude kedua…"); }
      };
      // folder worktree task: staf yang kerja di situ gak dikasih task biasa (hasilnya bakal masuk branch task lain)
      const slash = (p) => String(p ?? "").replace(/\\/g, "/").replace(/\/+$/, "");
      const inside = (cwd, dir) => Boolean(cwd && dir) && (slash(cwd) === slash(dir) || slash(cwd).startsWith(`${slash(dir)}/`));
      const wtDirs = d.tasks.map((t) => t.wtPath).filter(Boolean);
      const inWorktree = (a) => wtDirs.some((p) => inside(cwdOf(a.address), p));
      // perintah buat membuka agent baru sesuai pilihan AGENT. null = agent itu gak terpasang.
      const argvOf = async (t) => {
        if (wantsClaude(t)) return newAgentArgv(t);
        const m = machineOf(t), k = (await knownAgents(m ? { on: m } : {})).find((x) => x.key === t.app);
        if (k?.name && t.appName !== k.name) { t.appName = k.name; changed = true; }
        return k?.installed && k.run?.length ? k.run : null;
      };
      const openAgent = (t, argv, prompt, folder) => {
        const wsl = String(folder ?? "").startsWith("/") && !machineOf(t) && window()?.platform === "windows";
        run("tab.new", { space: t.space, name: t.title.slice(0, 40), ...(wsl ? { argv: wslArgv(argv, folder, prompt) } : { argv, task: prompt, ...(folder ? { folder } : {}) }) });
        t.sentAt = now; t.byTab = t.title.slice(0, 40); changed = true;
        t.oldPanes = ag.filter((x) => x.space === t.space && x.tab_name === t.byTab).map((x) => x.pane);
      };
      // dikirim ke staf: catat siapa dan model apa (buat rekap), dan posisi git-nya (buat diff di kartu)
      const sentTo = async (t, a) => {
        const L = labelsOf(a.address);
        t.agentName = name(a);
        const model = isClaude(a) ? t.model ?? modelAlias(L["agent.model"] ?? L["claude.model"]) : (a.program?.name ?? a.app ?? null);
        if (model) t.ranModel = model;
        const g = await gitStart(cwdOf(a.address), machineOf(t, a.address));
        if (g) t.git = g;
      };

      // perintah dari aplikasi HP. Tiap perintah terikat ke satu pertanyaan / satu kali jalan, yang udah lewat ditolak.
      const phoneTasks = []; // task baru dari HP, dimasukkan bareng task dari terminal di bawah
      const ackTo = (id) => (m, ok = false) => { this.acks = [...this.acks, { id, ok, m }].slice(-10); };
      for (const c of hpOn ? this.hp.take() : []) {
        this.hpStatus(now); this.hpSeen = now;
        if (c.c === "sync") { if (!c.q) this.hpForce = true; if (Boolean(shared("pixel-hq.hp-widget")) !== c.w) setShared("pixel-hq.hp-widget", c.w || null); continue; }
        const t = byId.get(c.i), a = t?.agent ? ag.find((x) => x.address === t.agent) : null, ack = ackTo(c.id);
        if (FRESH.includes(c.c)) {
          if ((d.imported ?? []).includes(c.id) || phoneTasks.some((x) => x.id === c.id)) continue; // dikirim ulang: udah dikerjakan
          if (now - c.a > FRESH_MS) { ack("Perintahnya udah lebih dari sehari, gak dijalankan"); continue; }
        }
        if (c.c === "baru") {
          const sp = spaceNamed(sps, c.p);
          if (!sp) { ack(`Space "${c.p}" udah gak ada`); continue; }
          let f = {};
          if (c.y) {
            // dari template: yang gak kelihatan di HP (cek, prioritas, batas, jadwal, agent) diambil dari template-nya
            f = templateNamed(await this.templates(now), c.y)?.f;
            if (!f) { ack(`Template "${c.y}" udah gak ada`); continue; }
            f = { ...f, ...(c.run ? { atTime: undefined, repeat: undefined, spare: undefined } : {}) };
          }
          // staf pilihan harus ada di space itu; worktree selalu agent baru
          const to = c.t ? ag.find((x) => x.address === c.t && x.space === sp.id) : null;
          if (c.t && !to) { ack("Staf pilihannya udah gak ada di space itu"); continue; }
          if (c.t || c.e || c.y) f = { ...f, app: c.e, target: to && !c.worktree ? to : null };
          phoneTasks.push({ ...f, id: c.id, title: c.x, detail: c.l ? f.detail : c.d, spaceName: sp.name, model: c.m, review: c.review, worktree: c.worktree, column: c.run ? "doing" : "todo", created: now, source: "hp", photos: c.g });
          continue;
        }
        if (c.c === "templat") {
          const tp = templateNamed(await this.templates(now), c.x);
          if (!tp) { ack("Template-nya udah gak ada"); continue; }
          this.hp.publish(templateOf(tp, c.id, now), now).then(() => this.hpStatus(), () => {});
          continue;
        }
        if (c.c === "proyek" || c.c === "buka") {
          const l = (await readJson(`${appHome()}/pixel-hq-team.json`)) ?? [], team = (Array.isArray(l) ? l : []).filter((e) => typeof e?.cwd === "string" && typeof e.folder === "string");
          if (c.c === "proyek") { this.hp.publish(projectsOf(team, (e) => ag.some((x) => !x.address.includes("/") && slash(cwdOf(x.address)) === slash(e.cwd)), c.id, now), now).then(() => this.hpStatus(), () => {}); continue; }
          if ((d.imported ?? []).includes(c.id)) continue; // dikirim ulang: udah dibuka
          if (Math.abs(now - c.a) > STAFF_MS) { ack("Perintahnya telat lebih dari 10 menit (atau jam HP dan komputer beda), gak dijalankan"); continue; }
          const e = team.find((x) => x.cwd === c.x && (x.distro ?? null) === c.g);
          if (!e) { ack("Proyek itu gak ada di daftar TIM"); continue; }
          d.imported = [...(d.imported ?? []), c.id].slice(-MAX_IMPORTED); changed = true;
          const at = sps.find((s) => s.name === e.folder && !s.machine), how = openProjectArgs(e, c.r, window()?.platform);
          if (at) run("tab.new", { space: at.id, name: e.folder, focus: false, ...how }); else run("space.new", { name: e.folder, focus: false, ...how });
          ack(`${e.folder} dibuka, tunggu stafnya muncul`, true);
          continue;
        }
        if (c.c === "staf" || c.c === "pesan" || c.c === "pilih" || c.c === "henti") {
          const w = ag.find((x) => x.address === c.i), m = machineOf({}, c.i);
          if (!w) { ack("Stafnya udah gak ada"); continue; }
          if (c.c === "staf") { this.staff(w, m, now).then((v) => this.hp.publish({ ...v, id: c.id }, now)).then(() => this.hpStatus(), () => {}); continue; }
          if ((d.imported ?? []).includes(c.id)) continue; // dikirim ulang: udah dikerjakan
          if (Math.abs(now - c.a) > STAFF_MS) { ack("Perintahnya telat lebih dari 10 menit (atau jam HP dan komputer beda), gak dijalankan"); continue; }
          d.imported = [...(d.imported ?? []), c.id].slice(-MAX_IMPORTED); changed = true;
          if (c.c !== "henti") { await this.answerStaff(c, w, m, now, ack); continue; }
          if (w.status !== "working") { ack(`${staffName(w)} udah gak kerja`); continue; }
          // kerjanya buat kartu kanban: sama dengan STOP di kartunya
          const mine = d.tasks.find((x) => x.agent === c.i && x.column === "doing" && x.sentAt && !x.failed);
          if (mine) { mine.stopWanted = true; ack(`Dihentikan, kartunya juga: ${mine.title.slice(0, 60)}`, true); continue; }
          const r = await hc(["interrupt", c.i, "--timeout", "4"]).catch(() => null), seen = this.since.get(c.i);
          if (r?.code !== 0) { ack(`Tombol stop-nya udah ditekan, tapi ${staffName(w)} belum kelihatan berhenti`); continue; }
          if (seen) seen.mine = true; // kamu yang menghentikan: gak usah dikabari "selesai"
          ack(`${staffName(w)} dihentikan`, true);
          continue;
        }
        if (!t) { ack("Task-nya udah dihapus"); continue; }
        if (c.c === "lihat") { this.hp.publish(detailOf(t, c.id, now), now).then(() => this.hpStatus(), () => {}); continue; }
        if (c.c === "diff") {
          if (!t.git?.base) { ack("Perubahannya gak kecatat: folder kerjanya bukan repo git"); continue; }
          const on = machineOf(t), lost = () => ack("Perubahannya gak kebaca lagi di komputer");
          (c.x ? diffOf(t.git, c.x, on).then((s) => (s == null ? null : pieceOf(t.id, c.x, s, c.n, c.id, now))) : diffFiles(t.git, on).then((l) => l && filesOf(t.id, l, c.id, now)))
            .then((v) => (v ? this.hp.publish(v, now).then(() => this.hpStatus()) : lost()), lost);
          continue;
        }
        if (FRESH.includes(c.c)) {
          if (!actionsOf(t).includes(c.c) || stampOf(t) !== c.k) { ack("Kartunya udah berubah, cek lagi"); continue; }
          d.imported = [...(d.imported ?? []), c.id].slice(-MAX_IMPORTED); changed = true;
          if (c.c === "kerjakan") { startTask(t, "Dari HP, nunggu dikirim ke agent…", now); ack("Mulai dikerjakan", true); }
          else if (c.c === "ulang") { startTask(t, "Diulang dari HP, nunggu dikirim ke agent…", now); ack("Diulang", true); }
          else if (c.c === "gabung") { t.mergeWanted = true; delete t.mergeErr; note(t, "Mau digabung…"); ack("Mau digabung", true); }
          else if (c.c === "pr") { t.prWanted = true; delete t.mergeErr; note(t, "Mau dibuatkan PR…"); ack("Mau dibuatkan PR", true); }
          else if (c.c === "koreksi") {
            // nomor terminal bisa dipakai ulang: yang lahir setelah task-nya kelar bukan agent yang tadi
            const same = a && (terminals().find((x) => x.address === a.address)?.created_ms ?? 0) <= (t.finishedAt ?? now) ? a : null;
            if (same && (!isFree(same) || claimed.has(same.address))) { ack(`${name(same)} lagi kerja, coba lagi nanti`); continue; }
            let argv = null;
            if (!same && !sps.some((s) => s.id === t.space)) { ack("Agent dan space-nya udah ditutup, kerjakan lewat task baru"); continue; }
            if (!same) { try { argv = await argvOf(t); } catch {} if (!argv) { ack("Agent-nya udah ditutup, dan yang baru gak bisa dibuka"); continue; } }
            t.askedMs = (t.askedMs ?? 0) + Math.max(0, now - (t.finishedAt ?? now)); // waktu nganggur di Selesai gak dihitung kerja
            t.column = "doing"; for (const k of ["finishedAt", "checkOk", "checkRounds", "reviewOk", "reviewRounds", "reviewErr", "mergeErr", "mergeRounds", "restore", "impact"]) delete t[k];
            if (same) { claimed.add(same.address); await sendFix(t, same, correctionPrompt(t, c, false), `Koreksi dari HP: ${c.x.replace(/\s+/g, " ").slice(0, 80)}`, "Gagal kirim koreksi ke agent"); }
            else { for (const k of ["agent", "fixAt", "askedMs", "seen"]) delete t[k]; openAgent(t, argv, correctionPrompt(t, c, true), t.wtPath ?? t.git?.top); note(t, "Koreksi dari HP, dikerjakan agent baru"); }
            if (t.failed) ack(t.failed); else ack(same ? `Koreksinya dikirim ke ${name(same)}` : "Koreksinya dikerjakan agent baru", true);
          }
          else { // hapus: masuk Sampah. Gambar lampirannya dibuang dialog kanban (sweepImages) sesudah Sampahnya kedaluwarsa
            trashTasks(d, [t.id], now); byId.delete(t.id);
            ack("Task dihapus, masih ada di Sampah", true);
          }
          continue;
        }
        if (c.c === "stop") {
          if (t.column !== "doing" || t.failed || !t.sentAt || t.sentAt !== c.k) { ack("Task-nya udah gak jalan"); continue; }
          t.stopWanted = true; changed = true; ack("Dihentikan", true); continue;
        }
        if (t.column !== "doing" || !t.asking || t.failed || (t.resultAt ?? 0) !== c.k || t.answered === c.k) { ack("Pertanyaannya udah lewat"); continue; }
        if (c.c === "kelar") { endAsking(t); done(t, a, "Kamu tandai kelar dari HP"); ack("Ditandai kelar", true); continue; }
        if (!a) { ack("Stafnya udah gak ada"); continue; }
        const r = a.status === "working" ? null : await hc(["send", a.address, c.x]).catch(() => null);
        if (r?.code !== 0) { ack(a.status === "working" ? `${name(a)} udah kerja lagi` : "Gagal kirim ke terminal staf"); continue; }
        t.answered = c.k; changed = true; note(t, `Dijawab dari HP: ${c.x.replace(/\s+/g, " ").slice(0, 80)}`); ack(`Dikirim ke ${name(a)}`, true);
      }

      // foto dari HP diambil dulu, task-nya nunggu. Gagal = balik ke Antrean, biar gak dikerjakan tanpa fotonya.
      for (const t of d.tasks) {
        if (!t.photos || (this.photo && this.photo.id !== t.id)) continue;
        if (!hpOn) { delete t.photos; note(t, "Foto dari HP gak keambil: HP-nya udah diputus"); changed = true; continue; }
        if (!this.photo) {
          const job = this.photo = { id: t.id, done: false };
          this.fetchPhotos(t.photos).then((l) => { job.images = l; }, (e) => { job.why = String(e?.message ?? e).slice(0, 100); }).then(() => { job.done = true; });
        }
        if (!this.photo.done) { note(t, "Mengambil foto dari HP…"); continue; }
        const { images, why } = this.photo;
        this.photo = null; delete t.photos; changed = true;
        if (images) { t.images = [...(Array.isArray(t.images) ? t.images : []), ...images]; note(t, `${images.length} foto dari HP dilampirkan`); continue; }
        if (t.column === "doing") { t.column = "todo"; delete t.startedAt; }
        note(t, `Foto dari HP gak keambil (${why}). Lampirkan lagi, atau KERJAKAN tanpa foto`);
        tell({ title: "Foto dari HP gak keambil", body: `${t.title}: ${why}`, level: "warning" });
      }
      if (this.photo && !d.tasks.some((t) => t.id === this.photo.id)) this.photo = null;

      // jadwal: yang jamnya tiba pindah ke "Sedang dikerjakan"; jadwal berulang menjalankan salinannya
      let copies = 0;
      for (const t of d.tasks.filter((x) => x.column === "todo")) {
        const due = typeof t.startAt === "number" && t.startAt <= now;
        if (t.repeat && t.atTime && (due || t.runNow)) {
          const c = runCopy(t, now + copies++);
          d.tasks.push(c); byId.set(c.id, c); changed = true;
          if (due) { t.startAt = nextRun(t.atTime, t.repeat, now); t.lastRun = now; }
          delete t.runNow;
        } else if (due) {
          t.column = "doing"; t.startedAt = now; delete t.startAt; delete t.atTime; delete t.repeat; delete t.runNow;
          note(t, "Mulai sesuai jadwal, nunggu dikirim…"); changed = true;
        } else if (t.spare) {
          const dep = t.after ? byId.get(t.after) : null;
          const why = spareWait(await this.state(USAGE, 20000), now)
            || (d.tasks.some((o) => o.fromSpare && o.column === "doing" && !o.failed) ? "Sisa kuota: nunggu task sisa kuota yang lagi jalan" : "")
            || (dep && dep.column !== "done" ? `Nunggu "${dep.title.slice(0, 30)}" kelar dulu` : "");
          if (why) { note(t, why); continue; }
          delete t.spare; t.fromSpare = true; t.column = "doing"; t.startedAt = now; changed = true;
          note(t, "Pakai sisa kuota minggu ini, nunggu dikirim…");
        }
      }

      // peta repo tiap space yang punya task disiapkan dari awal, satu per putaran
      const fresh = mapOn && !this.mapBusy && d.tasks.find((t) => t.column !== "done" && !t.failed && !this.mapSeen.has(t.space));
      if (fresh) { this.mapSeen.add(fresh.space); const dir = await repoDir(fresh); if (dir) this.mapOf(dir, machineOf(fresh), now); }

      // PECAH: Claude memecah satu task Antrean jadi rencana (t.plan). Kamu yang memutuskan jadi masuk atau gak, di dialog.
      for (const t of d.tasks) {
        if (!t.splitWanted) continue;
        if (t.column !== "todo") { delete t.splitWanted; changed = true; continue; }
        const key = `${t.id}:pecah`;
        let job = this.checks.get(key);
        if (!job) {
          if (hold) { delete t.splitWanted; t.planErr = `usage ${hold.label} ${hold.used}%`; note(t, `Gak bisa dipecah: ${t.planErr}`); continue; }
          const m = machineOf(t), top = await repoDir(t) ?? spaceCwd(t) ?? (m ? null : home());
          job = this.startJob(key, planCommand(t, top, window()?.platform, m), m);
        }
        if (!job.done) { note(t, `Dipecah Claude jadi beberapa task (${fmtDur(now - job.at)})`); continue; }
        this.checks.delete(key);
        const r = parsePlan(job.result);
        delete t.splitWanted; delete t.planErr; changed = true;
        if (r.cost) t.planCost = Math.round(((t.planCost ?? 0) + r.cost) * 10000) / 10000;
        if (r.plan) { t.plan = r.plan; note(t, `Rencana ${r.plan.length} task siap, periksa dulu`); tell({ title: "Rencana siap diperiksa", body: `${t.title}: ${r.plan.length} task`, level: "info", action: { name: "mod.open", args: { name: "company-kanban" } } }); }
        else { t.planErr = r.why; note(t, `Gak bisa dipecah: ${r.why}`); }
      }

      for (const t of d.tasks.filter((x) => x.column === "doing" && !x.failed).sort(sortTasks)) {
        if (t.stopWanted) {
          // diminta berhenti dari tombol STOP: tekan tombol stop agent kalau task-nya udah dikirim
          delete t.stopWanted;
          await stopTask(t, t.agent ? ag.find((x) => x.address === t.agent) : null, "Dihentikan");
          continue;
        }
        if (!t.sentAt) {
          if (t.photos) continue;
          if (t.after) {
            const dep = byId.get(t.after);
            // `resultWanted`: hasilnya belum dibaca, bisa jadi ternyata pertanyaan (lalu balik ke kolom jalan)
            if (dep && (dep.column !== "done" || dep.resultWanted)) {
              note(t, dep.failed ? `Nunggu "${dep.title.slice(0, 30)}" (${dep.stopped ? "dihentikan" : "gagal"}, ulangi dulu)`
                : dep.asking ? `Nunggu "${dep.title.slice(0, 30)}" (stafnya nanya balik)` : `Nunggu "${dep.title.slice(0, 30)}" kelar dulu`);
              continue;
            }
          }
          // worktree: selalu agent baru di worktree-nya (staf yang udah ada gak bisa pindah folder)
          const wt = Boolean(t.worktree);
          const want = !wt && t.target ? ag.find((a) => a.address === t.target && a.space === t.space) : null;
          if (!wt && t.target && !want) { delete t.target; delete t.targetName; note(t, "Staf pilihan udah ilang, pindah ke otomatis"); changed = true; }
          // agent di tab baru milik task lain belum boleh diambil, walau pemiliknya belum nempel
          const mine = (a) => a.space === t.space && fitsApp(t, a) && !inWorktree(a); // bisa dipilih otomatis
          const ok = (a) => a.space === t.space && !claimed.has(a.address) && isFree(a)
            && !d.tasks.some((o) => o !== t && o.column === "doing" && !o.failed && o.sentAt && o.byTab && !o.agent && inOwnTab(o, a));
          const staged = !wt && t.agent ? ag.find((a) => a.address === t.agent) : null;
          if (t.agent && !staged) {
            // staf yang udah disetel model/effort-nya keburu hilang: staf penggantinya mulai dari awal
            for (const k of ["agent", "preIdx", "prevSaved", "prevModel", "prevEffort"]) delete t[k];
            changed = true;
          }
          const free = wt ? null : staged ? (isFree(staged) ? staged : null) : want ? (ok(want) ? want : null) : t.target ? null : ag.find((a) => mine(a) && ok(a));
          const newTab = wt || (!free && !staged && !want && !ag.some(mine));
          // usage Claude hampir habis: jangan kirim dulu (kecuali kamu klik KIRIM AJA di kartunya)
          if (hold && !t.noHold && (free ? isClaude(free) : newTab && wantsClaude(t))) {
            if (!t.held) {
              t.held = true; changed = true;
              try { notify({ title: "Task ditahan", body: `${t.title}: usage ${hold.label} ${hold.used}%, dikirim setelah reset ${fmtClock(hold.resets, now)}`, level: "warning", timeout: 15000 }); } catch {}
            }
            note(t, `Ditahan: usage ${hold.label} ${hold.used}%, dikirim setelah reset ${fmtClock(hold.resets, now)}`);
            continue;
          }
          // staf yang balasan terakhirnya pertanyaan (mis. dari obrolanmu sendiri): task antrean jangan sampai jadi jawabannya
          if (free && isClaude(free) && !t.noHold && !t.preIdx) {
            const j = await this.state(lastOf(free.address), 10000, machineOf(t, free.address));
            const born = terminals().find((x) => x.address === free.address)?.created_ms ?? 0; // nomor terminal bisa dipakai ulang
            if (j?.text && j.at * 1000 >= born && asksBack(j.text)) {
              if (!t.held) { t.held = true; changed = true; }
              note(t, `Ditahan: ${name(free)} lagi nanya. Jawab dulu, atau klik KIRIM AJA`);
              continue;
            }
          }
          if (t.held) { delete t.held; changed = true; }
          const pre = [t.model && `/model ${t.model}`, t.effort && `/effort ${t.effort}`].filter(Boolean);
          if (free && isClaude(free) && (t.preIdx ?? 0) < pre.length) {
            if (!t.prevSaved) {
              // catat setelan staf sebelum diubah, buat dikembalikan setelah task kelar
              const L = labelsOf(free.address), pm = modelAlias(L["agent.model"] ?? L["claude.model"]), pe = L["agent.effort"] ?? L["claude.effort"];
              if (t.model && pm && pm !== t.model) t.prevModel = pm;
              if (t.effort && pe && pe !== t.effort) t.prevEffort = pe;
              t.prevSaved = true; changed = true;
            }
            const cmd = pre[t.preIdx ?? 0];
            const r = await hc(["send", free.address, cmd]).catch(() => null);
            if (r && r.code === 0) { t.preIdx = (t.preIdx ?? 0) + 1; t.agent = free.address; t.tries = 0; claimed.add(free.address); note(t, `${name(free)}: ${cmd}`); changed = true; }
            else missed(t, "Gagal atur model/effort");
          } else if (free) {
            const m = meterOf(free.address);
            const r = await hc(["send", free.address, await promptFor(t, free.address, byId) + hintFor(cwdOf(free.address), machineOf(t, free.address))]).catch(() => null);
            if (r && r.code === 0) {
              t.agent = free.address; t.sentAt = now; t.seen = false; t.tries = 0; t.costStart = m.cost ?? 0; t.tokStart = m.tok ?? 0;
              claimed.add(free.address); note(t, `Dikirim ke ${name(free)}`); changed = true;
              await sentTo(t, free);
            } else missed(t, "Gagal kirim");
          } else if (staged) note(t, `Nunggu ${name(staged)} kosong…`);
          else if (want) note(t, `Nunggu ${name(want)} kosong…`);
          else if (newTab) {
            let folder = null, argv;
            try { argv = await argvOf(t); } catch { missed(t, "Gagal ngecek agent yang terpasang"); continue; }
            if (!argv) { fail(t, `${t.appName ?? t.app} gak terpasang di sini`); continue; }
            if (wt) {
              try {
                const w = await makeWorktree(await repoDir(t) ?? spaceCwd(t), t, machineOf(t));
                t.wtPath = w.path; t.wtBranch = w.branch; folder = w.path; changed = true;
                if (!w.reused) { t.wtRepo = w.repo; if (w.base) t.wtBase = w.base; else delete t.wtBase; }
              } catch (e) { fail(t, `Worktree gagal: ${e?.message ?? e}`); continue; }
            }
            // space di mesin lain: agent barunya gak bisa membuka gambar di komputer ini, jadi jalurnya gak ditulis
            const paths = machineOf(t) ? [] : undefined;
            openAgent(t, argv, promptOf(t, byId, paths) + hintFor(wt ? t.wtRepo ?? folder : spaceCwd(t), machineOf(t)), folder);
            const who = wantsClaude(t) ? "Claude" : t.appName ?? t.app;
            note(t, wt ? `Buka agent ${who} baru di worktree ${t.wtBranch}` : `Buka agent ${who} baru`);
            const g = await gitStart(folder ?? spaceCwd(t), machineOf(t));
            if (g) t.git = g;
          } else note(t, "Nunggu staf di space ini kosong…");
          continue;
        }
        const a = t.agent ? ag.find((x) => x.address === t.agent) : ag.find((x) => !claimed.has(x.address) && inOwnTab(t, x));
        if (a && !t.agent) {
          // sesi baru: biaya mulai dari 0
          t.agent = a.address; t.costStart = 0; t.tokStart = 0; t.agentName = name(a); claimed.add(a.address); changed = true;
          const model = isClaude(a) ? t.model ?? modelAlias(labelsOf(a.address)["agent.model"]) : (a.program?.name ?? a.app);
          if (model) t.ranModel = model;
        }
        if (!a) {
          if (t.seen) fail(t, "Staf ilang sebelum kelar");
          else if (now - t.sentAt > 60000) fail(t, t.byTab ? "Agent baru gak muncul" : "Staf ilang");
          continue;
        }
        trackMeter(t);
        if (t.asking && t.question == null && t.result) { t.question = questionOf(t.result); t.choices = answerChoices(t.result); changed = true; } // kartu dari versi sebelum 3.9.2
        if (t.asking) {
          // staf nanya balik: tunggu sampai dia kerja lagi (kamu udah jawab), atau udah ada balasan yang lebih baru
          // (jawaban yang dikerjakan kilat, di antara dua putaran mesin). Waktu nunggu ini gak dihitung ke batas waktu.
          const j = a.status === "working" ? null : await this.state(lastOf(a.address), 10000, machineOf(t));
          if (a.status === "working" || (j?.at && j.at > (t.resultAt ?? 0))) {
            endAsking(t); changed = true;
          } else { note(t, `${name(a)} nanya balik, nunggu jawaban kamu`); continue; }
        }
        if (t.checkWanted || t.checking || t.reviewing) {
          // agent kerja lagi (kamu nyuruh sesuatu): cek dan review dibatalin, nanti diulang waktu dia berhenti
          if (a.status === "working") {
            delete t.checkWanted; delete t.checking; delete t.reviewing; delete t.resultWanted; delete t.idleAt; t.seen = true; changed = true;
            note(t, `${name(a)} lagi ngerjain…`);
            continue;
          }
          if (t.resultWanted) { note(t, `${name(a)} berhenti, baca hasilnya dulu sebelum dicek…`); continue; }
          if (t.checkWanted) {
            delete t.checkWanted; changed = true;
            if (t.check) { t.checking = true; t.checkAt = now; } else await startReview(t, a);
            if (!t.checking) continue;
          }
          if (t.reviewing) {
            if (t.reviewSkip) { delete t.reviewSkip; delete t.reviewing; t.reviewErr = "kamu lewati"; changed = true; passed(t, a); continue; }
            if (!impacted(t)) continue; // reviewer dikasih tahu siapa saja yang memakai kode yang diubah
            const m = machineOf(t, a.address), key = `${t.id}:${t.sentAt}:r${t.reviewRounds ?? 0}`;
            let job = this.checks.get(key);
            try { job ??= this.startJob(key, reviewCommand(t, window()?.platform, m), m); }
            catch (e) { delete t.reviewing; t.reviewErr = String(e?.message ?? e); passed(t, a); continue; }
            if (!job.done) { note(t, `Direview Claude kedua (${fmtDur(now - job.at)})`); continue; }
            this.checks.delete(key);
            const v = parseReview(job.result);
            delete t.reviewing; changed = true;
            if (v.cost) t.reviewCost = Math.round(((t.reviewCost ?? 0) + v.cost) * 10000) / 10000;
            if (v.text) t.reviewLog = v.text; else delete t.reviewLog;
            if (v.ok) { t.reviewOk = true; passed(t, a); continue; }
            if (v.ok === null) { t.reviewErr = v.why; passed(t, a); continue; }
            t.reviewRounds = (t.reviewRounds ?? 0) + 1;
            if (t.reviewRounds > REVIEW_FIXES) { fail(t, `Review masih nemu masalah setelah ${REVIEW_FIXES}x dibenerin`); continue; }
            await sendFix(t, a, reviewFixPrompt(t), `Review nemu masalah, ${name(a)} disuruh benerin (${t.reviewRounds}/${REVIEW_FIXES})`, "Gagal kirim temuan review ke agent");
            continue;
          }
          const key = `${t.id}:${t.sentAt}:${t.checkRounds ?? 0}`;
          const job = this.checks.get(key) ?? this.startCheck(key, t, t.wtPath ?? cwdOf(a.address) ?? t.git?.top ?? spaceCwd(t), machineOf(t, a.address));
          if (!job.done) { note(t, `Ngecek: ${t.check.slice(0, 60)} (${fmtDur(now - job.at)})`); continue; }
          this.checks.delete(key);
          const r = job.result, out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
          delete t.checking; changed = true;
          if (r.code === 0) { t.checkOk = true; t.checkLog = tailOf(out, 12, 800); if (t.review && !t.reviewOk) await startReview(t, a); else passed(t, a); continue; }
          t.checkLog = tailOf(out, 30, 2000);
          if (typeof r.code !== "number") {
            fail(t, `Cek gak bisa dijalankan (atau lewat 10 menit): ${String(r.stderr ?? "").trim().split("\n").pop().slice(0, 100)}`);
            continue;
          }
          t.checkRounds = (t.checkRounds ?? 0) + 1;
          if (t.checkRounds > CHECK_FIXES) {
            fail(t, `Cek masih gagal setelah ${CHECK_FIXES}x dibenerin (kode ${r.code})`);
            continue;
          }
          delete t.checkOk;
          await sendFix(t, a, fixPrompt(t, r), `Cek gagal (kode ${r.code}), ${name(a)} disuruh benerin (${t.checkRounds}/${CHECK_FIXES})`, "Gagal kirim hasil cek ke agent");
          continue;
        }
        if (t.limitMin && !t.overdue && now - t.sentAt - (t.askedMs ?? 0) > t.limitMin * 60000) {
          t.overdue = true; changed = true;
          if (t.limitStop) {
            await stopTask(t, a, `Dihentikan: lewat batas ${t.limitMin} mnt`);
            tell({ title: "Task dihentikan", body: `${t.title} lewat batas ${t.limitMin} mnt`, level: "warning", timeout: 15000 });
            continue;
          }
          tell({ title: "Task lewat batas waktu", body: `${t.title} udah jalan ${fmtDur(now - t.sentAt - (t.askedMs ?? 0))} (batas ${t.limitMin} mnt)`, level: "warning", timeout: 15000 });
        }
        if (t.costMax && !t.overCost && typeof t.cost === "number" && t.cost >= t.costMax) {
          t.overCost = true; changed = true;
          const body = `${t.title} udah $${t.cost.toFixed(2)} (batas $${t.costMax})`;
          if (t.limitStop) {
            await stopTask(t, a, `Dihentikan: lewat batas biaya $${t.costMax}`);
            tell({ title: "Task dihentikan", body, level: "warning", timeout: 15000 });
            continue;
          }
          tell({ title: "Task lewat batas biaya", body, level: "warning", timeout: 15000 });
        }
        if (a.status === "working") { if (!t.seen) { t.seen = true; changed = true; } note(t, `${name(a)} lagi ngerjain…`); }
        else if (a.status === "blocked") note(t, `${name(a)} nunggu jawaban kamu`);
        else if (t.seen || now - (t.fixAt ?? t.sentAt) > 120000 || await replied(t, a)) {
          if (t.check || (t.review && !t.reviewOk)) {
            // belum kelar: baca hasilnya dulu (bisa jadi pertanyaan), baru jalankan cek dan review
            t.checkWanted = true; t.resultWanted = true; t.idleAt = now; changed = true;
            note(t, `${name(a)} berhenti, baca hasilnya dulu sebelum dicek…`);
          } else {
            // notifikasi "kelar" nunggu hasilnya dibaca: kalau ternyata pertanyaan, yang muncul "nanya balik"
            t.resultWanted = true;
            done(t, a, `Kelar oleh ${name(a)}`);
          }
        }
      }

      for (const t of d.tasks) {
        // hasil kerja: pesan terakhir agent, ditulis hook Stop ke ~/.local/state/pixel-hq/last/<terminal>.json.
        // Agent tanpa hook (bukan Claude, atau Claude yang hook-nya gak kebaca 20 detik): baris terakhir layarnya.
        if (t.resultWanted && t.agent) {
          trackMeter(t);
          const a = ag.find((x) => x.address === t.agent), m = machineOf(t);
          const since = t.finishedAt ?? t.idleAt ?? now;
          const hook = !a || isClaude(a);
          const j = hook ? await this.state(lastOf(t.agent), m ? 5000 : 0, m) : null;
          const fresh = j?.text && (t.resultAt != null ? j.at > t.resultAt : j.at * 1000 >= (t.sentAt ?? 0) - 5000);
          if (fresh) {
            // kepanjangan: tengahnya yang dibuang, karena pertanyaan staf ada di ujung
            const full = String(j.text);
            t.result = full.length > 4000 ? `${full.slice(0, 2400)}\n…\n${full.slice(-1590)}` : full; t.resultAt = j.at; delete t.resultWanted; delete t.resultFrom; changed = true;
            const text = t.result.trim();
            if (AGENT_ERROR.test(text)) { delete t.notifyDone; delete t.checkWanted; t.column = "doing"; fail(t, `Agent error: ${text.split("\n")[0].slice(0, 80)}`); }
            else if (asksBack(text)) {
              delete t.notifyDone; delete t.finishedAt; delete t.checkWanted; delete t.idleAt; t.column = "doing"; t.asking = true; t.askingSince = now;
              t.choices = answerChoices(text); t.question = questionOf(text);
              note(t, `${a ? name(a) : "Staf"} nanya balik, nunggu jawaban kamu`);
              tell({ title: "Staf nanya balik", body: `${t.title}: ${cut(t.question.split("\n").pop(), 200)}`, level: "warning", timeout: 20000, action: { name: "mod.open", args: { name: "company-kanban" } } }, true);
            }
          } else if (a && (!hook || now - since > SCREEN_AFTER)) {
            const text = await this.screen(t.agent);
            if (text) { t.result = text; t.resultFrom = "layar"; t.resultAt = Math.floor(now / 1000); delete t.resultWanted; changed = true; }
            else if (now - since > 60000) { delete t.resultWanted; changed = true; }
          } else if (now - since > 60000) { delete t.resultWanted; changed = true; }
        }
        if (t.column === "done") impacted(t);
        if (t.notifyDone && !t.resultWanted) {
          delete t.notifyDone; changed = true;
          if (t.column === "done") {
            if (t.git) { const df = await gitDiff(t.git, machineOf(t)); if (df) t.diff = df; }
            const cost = typeof t.cost === "number" && t.cost > 0 ? ` · $${t.cost.toFixed(2)}` : "";
            const extra = `${t.checkOk ? " · cek lolos" : ""}${t.reviewOk ? " · review lolos" : t.reviewErr ? " · review gak jalan" : ""}${t.diff?.files ? ` · ${t.diff.files} file diubah` : ""}`;
            tell({ title: "Task kelar", body: `${t.title} · ${fmtDur((t.finishedAt ?? now) - (t.sentAt ?? now))}${cost}${extra}`, level: "info" });
          }
        }
        // kembalikan model/effort staf, satu perintah per putaran, hanya saat stafnya nganggur (dan gak lagi nunggu jawaban)
        if (t.restore?.length && !t.asking) {
          const a = t.agent ? ag.find((x) => x.address === t.agent) : null;
          if (!a) { delete t.restore; changed = true; }
          else if (isFree(a) && !d.tasks.some((o) => o !== t && o.agent === a.address && o.column === "doing" && !o.failed && o.sentAt)) {
            const r = await hc(["send", a.address, t.restore[0]]).catch(() => null);
            if (r && r.code === 0) { t.restore.shift(); if (!t.restore.length) { delete t.restore; delete t.prevModel; delete t.prevEffort; } changed = true; }
          }
        }
      }

      // GABUNG: hasil worktree masuk ke branch asalnya. Satu-satu, dan di belakang (commit bisa menjalankan hook yang lama).
      // Bentrok = agent disuruh membereskan di worktree-nya, lalu digabung lagi sendiri begitu dia kelar.
      const mergeNo = (t, text) => {
        delete t.mergeWanted; delete t.merging; t.mergeErr = true; changed = true; note(t, `Belum digabung: ${text}`);
        tell({ title: "Belum bisa digabung", body: `${t.title}: ${text}`, level: "warning", timeout: 15000 });
      };
      for (const t of d.tasks) {
        if (t.column !== "done" || !t.wtPath || t.resultWanted) continue;
        const m = machineOf(t), a = t.agent ? ag.find((x) => x.address === t.agent && inside(cwdOf(x.address), t.wtPath)) : null;
        if (t.dropWanted != null) {
          // udah kegabung, tab agent-nya baru ditutup: hapus worktree dan branch-nya (di Windows nunggu programnya bener-bener mati)
          const left = await dropWorktree(t.wtRepo, t.wtPath, t.wtBranch, m);
          changed = true;
          if (left && t.dropWanted < 3) { t.dropWanted++; continue; }
          delete t.dropWanted;
          if (left) note(t, `Udah digabung ke ${t.merged}, tapi worktree/branch-nya belum kehapus: ${left}`);
          else { note(t, `Digabung ke ${t.merged}, worktree-nya udah dihapus`); for (const k of ["wtPath", "wtBranch", "wtRepo", "wtBase"]) delete t[k]; }
          continue;
        }
        if (!t.mergeWanted && !t.merging) continue;
        if (a && !isFree(a)) { mergeNo(t, `${name(a)} masih kerja di worktree-nya`); continue; }
        if (a && d.tasks.some((o) => o !== t && o.agent === a.address && o.column === "doing" && !o.failed)) { mergeNo(t, `${name(a)} lagi megang task lain`); continue; }
        if (this.merge?.id !== t.id) {
          if (this.merge) { note(t, "Nunggu gabungan lain kelar…"); continue; }
          const job = this.merge = { id: t.id, done: false, result: null };
          mergeWorktree({ ...t }, m).then((r) => r, (e) => ({ error: String(e?.message ?? e) })).then((r) => { job.done = true; job.result = r; });
          delete t.mergeWanted; delete t.mergeErr; t.merging = true; changed = true; note(t, "Menggabungkan…");
          continue;
        }
        if (!this.merge.done) continue;
        const r = this.merge.result;
        this.merge = null; delete t.merging; changed = true;
        if (r.ok) {
          t.merged = r.into; t.wtRepo = r.repo; t.dropWanted = 0;
          if (r.before !== r.after) { t.git = { top: r.repo, base: r.before, tip: r.after }; const df = await gitDiff(t.git, m); if (df) t.diff = df; }
          if (a) run("pane.close", { pane: a.pane }); // foldernya mau dihapus
          note(t, r.before === r.after ? `Gak ada perubahan buat digabung ke ${r.into}` : `Digabung ke ${r.into}, menghapus worktree-nya…`);
          tell({ title: "Task digabung", body: `${t.title} masuk ke ${r.into}`, level: "success" });
          continue;
        }
        if (!r.conflict) { mergeNo(t, r.error); continue; }
        const files = `${r.conflict.slice(0, 4).join(", ")}${r.conflict.length > 4 ? `, +${r.conflict.length - 4} lagi` : ""}`;
        if ((t.mergeRounds ?? 0) >= MERGE_FIXES) { mergeNo(t, `masih bentrok dengan ${r.into} di ${files} setelah ${MERGE_FIXES}x dibenerin`); continue; }
        const prompt = mergePrompt(t, r);
        let argv = null;
        if (!a) { try { argv = await argvOf(t); } catch {} if (!argv) { mergeNo(t, `bentrok dengan ${r.into} di ${files}, dan agent baru gak bisa dibuka`); continue; } }
        t.mergeRounds = (t.mergeRounds ?? 0) + 1; t.mergeNext = true;
        t.askedMs = (t.askedMs ?? 0) + Math.max(0, now - (t.finishedAt ?? now)); // waktu nganggur di Selesai gak dihitung kerja
        t.column = "doing"; delete t.finishedAt; delete t.checkOk; delete t.restore;
        const text = `Bentrok dengan ${r.into} di ${files}, agent disuruh membereskan (${t.mergeRounds}/${MERGE_FIXES})`;
        if (a) await sendFix(t, a, prompt, text, "Gagal nyuruh agent membereskan bentrok");
        else { for (const k of ["agent", "fixAt", "askedMs", "seen"]) delete t[k]; openAgent(t, argv, prompt, t.wtPath); note(t, text); }
      }
      if (this.merge?.done && !d.tasks.some((t) => t.id === this.merge.id && t.merging)) this.merge = null; // task-nya keburu dihapus/dipindah

      // BUAT PR: branch-nya di-push dan PR dibuka, di belakang. Sesudah itu keadaan PR dan CI-nya dicek tiap 2 menit (butuh gh).
      for (const t of d.tasks) {
        if (!t.wtPath || (t.column !== "done" && !(t.failed && t.trashWanted)) || t.resultWanted) continue;
        const m = machineOf(t), a = t.agent ? ag.find((x) => x.address === t.agent && inside(cwdOf(x.address), t.wtPath)) : null;
        const no = (text) => { t.mergeErr = true; changed = true; note(t, text); tell({ title: "Kanban", body: `${t.title}: ${text}`, level: "warning", timeout: 15000 }); };
        if (t.trashWanted) {
          if (a && !isFree(a)) { delete t.trashWanted; no(`Worktree belum dibuang: ${name(a)} masih kerja di situ`); continue; }
          if (a) { run("pane.close", { pane: a.pane }); changed = true; continue; } // tunggu tab-nya tertutup dulu
          const left = await discardWorktree(t.wtRepo, t.wtPath, t.wtBranch, m);
          changed = true;
          if (left && (t.trashTries ?? 0) < 3) { t.trashTries = (t.trashTries ?? 0) + 1; continue; }
          delete t.trashWanted; delete t.trashTries;
          if (left) no(`Worktree belum kebuang: ${left}`);
          else { for (const k of ["wtPath", "wtBranch", "wtRepo", "wtBase", "git"]) delete t[k]; t.trashed = true; note(t, "Worktree dan branch-nya udah dibuang"); }
          continue;
        }
        if (t.prWanted || t.prBusy) {
          if (a && !isFree(a)) { delete t.prWanted; delete t.prBusy; no(`PR belum dibuat: ${name(a)} masih kerja di worktree-nya`); continue; }
          if (this.pr?.id !== t.id) {
            if (this.pr) { note(t, "Nunggu PR lain kelar dibuat…"); continue; }
            const job = this.pr = { id: t.id, done: false, result: null };
            openPr({ ...t }, m).then((r) => r, (e) => ({ error: String(e?.message ?? e) })).then((r) => { job.done = true; job.result = r; });
            delete t.prWanted; delete t.mergeErr; t.prBusy = true; changed = true; note(t, "Push branch dan buat PR…");
            continue;
          }
          if (!this.pr.done) continue;
          const r = this.pr.result;
          this.pr = null; delete t.prBusy; changed = true;
          if (r.error) { no(`PR belum dibuat: ${r.error}`); continue; }
          t.prUrl = r.url; if (r.draft) t.prDraft = true; else delete t.prDraft;
          note(t, r.draft ? `Branch udah di-push${r.why ? ` (gh: ${r.why})` : ""}. Klik BUKA PR buat bikin PR-nya di browser` : "PR udah dibuat");
          tell({ title: r.draft ? "Branch udah di-push" : "PR udah dibuat", body: t.title, level: "success" });
          continue;
        }
        if (!t.prUrl || t.prDraft || t.prState === "MERGED" || t.prState === "CLOSED" || now - (this.prAt.get(t.id) ?? 0) < 120000) continue;
        this.prAt.set(t.id, now);
        const st = await prState(t.prUrl, t.wtPath, m);
        if (!st || (st.state === t.prState && st.ci === (t.prCi ?? ""))) continue;
        if (st.ci === "gagal" && t.prCi !== "gagal") tell({ title: "CI gagal di PR", body: t.title, level: "error", timeout: 15000 });
        if (st.state === "MERGED") tell({ title: "PR udah digabung", body: t.title, level: "success" });
        t.prState = st.state; t.prCi = st.ci; changed = true;
      }
      if (this.pr?.done && !d.tasks.some((t) => t.id === this.pr.id && t.prBusy)) this.pr = null;

      // riwayat buat rekap: task yang kelar (sekali per kali jalan) dan yang gagal/dihentikan
      const logs = [];
      for (const t of d.tasks) {
        if (t.logged) continue;
        if (t.column === "done" && t.sentAt && !t.resultWanted && !t.notifyDone) logs.push([t, historyEntry(t, "kelar", now)]);
        else if (t.failed) logs.push([t, historyEntry(t, t.stopped ? "dihentikan" : "gagal", now)]);
      }
      if (logs.length && await this.writeHistory(logs.map((x) => x[1]), now)) {
        for (const [t] of logs) t.logged = true;
        changed = true;
      }

      // task dari terminal: diambil sesudah putaran kirim, jadi baru dikirim di putaran berikutnya (setelah tersimpan)
      const inbox = await readJson(inboxFile());
      if (inbox) {
        if (importInbox(d, Array.isArray(inbox) ? inbox : inbox.tasks, sps, pns, now) || JSON.stringify(d.imported ?? []) !== importedBefore) changed = true;
      }

      if (phoneTasks.length) {
        importInbox(d, phoneTasks, sps, pns, now); changed = true;
        for (const x of phoneTasks) {
          const t = d.tasks.find((q) => q.id === x.id);
          if (t && x.photos?.length) t.photos = x.photos;
          if (t && x.target?.address) { t.target = x.target.address; t.targetName = name(x.target); }
        }
        for (const x of phoneTasks) ackTo(x.id)(x.column === "doing" ? "Task dibuat, mulai dikerjakan" : "Masuk antrean", true);
      }

      // cek yang task-nya udah gak ngecek (dihentikan, dihapus, dipindah): lupakan hasilnya
      for (const k of [...this.checks.keys()]) if (!d.tasks.some((t) => ((t.checking || t.reviewing || t.impactWanted) && k.startsWith(`${t.id}:${t.sentAt}:`)) || (t.splitWanted && k === `${t.id}:pecah`))) this.checks.delete(k);
      const live = (x) => x.column === "doing" && !x.failed;
      this.counts = {
        todo: d.tasks.filter((x) => x.column === "todo").length,
        doing: d.tasks.filter(live).length,
        failed: d.tasks.filter((x) => x.failed && !x.stopped).length,
        asking: d.tasks.filter((x) => x.asking && !x.failed).length,
        held: d.tasks.filter((x) => x.held && !x.failed).length,
        checking: d.tasks.filter((x) => live(x) && (x.checking || x.checkWanted || x.reviewing)).length,
      };
      if (changed) await this.save(raw, d, before);
      await this.powerTick(d.tasks, ag, now, tell, (addr) => machineOf({}, addr));
      if (hpOn) {
        const away = this.away(hpCfg.mode), crew = this.crew(ag, now, claimed), add = (n) => { this.news = [...this.news, n].slice(-10); };
        this.staffNews(ag, now, away, (addr) => machineOf({}, addr));
        const was = shared("pixel-hq.hp-kuota") ?? {}, q = quotaNews(await this.state(USAGE, 20000), was, usageThresholds(), now);
        if (JSON.stringify(q.next) !== JSON.stringify(was)) setShared("pixel-hq.hp-kuota", q.next);
        if (away) for (const n of q.news) add({ t: n.t, b: n.b ?? `Reset ${fmtClock(n.reset, now)}.`, l: n.b ? "info" : "warning" });
        if (new Date(now).getHours() >= RECAP_HOUR && shared("pixel-hq.hp-rekap") !== dayOf(now)) {
          setShared("pixel-hq.hp-rekap", dayOf(now));
          const n = recapOf((await readJson(historyFile()))?.runs, (await this.state("claude-sessions.json", 20000))?.sessions, now);
          if (n) add({ ...n, l: "info" });
        }
        this.sendHp(d.tasks, hpCfg, now, crew, sps).then(() => this.hpStatus(), () => {});
      }
      return changed;
    } finally { this.busy = false; }
  }

  // KALAU SEMUA KELAR: sesudah semuanya sepi selama GRACE_MS, staf yang tadi kerja disuruh nyimpen catatan (kalau
  // dipilih), lalu hibernate/shutdown (kalau dipilih). Sekali jalan, lalu mati sendiri.
  async powerTick(tasks, ag, now, tell, machine) {
    let kind = null, note = false;
    try { kind = shared("pixel-hq.power"); note = Boolean(shared("pixel-hq.note")); } catch {}
    const publish = (status) => { try { if (JSON.stringify(shared("pixel-hq.power-status") ?? null) !== JSON.stringify(status)) setShared("pixel-hq.power-status", status); } catch {} };
    this.worked ??= new Set();
    if (this.saving && !note) this.saving = null; // dibatalkan
    if (this.saving) return publish(await this.noteTick(ag, now, tell, machine));
    // kerja karena disuruh nyatet gak dihitung (kita gak sampai sini selama itu), jadi gak disuruh nyatet terus-terusan
    for (const a of ag) if (a.status === "working") this.worked.add(a.address);
    const staff = note ? ag.filter((a) => this.worked.has(a.address)) : [];
    const step = POWER[kind] ? kind : note ? "note" : null;
    let busy = step ? powerBusy(tasks, ag) : "";
    if (step === "note" && !busy && !staff.length) busy = "belum ada staf yang kerja";
    const p = this.power = powerStep(this.power, step, now, busy);
    publish(p && !p.fire ? (p.wait ? { wait: p.wait } : { at: p.at }) : null);
    if (!p) return;
    if (p.started) tell({ title: `Semua kelar: ${POWER[step] ?? "simpan catatan"} 2 menit lagi`, body: "Batalkan lewat tombol BATAL di papan kanban.", level: "warning", timeout: 110000 });
    if (!p.fire) return;
    this.power = null;
    if (staff.length) {
      this.saving = { at: now, left: new Map(staff.map((a) => [a.address, false])) };
      for (const a of staff) {
        const r = await hc(["send", a.address, NOTE_PROMPT]).catch(() => null);
        if (r?.code !== 0) return publish(this.noteFail(tell, `Gak bisa ngirim ke ${staffName(a)}`));
      }
      return publish({ wait: `${staff.length} staf lagi nyimpen catatan` });
    }
    setShared("pixel-hq.note", null);
    setShared("pixel-hq.power", null); // dimatikan dulu: sesudah bangun dari hibernate gak boleh jalan lagi
    const [cmd, args] = powerCommand(kind, window()?.platform);
    const failed = (why) => tell({ title: `${POWER[kind]} gagal`, body: why || "perintahnya ditolak sistem", level: "error", timeout: 60000 });
    exec(cmd, args, { timeout: 60000 }).then((r) => { if (r.code !== 0) failed(String(r.stderr || r.stdout || "").trim().split("\n").pop().slice(0, 160)); }, (e) => failed(String(e?.message ?? e)));
  }

  // Nunggu semua staf selesai nyatet: sempat kerja lalu berhenti, atau (Claude) ada balasan baru.
  async noteTick(ag, now, tell, machine) {
    const { at, left } = this.saving;
    for (const [addr, started] of left) {
      const a = ag.find((x) => x.address === addr);
      if (!a) return this.noteFail(tell, "Terminal staf ketutup sebelum selesai nyatet");
      if (a.status === "working" || a.status === "blocked") { left.set(addr, true); continue; }
      const j = !started && isClaude(a) ? await this.state(lastOf(addr), 10000, machine(addr)) : null;
      if (started || j?.at * 1000 >= at) left.delete(addr);
    }
    if (left.size) return now - at > NOTE_LIMIT_MS ? this.noteFail(tell, "Staf belum selesai nyatet setelah 10 menit") : { wait: `${left.size} staf lagi nyimpen catatan` };
    this.saving = null; this.worked.clear();
    setShared("pixel-hq.note", null);
    tell({ title: "Catatan sesi tersimpan", body: "Semua staf yang tadi kerja udah nyatet.", level: "info" });
    return null;
  }

  // Catatan gagal: komputer jangan dimatikan.
  noteFail(tell, why) {
    this.saving = null; this.power = null;
    setShared("pixel-hq.note", null); setShared("pixel-hq.power", null);
    tell({ title: "Simpan catatan gagal", body: `${why}. Komputer dibiarkan nyala.`, level: "error", timeout: 60000 });
    return null;
  }

  // Simpan hasil satu putaran. Kalau file udah diubah dialog kanban sejak dibaca (writeTextFile menolak),
  // baca ulang dan terapkan lagi perubahan mesin di atasnya. Dulu perubahan itu dibuang, jadi task yang barusan
  // dikirim (hc send) kehilangan tanda `sentAt` dan dikirim lagi di putaran berikutnya.
  async save(raw, d, before) {
    const patches = [], added = d.tasks.filter((t) => !before.has(t.id)), gone = [...before.keys()].filter((id) => !d.tasks.some((t) => t.id === id));
    for (const t of d.tasks) {
      const b = before.get(t.id), patch = b && patchOf(b, t);
      if (patch) patches.push({ id: t.id, before: b, patch });
    }
    let text = JSON.stringify(d, null, 2), expected = raw ?? null;
    for (let i = 0; i < 5; i++) {
      try { await writeTextFile(file(), text, expected); return true; } catch {}
      expected = await readTextFile(file()).catch(() => null);
      let fresh = null; try { fresh = expected ? JSON.parse(expected) : { tasks: [] }; } catch {}
      if (!fresh || typeof fresh !== "object") return false;
      text = JSON.stringify(mergeInto(fresh, patches, added, d.imported, gone, d.trash), null, 2);
    }
    return false;
  }
}
