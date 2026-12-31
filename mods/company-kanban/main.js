// Papan kanban: antrean, sedang dikerjakan, selesai. Tiap task terikat ke satu space (sesi).
// Task yang dipindah ke "Sedang dikerjakan" dikirim otomatis ke agent di space itu oleh
// company-status/kanban.js (mesinnya hidup terus, dialog ini cuma tampilan). Data: ~/.config/herdr-app/pixel-hq-kanban.json
// Task juga bisa ditambah dari terminal: pixel-hq-task "judul" (pixel-hq-task.py / .ps1 di folder ini).
// Gambar lampiran task disalin ke ~/.config/herdr-app/pixel-hq-kanban-img/; jalurnya ikut dikirim ke agent.
// OPSI LAIN di form: CEK setelah kelar, batas biaya, bawa hasil task sebelumnya, worktree, jam mulai dan ulang,
// SISA KUOTA, ADU dua agent, REVIEW oleh Claude kedua, AGENT (Codex, dll.), serta template (disimpan di pixel-hq-kanban-templates.json). NOTIF HP di atas: alamat ntfy/Discord/Slack/Telegram.
import { View, div, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, TextareaState, Textarea } from "gpui-base";
import { spaces, agents, terminals, panes, shared, setShared, theme, appHome, readTextFile, writeTextFile, closeOverlay, props, pickFolder, pickFiles, notify, run, hc, window, knownAgents } from "herdr";
import * as fs from "fs/promises";
import { grab, copyImage, fit, openImage, abs } from "./clipimg.js";

// Form cuma punya satu kotak: baris pertama jadi judul, sisanya detail. Baris pertama yang panjang dipotong di akhir kalimat
// pertamanya, biar judul kartunya tetap pendek. Yang dikirim ke agent tetap semuanya.
function splitTask(text) {
  const s = String(text ?? "").trim(), nl = s.indexOf("\n");
  const first = (nl < 0 ? s : s.slice(0, nl)).trim(), rest = nl < 0 ? "" : s.slice(nl + 1).trim();
  const m = first.length > 100 ? first.match(/^(.{10,160}?[.?!])\s+(\S.*)$/) : null;
  return m ? { title: m[1], detail: [m[2], rest].filter(Boolean).join("\n") } : { title: first, detail: rest };
}

const staffName = (a) => {
  const own = (shared("pixel-hq.names") ?? {})[a.pane]?.name; // nama acak/pilihan sendiri (company-agents/names.js)
  if (own) return own;
  const tab = (a.tab_name ?? "").trim();
  if (tab && !/^\d+$/.test(tab)) return tab;
  const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
  return a.pane_name || clean(a.title) || a.program?.name || a.address;
};
// Nama folder kerja staf (dari statusline, kalau gak ada dari panelnya); folder home jadi "~". Pembaca aslinya di company-status
// (folderAt di kanban.js, leafOf di hp.js): mod gak bisa impor dari folder mod lain.
const folderName = (path) => {
  const p = String(path ?? "").replace(/[\\/]+$/, "");
  return /^(\/(home\/[^/]+|root|Users\/[^/]+)|[A-Za-z]:[\\/]Users[\\/][^\\/]+)$/.test(p) ? "~" : p.split(/[\\/]/).pop();
};
const staffFolder = (a) => {
  const k = terminals().find((x) => x.address === a.address), said = k?.labels?.["agent.cwd"];
  if (said || /(^|[\\/])wsl(\.exe)?$/i.test(String(k?.foreground?.argv?.[0] ?? k?.foreground?.name ?? ""))) return folderName(said);
  return folderName(panes().find((p) => p.pane === a.pane)?.cwd);
};
const MODELS = ["opus", "sonnet", "haiku", "fable"];
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const PRIORITIES = ["normal", "tinggi", "rendah"];
const PRI_COLOR = { tinggi: "#f38ba8", normal: null, rendah: "#7f849c" };
const LIMITS = [0, 10, 30, 60, 120];
const COSTS = [0, 0.5, 1, 2, 5];
const REPEAT_KEYS = ["", "harian", "kerja"];
const REPEATS = { harian: "tiap hari", kerja: "hari kerja" };
const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const MONO = "JetBrains Mono, Menlo, monospace";
const CHECK_COLOR = "#74c7ec";
const file = () => `${appHome()}/pixel-hq-kanban.json`;
const tplFile = () => `${appHome()}/pixel-hq-kanban-templates.json`;
const COLS = [
  { id: "todo", label: "ANTREAN", color: "#89b4fa" },
  { id: "doing", label: "SEDANG DIKERJAKAN", color: "#f9b84a" },
  { id: "done", label: "SELESAI", color: "#a6e3a1" },
];
// Field yang diisi mesin selama task jalan; dibuang tiap task dipindah atau diulang.
const RUNTIME = ["sentAt", "agent", "seen", "byTab", "oldPanes", "finishedAt", "preIdx", "prevSaved", "prevModel", "prevEffort", "tries", "failed", "failedAt", "overdue", "result", "resultWanted", "resultAt",
  "startedAt", "stopWanted", "stopped", "asking", "askingSince", "askedMs", "held", "noHold", "notifyDone", "cost", "tokens", "costStart", "tokStart",
  "checkWanted", "checking", "checkAt", "checkRounds", "checkOk", "checkLog", "idleAt", "fixAt", "overCost", "resultFrom", "choices", "question", "diff", "git", "logged", "agentName", "ranModel",
  "reviewing", "reviewSkip", "reviewRounds", "reviewOk", "reviewErr", "reviewLog", "reviewCost", "mergeWanted", "merging", "mergeNext", "mergeRounds", "mergeErr", "merged", "dropWanted",
  "answered", "fromSpare", "splitWanted", "plan", "planErr", "planCost", "prWanted", "prBusy", "prUrl", "prDraft", "prState", "prCi", "trashWanted", "trashTries", "trashed", "duelWon", "duelLost", "impact", "impactWanted"];
// Pilihan task yang boleh kosong; dibuang dulu tiap task disimpan dari form, lalu diisi lagi yang dipilih.
const OPTIONAL = ["model", "effort", "priority", "limitMin", "limitStop", "after", "afterTitle", "target", "targetName",
  "check", "review", "app", "appName", "costMax", "carry", "worktree", "atTime", "startAt", "repeat", "runNow", "images", "spare"];
const IMG_DIR = "pixel-hq-kanban-img";
const MAX_IMGS = 6;
const imagesOf = (t) => (Array.isArray(t?.images) ? t.images.filter((x) => typeof x?.file === "string" && x.file) : []);
// file gambar yang gak dipakai task mana pun (lagi), dari daftar `files`
const unused = (files, tasks) => { const used = new Set(tasks.flatMap((t) => imagesOf(t).map((x) => x.file))); return files.filter((f) => !used.has(f)); };
const unlinkAll = (files) => Promise.all(files.map((f) => fs.unlink(abs(f)).catch(() => {})));
// SAMPAH. TRASH_DAYS dan trashTasks sama dengan company-status/kanban.js; yang membuang isi kedaluwarsa mesinnya.
const TRASH_DAYS = 30;
const trashOf = (d) => (Array.isArray(d.trash) ? d.trash : []);
const everyTask = (d) => [...d.tasks, ...trashOf(d)]; // gambar task di Sampah masih dipakai
function trashTasks(d, ids, now, unlink = true) {
  const gone = d.tasks.filter((t) => ids.includes(t.id));
  if (!gone.length) return;
  d.tasks = d.tasks.filter((t) => !ids.includes(t.id));
  const trash = trashOf(d).filter((x) => !ids.includes(x.id));
  for (const t of gone) {
    const waiters = [];
    if (unlink) for (const x of d.tasks) if (x.after === t.id) { waiters.push({ id: x.id, ...(x.carry ? { carry: true } : {}) }); delete x.after; delete x.afterTitle; delete x.carry; }
    trash.push({ ...t, deletedAt: now, ...(waiters.length ? { waiters } : {}) });
  }
  d.trash = trash;
}
// Pekerjaan mesin yang belum tuntas waktu dihapus gak dilanjutkan sendiri sesudah dipulihkan.
const HALF_DONE = ["restore", "stopWanted", "mergeWanted", "merging", "mergeNext", "dropWanted", "prWanted", "prBusy", "trashWanted", "trashTries", "runNow", "splitWanted"];
// Balikin task dari Sampah. Yang tadinya lagi jalan masuk Antrean (gak dikirim ulang sendiri), jadwal yang udah lewat
// gak langsung jalan, dan yang tadinya nunggu task ini disambung lagi kalau belum terkirim.
function restoreTasks(d, ids, now) {
  const back = trashOf(d).filter((t) => ids.includes(t.id));
  d.trash = trashOf(d).filter((t) => !ids.includes(t.id));
  const fresh = back.filter((x) => !d.tasks.some((y) => y.id === x.id));
  for (const { deletedAt, waiters, ...t } of fresh) {
    for (const k of HALF_DONE) delete t[k];
    if (t.column === "doing" && !t.failed) { for (const k of RUNTIME) delete t[k]; t.column = "todo"; }
    if (t.column === "todo") {
      if (t.startAt <= now) { if (t.repeat && t.atTime) t.startAt = nextRun(t.atTime, t.repeat, now); else { delete t.startAt; delete t.atTime; delete t.repeat; } }
      t.note = "Dipulihkan dari Sampah";
    }
    d.tasks.push(t);
  }
  for (const x of fresh) for (const w of x.waiters ?? []) {
    const t = d.tasks.find((y) => y.id === w.id);
    if (t && !t.after && (t.column === "todo" || (t.column === "doing" && !t.sentAt))) Object.assign(t, { after: x.id, afterTitle: x.title }, w.carry ? { carry: true } : {});
  }
  return fresh.length;
}
// Apakah `t` (lewat rantai "SETELAH") nunggu task `id`. Dipakai biar edit gak bikin task saling nunggu selamanya.
const waitsFor = (t, id, byId) => {
  const seen = new Set();
  for (let x = t; x?.after && !seen.has(x.id); x = byId.get(x.after)) { if (x.after === id) return true; seen.add(x.id); }
  return false;
};
// Sama dengan company-status/kanban.js (mod gak bisa impor dari folder mod lain).
const PRI = { tinggi: 0, normal: 1, rendah: 2 };
const sortTasks = (a, b) => (PRI[a.priority ?? "normal"] - PRI[b.priority ?? "normal"]) || ((a.order ?? a.created) - (b.order ?? b.created));
const fmtDur = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60);
  if (h) return `${h} jam ${m % 60} mnt`;
  if (m) return `${m} mnt ${s % 60} dtk`;
  return `${s} dtk`;
};
// Jam mulai: sama dengan company-status/kanban.js (tests/js/dialog.test.js membandingkan keduanya).
function parseClock(s) {
  const m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(String(s ?? ""));
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}
function nextRun(atTime, repeat, fromMs) {
  const [h, m] = String(atTime).split(":").map(Number);
  const d = new Date(fromMs);
  d.setHours(h, m, 0, 0);
  if (d.getTime() <= fromMs) d.setDate(d.getDate() + 1);
  if (repeat === "kerja") while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  d.setHours(h, m, 0, 0); // pergantian jam musim panas
  return d.getTime();
}
const fmtWhen = (ms) => {
  const d = new Date(ms), p = (n) => String(n).padStart(2, "0"), hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const day = new Date(ms); day.setHours(0, 0, 0, 0);
  const n = Math.round((day.getTime() - today.getTime()) / 86400000);
  return n === 0 ? `hari ini ${hm}` : n === 1 ? `besok ${hm}` : `${HARI[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1} ${hm}`;
};
const fmtTok = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));
const fmtUsd = (n) => `$${Number(n).toFixed(n < 1 ? 2 : Number.isInteger(n) ? 0 : 2)}`;
// Biaya dan token task (dari label statusline staf, dihitung mesin kanban). "" kalau belum ada angkanya.
const costText = (t) => [typeof t.cost === "number" && t.cost > 0 && `$${t.cost.toFixed(2)}`, typeof t.tokens === "number" && t.tokens > 0 && `${fmtTok(t.tokens)} token`].filter(Boolean).join(" · ");
const reviewText = (t) => (t.reviewOk ? "lolos" : t.reviewErr ? "gak jalan" : t.reviewRounds ? `ada temuan ${t.reviewRounds}x` : "");
const diffText = (df) => (df ? `± ${df.files} file +${df.add} −${df.del}${df.fresh ? ` · ${df.fresh} file baru` : ""}` : "");
const stamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };
const sortedIn = (tasks, col) => {
  const l = tasks.filter((x) => x.column === col);
  return col === "done" ? l.sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)) : l.sort(sortTasks);
};
// Rencana dari PECAH jadi task beneran. Pilihan task asalnya ikut (model, worktree, cek, ...); yang harus berurutan
// disambung lewat SETELAH. Task lain yang tadinya nunggu task asal jadi nunggu task terakhir.
function planTasks(t, column, now, id) {
  const { plan, planErr, planCost, note, after, afterTitle, carry, target, targetName, duel, ...rest } = t;
  const l = plan.map((p, i) => ({ ...rest, id: id(), title: p.title, detail: p.detail, column, created: now, order: now + i, ...(column === "doing" ? { startedAt: now, note: "Nunggu dikirim ke agent…" } : {}) }));
  for (const x of l) if (!x.detail) delete x.detail;
  plan.forEach((p, i) => {
    const dep = p.after == null ? null : l[p.after];
    if (dep) Object.assign(l[i], { after: dep.id, afterTitle: dep.title, carry: true });
    else if (after) Object.assign(l[i], { after, afterTitle, ...(carry ? { carry } : {}) });
  });
  return l;
}
const newId = () => `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// Baca, ubah, tulis. Kalau mesin kanban nulis di sela-selanya (writeTextFile menolak), baca ulang dan ulangi
// `fn` di atas isi yang baru, jadi klik kamu gak hilang diam-diam. `fn` harus aman dijalankan ulang.
async function mutate(fn) {
  for (let i = 0; ; i++) {
    const raw = await readTextFile(file()).catch(() => null);
    let d; try { d = raw ? JSON.parse(raw) : null; } catch { d = null; }
    d = d && Array.isArray(d.tasks) ? d : { tasks: [] };
    fn(d);
    try { await writeTextFile(file(), JSON.stringify(d, null, 2), raw); return d; }
    catch (e) { if (i >= 4) throw e; }
  }
}

function toMarkdown(tasks) {
  const out = [`# Kanban Pixel HQ`, ``, `Diekspor ${new Date().toLocaleString()}`, ``];
  for (const c of COLS) {
    out.push(`## ${c.label} (${tasks.filter((t) => t.column === c.id).length})`, ``);
    for (const t of sortedIn(tasks, c.id)) {
      const tags = [t.spaceName, t.priority && t.priority !== "normal" && `prioritas ${t.priority}`, t.model, t.effort, t.targetName, t.failed && (t.stopped ? "DIHENTIKAN" : `GAGAL: ${t.failed}`),
        !t.failed && t.asking && "PERLU JAWABAN", !t.failed && t.held && "DITAHAN", t.limitMin && `batas ${t.limitMin} mnt${t.limitStop ? ", lewat = dihentikan" : ""}`,
        t.costMax && `batas biaya ${fmtUsd(t.costMax)}`, t.check && `cek: ${t.check}${t.checkOk ? " (lolos)" : t.checkRounds ? ` (gagal ${t.checkRounds}x)` : ""}`,
        t.review && `review${reviewText(t) ? `: ${reviewText(t)}` : ""}`, t.app && `agent ${t.appName ?? t.app}`, t.merged && `digabung ke ${t.merged}`,
        t.worktree && `worktree${t.wtBranch ? ` ${t.wtBranch}` : ""}`, t.repeat && `${REPEATS[t.repeat]} ${t.atTime}`, !t.repeat && t.startAt && t.column === "todo" && `mulai ${fmtWhen(t.startAt)}`,
        t.sentAt && t.finishedAt && `durasi ${fmtDur(t.finishedAt - t.sentAt)}`, costText(t), diffText(t.diff)].filter(Boolean);
      out.push(`- [${c.id === "done" ? "x" : " "}] **${t.title}**${tags.length ? ` (${tags.join(", ")})` : ""}`);
      if (t.detail) out.push(`  ${t.detail.replace(/\n/g, "\n  ")}`);
      for (const x of imagesOf(t)) out.push(`  - gambar: ${abs(x.file)}`);
      if (t.result) out.push(``, `  > ${t.result.slice(0, 600).replace(/\n/g, "\n  > ")}`, ``);
    }
    out.push(``);
  }
  return out.join("\n");
}

export default class Kanban extends View {
  init(_p, cx) {
    this.tasks = [];
    this.spaceIdx = 0;
    this.col = "todo";
    this.agentIdx = 0;
    this.modelIdx = 0;
    this.effortIdx = 0;
    this.priIdx = 0;
    this.limitIdx = 0;
    this.limitStop = false; // lewat batas waktu/biaya: true = agent dihentikan, false = cuma diingatkan
    this.afterIdx = 0;
    this.costIdx = 0;
    this.costOther = null; // batas biaya dari terminal yang gak ada di COSTS (mis. $1.50), dijaga waktu diedit
    this.carry = false;
    this.worktree = false;
    this.spare = false; // jalan sendiri di hari terakhir sebelum kuota mingguan reset
    this.duel = null;   // lawan di ADU: { app, appName, model, label }, atau null
    this.sure = null;   // id task yang tombol BUANG-nya udah diklik sekali
    this.review = shared("pixel-hq.review") === true; // pilihan terakhir diingat, juga setelah Herdr ditutup
    this.app = null; // agent yang ngerjain: null = otomatis, atau { key, name } dari knownAgents()
    this.known = new Map(); // mesin ("" = komputer ini) -> { at, ok, list: agent yang terpasang di sana }
    this.repeatIdx = 0;
    this.more = false; // baris OPSI LAIN kebuka
    this.templates = [];
    this.tplIdx = 0;
    this.pushOpen = false;
    this.pushTestAt = 0;
    this.answers = new Map(); // id task -> kotak isian jawaban (kartu PERLU JAWABAN)
    this.editing = null; // id task yang lagi diedit di form, atau null (form bikin task baru)
    this.open = new Set(); // kartu yang hasil kerjanya dibuka penuh
    this.msg = "";
    this.trash = [];        // task di Sampah
    this.trashOpen = false; // daftar Sampah lagi ditampilkan (menggantikan kolom)
    this.undo = null;       // id yang barusan dihapus: tombol BATAL HAPUS selama pesannya masih tampil
    this.imgs = [];    // gambar di form: { file, w, h, bytes, fresh } (fresh = baru disalin, belum milik task mana pun)
    this.dropped = []; // gambar task yang lagi diedit yang dilepas dari form: baru dihapus waktu SIMPAN
    const load = (cx) => cx.spawn(async (cx) => {
      const raw = await readTextFile(file()).catch(() => null);
      try {
        const t = raw ? (JSON.parse(raw).tasks ?? []) : [];
        const trash = raw ? trashOf(JSON.parse(raw)) : [];
        if (JSON.stringify([t, trash]) !== JSON.stringify([this.tasks, this.trash])) {
          this.tasks = t; this.trash = trash;
          // kotak jawaban buat kartu PERLU JAWABAN: dibuat di sini (bukan waktu render), dibuang kalau udah gak nanya
          for (const x of t) if (x.asking && !x.failed) this.answerState(x.id);
          for (const id of [...this.answers.keys()]) if (!t.some((x) => x.id === id && x.asking)) this.answers.delete(id);
          cx.notify();
        } else if (t.some((x) => x.column === "doing" && x.sentAt && !x.failed)) cx.notify(); // durasi yang lagi jalan
      } catch {}
    });
    load(cx);
    this.loadTemplates(cx);
    this.loadAgents(cx);
    cx.timer.every(2000, (cx) => { if (this.msg && Date.now() - this.msgAt > 8000) { this.msg = ""; cx.notify(); } if (shared("pixel-hq.power") || shared("pixel-hq.note")) cx.notify(); load(cx); this.loadAgents(cx); });
    this.text = TextareaState.new({ placeholder: "Tulis task buat agent (baris pertama = judul)" });
    this.text.set_auto_grow(2, 8);
    this.check = InputState.new({ placeholder: "Cek setelah kelar, mis. npm test" });
    this.at = InputState.new({ placeholder: "Jam mulai, 22:00" });
    const push = shared("pixel-hq.push");
    this.pushMode = push?.mode === "always" ? "always" : "away";
    this.pushUrl = InputState.new({ placeholder: "https://ntfy.sh/topik-rahasiamu, atau webhook Discord/Slack/Telegram", value: typeof push?.url === "string" ? push.url : "" });
    // Enter = tambah, Shift+Enter = baris baru. Kotaknya selalu menyisipkan baris baru dulu, jadi yang dari Enter dibuang lagi.
    this.text.on("submit", (e, cx) => {
      if (e?.shift) return;
      const v = this.text.value(), at = this.text.selected_range().start;
      if (v[at - 1] === "\n") this.text.set_value(v.slice(0, at - 1) + v.slice(at));
      this.add(cx);
    });
    for (const st of [this.check, this.at]) st.on("submit", (_e, cx) => this.add(cx));
    this.pushUrl.on("submit", (_e, cx) => this.savePush(cx));
    // Ctrl+V gambar (tempelan tanpa teks) di kotak task = lampirkan ke task
    this.text.on("paste_other", (_e, cx) => this.pasteImage(cx));
    cx.spawn(async () => this.sweepImages());
    this.text.focus();
    cx.timer.after(200, () => this.text.focus());
    const sp = spaces();
    this.spaceIdx = Math.max(0, sp.findIndex((s) => s.active));
  }

  async close() { await this.discardImages(); }

  // Agent yang terpasang di mesin space yang kepakai (form dan kartu yang ditahan). Dicek sekali per mesin.
  loadAgents(cx) {
    const sps = spaces(), held = this.tasks.filter((t) => t.held).map((t) => t.space);
    for (const m of new Set([this.space(), ...sps.filter((s) => held.includes(s.id))].filter(Boolean).map((s) => s.machine ?? ""))) {
      const k = this.known.get(m);
      if (k && (k.ok || Date.now() - k.at < 60000)) continue; // yang gagal dicoba lagi semenit kemudian
      const entry = { at: Date.now(), ok: false, list: [] };
      this.known.set(m, entry);
      cx.spawn(async (cx) => {
        const l = await knownAgents(m ? { on: m } : {}).catch(() => null);
        if (!l) return;
        entry.ok = true; entry.list = l.filter((a) => a.installed && a.run?.length).map((a) => ({ key: a.key, name: a.name }));
        cx.notify();
      });
    }
  }
  appsIn(sp) { return this.known.get(sp?.machine ?? "")?.list ?? []; }

  space() { const sp = spaces(); return sp[this.spaceIdx % Math.max(1, sp.length)] ?? null; }

  // --- gambar lampiran: ditempel (Ctrl+V di kotak task), diseret ke form, atau dipilih lewat + GAMBAR.
  // Disalin ke pixel-hq-kanban-img/ dan baru jadi milik task waktu TAMBAH/SIMPAN.
  imageBase() { return `${IMG_DIR}/k-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`; }

  attach(results, cx) {
    let why = null;
    for (const r of results) {
      if (r.file && this.imgs.length < MAX_IMGS) this.imgs.push({ file: r.file, w: r.w, h: r.h, bytes: r.bytes, fresh: true });
      else if (r.file) { fs.unlink(abs(r.file)).catch(() => {}); why = `maksimal ${MAX_IMGS} gambar per task`; }
      else why = r.why;
    }
    if (why) this.say(`Gambar gak dilampirkan: ${why}.`, cx); else cx.notify();
  }

  pasteImage(cx) {
    cx.spawn(async (cx) => {
      await fs.mkdir(abs(IMG_DIR), { recursive: true }).catch(() => {});
      this.attach([await grab(this.imageBase())], cx);
    });
  }

  async addFiles(paths, cx) {
    await fs.mkdir(abs(IMG_DIR), { recursive: true }).catch(() => {});
    const out = [];
    for (const p of (paths ?? []).slice(0, MAX_IMGS)) out.push(await copyImage(p, this.imageBase()));
    this.attach(out, cx);
  }

  pickImages(cx) {
    cx.spawn(async (cx) => {
      const files = await pickFiles({ prompt: "Lampirkan gambar", multiple: true }).catch(() => null);
      if (files?.length) await this.addFiles(files, cx);
    });
  }

  unattach(i, cx) {
    const [x] = this.imgs.splice(i, 1);
    if (x?.fresh) fs.unlink(abs(x.file)).catch(() => {}); else if (x) this.dropped.push(x.file);
    cx.notify();
  }

  // Gambar baru di form yang gak jadi dipakai (batal, form ditutup, ganti ke edit task lain): file-nya dibuang.
  async discardImages() {
    const fresh = this.imgs.filter((x) => x.fresh).map((x) => x.file);
    this.imgs = []; this.dropped = [];
    await unlinkAll(fresh);
  }

  // Sekali waktu dibuka: file di pixel-hq-kanban-img/ yang gak dipakai task mana pun dan umurnya lebih dari sehari
  // (form ditutup paksa sebelum TAMBAH) dibuang.
  async sweepImages() {
    const names = await fs.readdir(abs(IMG_DIR)).catch(() => null);
    if (!names?.length) return;
    const raw = await readTextFile(file()).catch(() => null);
    let tasks = null;
    try { const d = raw ? JSON.parse(raw) : { tasks: [] }; tasks = Array.isArray(d.tasks) ? everyTask(d) : null; } catch { return; }
    if (!tasks) return;
    const now = Date.now();
    const old = names.filter((n) => { const ts = Number(/^k-(\d{10,})-/.exec(n)?.[1]); return ts && now - ts > 24 * 3600 * 1000; }).map((n) => `${IMG_DIR}/${n}`);
    await unlinkAll(unused(old, tasks));
  }

  // agent yang bisa dipilih di space terpilih; indeks 0 = otomatis (agent mana pun yang nganggur)
  choices() {
    const sp = this.space();
    return sp ? agents().filter((a) => a.space === sp.id) : [];
  }
  // task yang bisa ditunggu: yang belum selesai; indeks 0 = gak nunggu siapa-siapa.
  // Waktu ngedit, task itu sendiri dan task yang (lewat rantai) nunggu dia gak bisa dipilih.
  afterChoices() {
    const byId = new Map(this.tasks.map((x) => [x.id, x])), id = this.editing;
    return this.tasks.filter((x) => x.column !== "done" && !x.repeat && (!id || (x.id !== id && !waitsFor(x, id, byId)))).sort(sortTasks);
  }
  agentLabel(a) { return staffName(a); }
  say(text, cx) { this.msg = text; this.msgAt = Date.now(); this.undo = null; cx.notify(); }

  // Baca-ubah-tulis papan, lalu tampilkan hasilnya. Gagal nyimpan = pesan di atas papan, bukan diam-diam.
  change(fn, cx, then) {
    cx.spawn(async (cx) => {
      try { const d = await mutate(fn); this.tasks = d.tasks; this.trash = trashOf(d); cx.notify(); if (then) await then(d, cx); }
      catch (e) { this.say(`Gagal nyimpan papan: ${e?.message ?? e}`, cx); }
    });
  }

  // Isian form yang gak kebaca. "" = aman.
  formError() {
    const at = this.at.value().trim();
    if (at && !parseClock(at)) return `Jam "${at}" gak kebaca, pakai format 22:00.`;
    if (this.repeatIdx && !at) return "ULANG butuh JAM mulai.";
    if (this.spare && at) return "Pilih salah satu: JAM mulai atau SISA KUOTA.";
    if (this.duel && this.repeatIdx) return "ADU gak bisa dijadwalkan berulang.";
    return "";
  }

  // Pilihan form sekarang, sebagai field task (yang kosong gak diisi).
  formFields(sp) {
    const f = {};
    const pick = this.choices()[this.agentIdx - 1];
    if (this.modelIdx) f.model = MODELS[this.modelIdx - 1];
    if (this.effortIdx) f.effort = EFFORTS[this.effortIdx - 1];
    if (this.priIdx) f.priority = PRIORITIES[this.priIdx];
    if (this.limitIdx) f.limitMin = LIMITS[this.limitIdx];
    const cost = this.costIdx ? COSTS[this.costIdx] : this.costOther;
    if (cost) f.costMax = cost;
    if (this.limitStop && (f.limitMin || f.costMax)) f.limitStop = true;
    const dep = this.afterChoices()[this.afterIdx - 1];
    if (dep) { f.after = dep.id; f.afterTitle = dep.title; if (this.carry) f.carry = true; }
    if (pick) { f.target = pick.address; f.targetName = this.agentLabel(pick); }
    if (this.app && (!pick || this.worktree)) { f.app = this.app.key; f.appName = this.app.name; }
    if (this.review) f.review = true;
    if (this.imgs.length) f.images = this.imgs.map(({ file, w, h, bytes }) => ({ file, w, h, bytes }));
    const check = this.check.value().trim();
    if (check) f.check = check.slice(0, 500);
    if (this.worktree) f.worktree = true;
    if (this.spare) f.spare = true;
    const at = parseClock(this.at.value());
    if (at) {
      const rep = REPEAT_KEYS[this.repeatIdx];
      f.atTime = at; f.startAt = nextRun(at, rep, Date.now());
      if (rep) f.repeat = rep;
    }
    return { ...splitTask(this.text.value()), space: sp.id, spaceName: sp.name, ...f };
  }

  // Jam mulai dan bawa hasil cuma buat task itu; pilihan lain (model, cek, worktree, ...) tetap buat task berikutnya.
  resetForm() { this.editing = null; this.text.set_value(""); this.afterIdx = 0; this.imgs = []; this.dropped = []; this.carry = false; this.at.set_value(""); this.repeatIdx = 0; this.spare = false; this.duel = null; }

  // Lawan yang bisa dipilih di ADU: agent lain yang terpasang, atau Claude dengan model lain.
  rivals() {
    const main = this.app?.key ?? "claude", model = this.modelIdx ? MODELS[this.modelIdx - 1] : null;
    return [...this.appsIn(this.space()).filter((a) => a.key !== main && a.key !== "claude").map((a) => ({ app: a.key, appName: a.name, label: a.name })),
      ...MODELS.filter((m) => main !== "claude" || m !== model).map((m) => ({ model: m, label: `Claude ${m}` }))];
  }

  add(cx) {
    const sp = this.space();
    if (!this.text.value().trim() || !sp) return;
    const err = this.formError();
    if (err) { this.say(err, cx); return; }
    if (this.editing) return this.saveEdit(cx);
    const now = Date.now();
    const task = { id: newId(), ...this.formFields(sp), column: "todo", created: now, order: now };
    if (task.spare) task.note = "Nunggu sisa kuota di hari terakhir sebelum reset mingguan";
    const list = [task];
    if (this.duel) {
      const r = this.duel, g = task.id.slice(-4), mine = task.appName ?? `Claude${task.model ? ` ${task.model}` : ""}`;
      const { app, appName, model, effort, ...rest } = task;
      let id = newId(); while (id.slice(-4) === g) id = newId();
      Object.assign(task, { worktree: true, duel: { g, vs: r.label } });
      list.push({ ...rest, id, order: now + 1, worktree: true, duel: { g, vs: mine }, ...(r.app ? { app: r.app, appName: r.appName } : { model: r.model, ...(effort ? { effort } : {}) }) });
    }
    if (task.startAt) for (const task of list) task.note = task.repeat ? `Jadwal ${REPEATS[task.repeat]} ${task.atTime}` : `Mulai ${fmtWhen(task.startAt)}`;
    this.resetForm();
    this.change((d) => d.tasks.push(...list), cx);
  }

  // Isi form dari task atau template (pilihan yang gak ada lagi dilewati).
  fillForm(task) {
    this.text.set_value([task.title, task.detail].filter(Boolean).join("\n"));
    const sps = spaces();
    let si = sps.findIndex((s) => s.id === task.space);
    if (si < 0) si = sps.findIndex((s) => s.name === task.spaceName);
    if (si >= 0) this.spaceIdx = si;
    const ai = task.target ? this.choices().findIndex((a) => a.address === task.target) : -1;
    this.agentIdx = ai + 1;
    this.modelIdx = task.model ? MODELS.indexOf(task.model) + 1 : 0;
    this.effortIdx = task.effort ? EFFORTS.indexOf(task.effort) + 1 : 0;
    this.priIdx = Math.max(0, PRIORITIES.indexOf(task.priority ?? "normal"));
    this.limitIdx = Math.max(0, LIMITS.indexOf(task.limitMin ?? 0));
    this.limitStop = Boolean(task.limitStop);
    const ci = COSTS.indexOf(task.costMax ?? 0);
    this.costIdx = Math.max(0, ci);
    this.costOther = ci < 0 ? task.costMax : null;
    this.afterIdx = task.after ? this.afterChoices().findIndex((x) => x.id === task.after) + 1 : 0;
    this.carry = Boolean(task.carry);
    this.check.set_value(task.check ?? "");
    this.worktree = Boolean(task.worktree);
    this.spare = Boolean(task.spare); this.duel = null;
    this.review = Boolean(task.review);
    this.app = task.app ? { key: task.app, name: task.appName ?? task.app } : null;
    this.at.set_value(task.atTime ?? "");
    this.repeatIdx = Math.max(0, REPEAT_KEYS.indexOf(task.repeat ?? ""));
    if (task.check || task.costMax || task.carry || task.worktree || task.atTime || task.spare) this.more = true;
    return { si, ai };
  }

  // Isi form dengan task yang mau diubah. Bisa buat task di Antrean dan task yang gagal/dihentikan.
  startEdit(task, cx) {
    if (this.editing !== task.id) this.discardImages();
    this.editing = task.id;
    this.imgs = imagesOf(task).map((x) => ({ ...x, fresh: false }));
    this.dropped = [];
    const { si, ai } = this.fillForm(task);
    this.text.focus();
    const lost = [si < 0 && `space "${task.spaceName ?? "?"}"`, task.target && ai < 0 && `staf ${task.targetName ?? "?"}`].filter(Boolean);
    this.say(lost.length ? `Ngedit "${task.title.slice(0, 40)}". ${lost.join(" dan ")} udah gak ada, pilih lagi.` : `Ngedit "${task.title.slice(0, 40)}". SIMPAN kalau udah, BATAL buat batal.`, cx);
  }

  cancelEdit(cx) { this.discardImages(); this.resetForm(); this.say("Edit dibatalin.", cx); }

  saveEdit(cx) {
    const id = this.editing, f = this.formFields(this.space());
    const fresh = this.imgs.filter((x) => x.fresh).map((x) => x.file), dropped = this.dropped;
    let result = "", saved = false;
    this.resetForm();
    cx.spawn(async (cx) => {
      try {
        const d = await mutate((d) => {
          const t = d.tasks.find((x) => x.id === id);
          if (!t) { result = "Task-nya udah dihapus, gak jadi diubah."; return; }
          if (t.column !== "todo" && !t.failed) { result = "Task-nya keburu jalan, gak jadi diubah."; return; }
          for (const k of [...OPTIONAL, "plan", "planErr", "splitWanted"]) delete t[k];
          Object.assign(t, f);
          if (t.failed) t.note = "Diubah. Klik ULANGI buat kirim lagi.";
          else if (t.startAt) t.note = t.repeat ? `Jadwal ${REPEATS[t.repeat]} ${t.atTime}` : `Mulai ${fmtWhen(t.startAt)}`;
          result = "Task disimpan."; saved = true;
        });
        this.tasks = d.tasks;
        this.say(result, cx);
        // gambar yang dilepas dari task dibuang; kalau gak jadi disimpan, gambar baru yang dibuang
        await unlinkAll(unused(saved ? dropped : fresh, everyTask(d)));
      } catch (e) { this.say(`Gagal nyimpan papan: ${e?.message ?? e}`, cx); await unlinkAll(fresh); }
    });
  }

  move(id, column, cx) {
    if (this.editing === id) this.resetForm();
    this.change((d) => {
      const t = d.tasks.find((x) => x.id === id); if (!t) return;
      t.column = column;
      for (const k of RUNTIME) delete t[k];
      delete t.restore; // perintah pemulihan yang belum terkirim ikut batal kalau task dipindah manual
      if (column !== "todo") { delete t.startAt; delete t.atTime; delete t.repeat; delete t.runNow; delete t.spare; } // dijalankan manual: jadwalnya batal
      t.note = column === "doing" ? "Nunggu dikirim ke agent…" : "";
      if (column === "doing") t.startedAt = Date.now();
    }, cx);
  }

  // Jadwal berulang: jalankan salinannya sekarang (mesin yang bikin), jadwalnya tetap.
  runNow(id, cx) {
    this.change((d) => {
      const t = d.tasks.find((x) => x.id === id);
      if (!t || !t.repeat || t.column !== "todo") return;
      t.runNow = true; t.note = "Dijalankan sekarang juga…";
    }, cx);
  }

  retry(id, cx) {
    if (this.editing === id) this.resetForm();
    this.change((d) => {
      const t = d.tasks.find((x) => x.id === id); if (!t) return;
      for (const k of RUNTIME) delete t[k];
      delete t.restore; // kalau gak, model lama dikirim lagi tepat sebelum prompt-nya
      t.column = "doing"; t.startedAt = Date.now(); t.note = "Diulang, nunggu dikirim ke agent…";
    }, cx);
  }

  // Minta mesin kanban menghentikan task yang lagi dikerjakan (tombol stop agent, sama kayak Esc).
  // Mesinnya yang menekan, biar gak keburu dianggap "kelar" waktu agent berhenti.
  stop(id, cx) {
    this.change((d) => {
      const t = d.tasks.find((x) => x.id === id);
      if (!t || t.column !== "doing" || t.failed) return;
      t.stopWanted = true; t.note = "Menghentikan…";
    }, cx);
  }

  closeSelf() { const overlay = props()?.overlay; if (overlay) closeOverlay(overlay); }

  // Buka terminal staf yang pegang task ini (buat lihat kerjanya atau jawab pertanyaannya). Dialog ditutup biar gak nutupin.
  look(task, cx) {
    const a = task.agent ? agents().find((x) => x.address === task.agent) : null;
    if (!a) { this.say("Stafnya udah gak ada (terminalnya ditutup).", cx); return; }
    try { run("agent.focus", { terminal: a.address }); } catch (e) { this.say(`Gagal buka terminal: ${e?.message ?? e}`, cx); return; }
    this.closeSelf();
  }

  // Jawab pertanyaan staf langsung dari kartu (sama kayak ngetik di terminalnya lalu Enter).
  // Mesin kanban lanjut memantau sendiri begitu stafnya kerja lagi.
  answerState(id) {
    let st = this.answers.get(id);
    if (!st) {
      st = InputState.new({ placeholder: "Ketik jawaban buat staf, Enter buat kirim" });
      st.on("submit", (_e, cx) => { const t = this.tasks.find((x) => x.id === id); if (t) this.answer(t, st.value(), cx); });
      this.answers.set(id, st);
    }
    return st;
  }
  answer(task, text, cx) {
    const msg = String(text ?? "").trim();
    if (!msg) return;
    const a = task.agent ? agents().find((x) => x.address === task.agent) : null;
    if (!a) { this.say("Stafnya udah gak ada (terminalnya ditutup).", cx); return; }
    cx.spawn(async (cx) => {
      const r = await hc(["send", a.address, msg]).catch((e) => ({ code: 1, stderr: String(e?.message ?? e) }));
      if (r.code !== 0) { this.say(`Gagal kirim jawaban: ${String(r.stderr ?? "").trim().split("\n").pop() || "hc send gagal"}`, cx); return; }
      this.answers.get(task.id)?.set_value("");
      this.say(`Jawaban dikirim ke ${staffName(a)}: "${msg.slice(0, 60)}". Kartunya jalan lagi begitu dia mulai kerja.`, cx);
    });
  }

  // Task yang stafnya nanya balik, tapi kamu anggap udah beres: pindah ke Selesai, hasilnya tetap disimpan.
  markDone(id, cx) {
    this.change((d) => {
      const t = d.tasks.find((x) => x.id === id);
      if (!t || !t.asking || t.column !== "doing") return;
      const now = Date.now();
      t.askedMs = (t.askedMs ?? 0) + Math.max(0, now - (t.askingSince ?? now)); // nunggu jawaban gak dihitung ke durasi
      delete t.asking; delete t.askingSince; delete t.choices; delete t.question; t.column = "done"; t.finishedAt = now; t.note = "Kamu tandai kelar";
      const back = [t.prevModel && `/model ${t.prevModel}`, t.prevEffort && `/effort ${t.prevEffort}`].filter(Boolean);
      if (t.agent && back.length) t.restore = back; // dikirim mesin kanban waktu stafnya nganggur
      if (t.mergeNext) { delete t.mergeNext; t.mergeWanted = true; }
    }, cx);
  }

  // GABUNG dan LEWATI REVIEW cuma menandai; mesin kanban yang mengerjakan.
  flag(id, key, when, text, cx) {
    this.change((d) => {
      const t = d.tasks.find((x) => x.id === id);
      if (t && when(t)) { t[key] = true; t.note = text; delete t.mergeErr; }
    }, cx);
  }

  // Rencana dari PECAH: buang satu isinya, atau jadikan task.
  dropPlan(id, i, cx) {
    this.change((d) => {
      const t = d.tasks.find((x) => x.id === id);
      if (!t?.plan?.[i]) return;
      // yang nunggu isi yang dibuang, jadi nunggu yang ditunggu isi itu
      const up = t.plan[i].after;
      t.plan = t.plan.filter((_, k) => k !== i).map((p) => { const a = p.after === i ? up : p.after; return { ...p, after: a == null ? null : a > i ? a - 1 : a }; });
      if (!t.plan.length) { delete t.plan; t.note = ""; }
    }, cx);
  }
  usePlan(id, column, cx) {
    if (this.editing === id) this.resetForm();
    this.change((d) => {
      const at = d.tasks.findIndex((x) => x.id === id), t = d.tasks[at];
      if (!t?.plan?.length || t.column !== "todo") return;
      const l = planTasks(t, column, Date.now(), newId), last = l[l.length - 1];
      d.tasks.splice(at, 1, ...l);
      for (const x of d.tasks) if (x.after === id) { x.after = last.id; x.afterTitle = last.title; }
    }, cx);
  }

  // ADU: hasil yang ini dipakai (digabung), lawannya berhenti dan nunggu kamu BUANG.
  pickWinner(id, cx) {
    this.change((d) => {
      const t = d.tasks.find((x) => x.id === id);
      if (!t?.duel || t.column !== "done" || !t.wtPath || t.merging) return;
      t.mergeWanted = true; t.duelWon = true; t.note = "Menang adu, mau digabung…"; delete t.mergeErr;
      for (const x of d.tasks) if (x !== t && x.duel?.g === t.duel.g) {
        x.duelLost = true;
        if (x.column === "doing" && !x.failed) { if (x.sentAt) x.stopWanted = true; else { x.column = "todo"; delete x.startedAt; x.note = "Lawannya udah menang, gak perlu dikerjain"; } }
      }
    }, cx);
  }
  trash(id, cx) {
    if (this.sure !== id) { this.sure = id; this.say("Klik YAKIN BUANG? sekali lagi: folder worktree dan branch-nya dihapus, gak bisa dibalikin.", cx); return; }
    this.sure = null;
    this.flag(id, "trashWanted", (x) => x.wtPath && !x.merging && !x.mergeWanted && !x.prBusy && (x.column === "done" || x.failed), "Membuang worktree…", cx);
  }

  // Task yang ditahan gara-gara Claude: kerjakan pakai agent lain.
  useApp(id, app, cx) {
    this.change((d) => {
      const t = d.tasks.find((x) => x.id === id);
      if (!t || t.column !== "doing" || t.failed || t.sentAt || t.agent) return;
      t.app = app.key; t.appName = app.name; t.note = `Pindah ke ${app.name}, nunggu dikirim…`;
      delete t.target; delete t.targetName; delete t.held;
    }, cx);
  }

  // Task yang ditahan (usage hampir habis, atau stafnya lagi nanya): kirim sekarang juga.
  sendAnyway(id, cx) {
    this.change((d) => {
      const t = d.tasks.find((x) => x.id === id);
      if (!t || t.column !== "doing" || t.failed || t.sentAt) return;
      t.noHold = true; t.note = "Dikirim sekarang…";
    }, cx);
  }

  // Tab baru di space task itu: `argv` di folder `folder` (di mesin space-nya kalau space-nya di mesin lain).
  openTab(task, name, folder, argv, cx) {
    try { run("tab.new", { space: task.space, name: name.slice(0, 40), ...(folder ? { folder } : {}), ...(argv ? { argv } : {}) }); }
    catch (e) { this.say(`Gagal buka tab: ${e?.message ?? e}`, cx); return; }
    this.closeSelf();
  }

  // Lihat perubahan task ini: ringkasan lalu diff lengkap sejak task dikirim, terminalnya tetap kebuka setelahnya.
  openDiff(task, cx) {
    const g = task.git, hash = /^[0-9a-f]{7,64}$/;
    if (!g?.top || !hash.test(g.base ?? "") || (g.tip && !hash.test(g.tip))) return;
    const base = g.tip ? `${g.base} ${g.tip}` : g.base; // tip: task yang udah digabung, dilihat dari repo utamanya
    const remote = Boolean(spaces().find((s) => s.id === task.space)?.machine);
    const script = `git --no-pager diff --stat ${base}; echo; git diff ${base}; exec "\${SHELL:-sh}"`;
    if (remote || window()?.platform !== "windows") this.openTab(task, `diff ${task.title}`, g.top, ["sh", "-c", script], cx);
    else if (g.top.startsWith("/")) this.openTab(task, `diff ${task.title}`, null, ["wsl.exe", "--cd", g.top, "-e", "sh", "-c", script], cx);
    else this.openTab(task, `diff ${task.title}`, g.top, ["powershell.exe", "-NoExit", "-Command", `git --no-pager diff --stat ${base}; git diff ${base}`], cx);
  }

  // geser kartu satu langkah di kolomnya (hanya di antara kartu dengan prioritas yang sama)
  nudge(id, dir, cx) {
    this.change((d) => {
      const t = d.tasks.find((x) => x.id === id); if (!t) return;
      const list = sortedIn(d.tasks, t.column), i = list.indexOf(t), o = list[i + dir];
      if (!o || (o.priority ?? "normal") !== (t.priority ?? "normal")) return;
      const a = t.order ?? t.created, b = o.order ?? o.created;
      t.order = b; o.order = a === b ? a - dir : a;
    }, cx);
  }

  cyclePriority(id, cx) {
    this.change((d) => {
      const t = d.tasks.find((x) => x.id === id); if (!t) return;
      t.priority = PRIORITIES[(PRIORITIES.indexOf(t.priority ?? "normal") + 1) % PRIORITIES.length];
      if (t.priority === "normal") delete t.priority;
    }, cx);
  }

  // HAPUS dan BERSIHKAN memindahkan ke Sampah; gambar lampirannya baru dibuang sweepImages sesudah Sampahnya kedaluwarsa.
  remove(id, cx) {
    if (this.editing === id) { this.discardImages(); this.resetForm(); }
    this.change((d) => trashTasks(d, [id], Date.now()), cx, (_d, cx) => this.deleted([id], cx));
  }

  clearDone(cx) {
    let ids = [];
    this.change((d) => {
      const keep = (x) => x.column !== "done" || x.restore?.length || x.mergeWanted || x.merging || x.dropWanted != null || x.prWanted || x.prBusy || x.trashWanted; // lagi digabung: jangan ditinggal setengah jalan
      ids = d.tasks.filter((x) => !keep(x)).map((x) => x.id);
      trashTasks(d, ids, Date.now(), false);
    }, cx, (_d, cx) => this.deleted(ids, cx));
  }

  deleted(ids, cx) {
    if (!ids.length) return;
    this.say(`${ids.length} task dipindah ke Sampah.`, cx);
    this.undo = ids;
  }

  restore(ids, cx) {
    let n = 0;
    this.change((d) => { n = restoreTasks(d, ids, Date.now()); }, cx, (_d, cx) => this.say(n ? `${n} task dipulihkan.` : "Task-nya udah gak ada di Sampah.", cx));
  }

  // Daftar Sampah, yang terbaru di atas. Dibatasi 40 baris biar render-nya tetap di bawah batas waktu Herdr.
  trashList() {
    const t = theme(), now = Date.now();
    const list = this.trash.filter((x) => now - x.deletedAt < TRASH_DAYS * 86400000).sort((a, b) => b.deletedAt - a.deletedAt);
    return v_flex().flex_1().min_h(0).gap(8).p(8).bg(t.background).rounded(8)
      .child(h_flex().gap(8).items_center()
        .child(div().text_size(11).font_bold().text_color("#f38ba8").child(`SAMPAH ${list.length}`))
        .child(div().flex_1().min_w(0).truncate().text_size(10).text_color(t.dim).child(`Dihapus permanen sesudah ${TRASH_DAYS} hari`))
        .child(this.btn("sampah-tutup", "KEMBALI", t.muted, (cx) => { this.trashOpen = false; cx.notify(); }, "Balik ke papan")))
      .child(v_flex().id("sampah").flex_1().min_h(0).gap(6).overflow_y_scrollbar()
        .children(list.length ? list.slice(0, 40).map((x) => h_flex().flex_none().gap(8).items_center().p(8).bg(t.surface).rounded(6)
          .child(v_flex().flex_1().min_w(0).gap(2)
            .child(div().truncate().text_size(12).text_color(t.foreground).child(x.title))
            .child(div().truncate().text_size(10).text_color(t.dim).child(`${COLS.find((c) => c.id === x.column)?.label ?? ""} · ${x.spaceName ?? "?"} · sisa ${Math.ceil(TRASH_DAYS - (now - x.deletedAt) / 86400000)} hari`)))
          .child(this.btn(`pulih-${x.id}`, "PULIHKAN", "#a6e3a1", (cx) => this.restore([x.id], cx), "Balikin ke papan. Yang tadinya lagi jalan masuk Antrean.")))
          : [div().text_size(11).text_color(t.dim).child("Sampah kosong.")])
        .when(list.length > 40, (el) => el.child(div().text_size(10).text_color(t.dim).child(`+${list.length - 40} task lebih lama`))));
  }

  // Template: isian form yang sering dipakai, disimpan di pixel-hq-kanban-templates.json (cuma dialog ini yang nulis).
  loadTemplates(cx) {
    cx.spawn(async (cx) => {
      const raw = await readTextFile(tplFile()).catch(() => null);
      try { const l = raw ? JSON.parse(raw).templates : []; this.templates = Array.isArray(l) ? l.filter((x) => x && typeof x.name === "string" && x.f) : []; } catch { this.templates = []; }
      if (this.tplIdx > this.templates.length) this.tplIdx = 0;
      cx.notify();
    });
  }
  editTemplates(fn, done, cx) {
    cx.spawn(async (cx) => {
      try {
        for (let i = 0; ; i++) {
          const raw = await readTextFile(tplFile()).catch(() => null);
          let l = []; try { l = raw ? JSON.parse(raw).templates ?? [] : []; } catch { l = []; }
          if (!Array.isArray(l)) l = [];
          const next = fn(l);
          try { await writeTextFile(tplFile(), JSON.stringify({ templates: next }, null, 2), raw); this.templates = next; break; }
          catch (e) { if (i >= 3) throw e; }
        }
        done(cx);
      } catch (e) { this.say(`Gagal nyimpan template: ${e?.message ?? e}`, cx); }
    });
  }
  saveTemplate(cx) {
    const sp = this.space(), name = splitTask(this.text.value()).title.slice(0, 60);
    if (!name || !sp) { this.say("Isi task-nya dulu: baris pertamanya jadi nama template.", cx); return; }
    const f = this.formFields(sp);
    delete f.startAt; delete f.after; delete f.afterTitle; delete f.carry; // jadwal dihitung ulang waktu dipakai; SETELAH terikat task tertentu
    delete f.images; // file gambar milik task: dihapus kalau gak ada task yang memakainya lagi
    this.editTemplates((l) => [...l.filter((x) => x.name !== name), { id: newId(), name, f }], (cx) => {
      this.tplIdx = this.templates.findIndex((x) => x.name === name) + 1;
      this.say(`Template "${name}" disimpan. Pakai lewat tombol TEMPLATE.`, cx);
    }, cx);
  }
  deleteTemplate(cx) {
    const tp = this.templates[this.tplIdx - 1];
    if (!tp) return;
    this.editTemplates((l) => l.filter((x) => x.name !== tp.name), (cx) => { this.tplIdx = 0; this.say(`Template "${tp.name}" dihapus.`, cx); }, cx);
  }
  nextTemplate(cx) {
    if (!this.templates.length) { this.say("Belum ada template. Isi form, lalu klik + JADI TEMPLATE.", cx); return; }
    this.tplIdx = (this.tplIdx + 1) % (this.templates.length + 1);
    const tp = this.templates[this.tplIdx - 1];
    if (!tp) { cx.notify(); return; }
    if (this.editing) { this.discardImages(); this.editing = null; } // gambar task yang tadi diedit gak ikut ke task baru
    this.fillForm(tp.f);
    this.say(`Template "${tp.name}" dipakai. Ubah kalau perlu, lalu + TAMBAH.`, cx);
  }

  // Notifikasi HP: disimpan di shared("pixel-hq.push"), dikirim mesin kanban (company-status) lewat curl.
  savePush(cx, quiet = false) {
    const url = this.pushUrl.value().trim();
    if (url && !/^https?:\/\/\S+$/i.test(url)) { this.say("Alamat notifikasi harus mulai dengan https://", cx); return false; }
    setShared("pixel-hq.push", url ? { url, mode: this.pushMode } : null);
    if (shared("pixel-hq.hp")?.code) setShared("pixel-hq.hp", { ...shared("pixel-hq.hp"), mode: this.pushMode });
    if (!quiet) this.say(url ? `Notifikasi HP nyala (${this.pushMode === "always" ? "selalu" : "kalau Herdr lagi gak kamu lihat"}).` : "Notifikasi HP mati.", cx);
    return Boolean(url);
  }
  testPush(cx) {
    if (!this.savePush(cx, true)) { this.say("Isi alamatnya dulu.", cx); return; }
    this.pushTestAt = Date.now();
    setShared("pixel-hq.push-test", this.pushTestAt);
    this.say("Ngirim tes ke HP… (dikirim mesin kanban dalam beberapa detik)", cx);
  }

  exportBoard(cx) {
    cx.spawn(async (cx) => {
      try {
        const dir = await pickFolder({ prompt: "Ekspor ke sini" });
        if (!dir) return;
        const base = `${dir.replace(/[\\/]+$/, "")}/pixel-hq-kanban-${stamp()}`;
        await writeTextFile(`${base}.json`, JSON.stringify({ exported: Date.now(), tasks: this.tasks }, null, 2), null);
        await writeTextFile(`${base}.md`, toMarkdown(this.tasks), null);
        this.say(`Diekspor: ${base}.json dan .md`, cx);
        try { notify({ title: "Kanban diekspor", body: `${base}.json`, level: "success" }); } catch {}
      } catch (e) { this.say(`Gagal ekspor: ${e?.message ?? e}`, cx); }
    });
  }

  importBoard(cx) {
    cx.spawn(async (cx) => {
      try {
        const files = await pickFiles({ prompt: "Impor" });
        if (!files?.length) return;
        const raw = await readTextFile(files[0]);
        const incoming = JSON.parse(raw ?? "null")?.tasks;
        if (!Array.isArray(incoming)) { this.say("File itu bukan ekspor kanban (gak ada daftar tasks).", cx); return; }
        const sp = spaces(), here = this.space();
        // gambar lampiran cuma ikut kalau file-nya ada di komputer ini (ekspor dari sini juga)
        const haveImg = new Set((await fs.readdir(abs(IMG_DIR)).catch(() => [])).map((n) => `${IMG_DIR}/${n}`));
        let added = 0, moved = 0;
        const d = await mutate((d) => {
          added = 0; moved = 0; // mutate bisa mengulang fungsi ini kalau mesin kanban nulis di sela-selanya
          const have = new Set(d.tasks.map((x) => x.id));
          for (const src of incoming) {
            if (!src || typeof src.title !== "string" || !src.title.trim() || have.has(src.id)) continue;
            const t = { ...src };
            for (const k of RUNTIME) delete t[k];
            delete t.restore; delete t.target; delete t.targetName; // alamat terminal beda di tiap komputer
            delete t.wtPath; delete t.wtBranch; delete t.wtRepo; delete t.wtBase; delete t.runNow; delete t.duel; // folder worktree juga
            if (t.images !== undefined) {
              const imgs = imagesOf(t).filter((x) => haveImg.has(x.file));
              if (imgs.length < (Array.isArray(t.images) ? t.images.length : 1)) t.note = `${t.note ? `${t.note}. ` : ""}Gambar lampiran gak ikut (file-nya gak ada di komputer ini)`;
              if (imgs.length) t.images = imgs; else delete t.images;
            }
            if (!t.id) t.id = newId();
            // space dicocokkan lewat nama; kalau gak ada, pakai space yang lagi dipilih
            const same = sp.find((s) => s.id === t.space) ?? sp.find((s) => s.name === t.spaceName);
            if (same) { t.space = same.id; t.spaceName = same.name; }
            else if (here) { t.note = `Space asal "${t.spaceName ?? "?"}" gak ada di sini`; t.space = here.id; t.spaceName = here.name; }
            // yang tadinya jalan masuk antrean dulu, biar gak langsung dikirim ke agent
            if (t.column !== "done") { if (t.column === "doing") moved++; t.column = "todo"; }
            // jadwal dihitung ulang dari sekarang, biar yang udah lewat gak langsung jalan
            const at = parseClock(t.atTime);
            if (at && t.column === "todo") t.startAt = nextRun(at, t.repeat, Date.now()); else { delete t.startAt; delete t.atTime; delete t.repeat; }
            t.created = t.created ?? Date.now(); t.order = t.order ?? t.created;
            d.tasks.push(t); have.add(t.id); added++;
          }
        });
        this.tasks = d.tasks;
        this.say(`Diimpor ${added} task${moved ? ` (${moved} yang tadinya jalan masuk antrean)` : ""}.`, cx);
      } catch (e) { this.say(`Gagal impor: ${e?.message ?? e}`, cx); }
    });
  }

  btn(id, label, color, fn, tip) {
    const t = theme();
    return div().id(id).px(7).h(20).flex().items_center().cursor_pointer().bg(t.raised).text_color(color).font_family(MONO).text_size(10).font_bold()
      .hover((s) => s.bg(t.hover)).tooltip(tip).on_click((_e, cx) => fn(cx)).child(label);
  }

  tag(text, color) {
    const t = theme();
    return div().px(6).h(16).flex().items_center().bg(t.raised).rounded(3).text_size(9.5).font_family(MONO).text_color(color).child(text);
  }

  // Thumbnail gambar lampiran. Klik = buka di penampil gambar; seret ke terminal = jalurnya diketik di sana.
  // removable: di form, ada tombol × buat melepasnya.
  imageRow(key, list, removable) {
    const t = theme();
    return h_flex().gap(5).flex_wrap().children(list.map((x, i) => {
      const sz = fit(x.w, x.h, 88, 42);
      return div().id(`img-${key}-${i}`).relative().flex_none().w(sz.w + 4).h(46).flex().items_center().justify_center()
        .bg(t.background).border_1().border_color(t.border).rounded(3).cursor_pointer()
        .hover((st) => st.border_color(t.accent))
        .tooltip(`${x.w && x.h ? `${x.w}×${x.h}. ` : ""}Klik buat buka, seret ke terminal buat menempel jalurnya`)
        .on_click((_e, cx) => { cx.stop_propagation(); openImage(x.file); })
        .drag_paths([abs(x.file)])
        .child(image(x.file).w(sz.w).h(sz.h))
        .when(removable, (el) => el.child(div().id(`imgx-${key}-${i}`).absolute().top(0).right(0).w(15).h(15).flex().items_center().justify_center()
          .bg("#11111bdd").text_size(11).font_bold().text_color("#f38ba8").cursor_pointer()
          .tooltip("Lepas gambar ini dari task").on_click((_e, cx) => { cx.stop_propagation(); this.unattach(i, cx); }).child("×")));
    }));
  }

  // Kotak teks yang bisa dibuka-tutup (hasil kerja, output cek). `key` dipakai di this.open.
  // `brief`: yang tampil waktu ringkas (bawaan: tiga baris pertama).
  fold(key, title, color, text, tip, brief) {
    const t = theme(), opened = this.open.has(key);
    const shown = opened ? text : brief || text.split("\n").filter((l) => l.trim()).slice(0, 3).join("\n").slice(0, 280);
    return v_flex().id(key).gap(3).p(7).bg(t.background).rounded(4).cursor_pointer()
      .tooltip(opened ? "Klik buat ringkas" : tip)
      .on_click((_e, cx) => { if (opened) this.open.delete(key); else this.open.add(key); cx.notify(); })
      .child(div().text_size(9.5).font_bold().text_color(color).child(`${title} ${opened ? "▾" : "▸"}`))
      .child(div().text_size(10.5).text_color(t.muted).child(shown + (!opened && !brief && shown.length < text.length ? " …" : "")));
  }

  card(task) {
    const t = theme(), i = COLS.findIndex((c) => c.id === task.column), now = Date.now();
    const list = sortedIn(this.tasks, task.column), pos = list.indexOf(task);
    const samePri = (o) => o && (o.priority ?? "normal") === (task.priority ?? "normal");
    const canUp = task.column !== "done" && samePri(list[pos - 1]), canDown = task.column !== "done" && samePri(list[pos + 1]);
    const dur = task.sentAt ? fmtDur((task.finishedAt ?? (task.failed ? task.failedAt : null) ?? now) - task.sentAt) : null;
    const dep = task.after ? this.tasks.find((x) => x.id === task.after) : null;
    const result = task.result ?? "";
    const editing = this.editing === task.id;
    const canEdit = task.column === "todo" || Boolean(task.failed);
    const asking = Boolean(task.asking && !task.failed && task.column === "doing"), held = Boolean(task.held && !task.failed && task.column === "doing" && !task.sentAt);
    const checking = Boolean((task.checking || task.checkWanted) && !task.failed && task.column === "doing");
    const reviewing = Boolean(task.reviewing && !task.failed && task.column === "doing");
    const merging = Boolean(task.mergeWanted || task.merging || task.dropWanted != null);
    const ownTree = Boolean(task.wtPath && task.wtBranch) && !task.merged && !merging && !task.prWanted && !task.prBusy && !task.trashWanted;
    const canMerge = task.column === "done" && ownTree && !task.duelLost;
    const plan = task.column === "todo" && Array.isArray(task.plan) ? task.plan : null;
    const others = held && !task.agent ? this.appsIn(spaces().find((s) => s.id === task.space)).filter((a) => a.key !== "claude" && a.key !== task.app).slice(0, 3) : [];
    const review = reviewText(task);
    const canStop = task.column === "doing" && Boolean(task.sentAt && task.agent) && !task.failed && !task.stopWanted && !asking;
    const canLook = Boolean(task.agent) && agents().some((a) => a.address === task.agent);
    const cost = costText(task), diff = diffText(task.diff);
    const scheduled = task.column === "todo" && typeof task.startAt === "number";
    const repeating = task.column === "todo" && Boolean(task.repeat);
    const choices = Array.isArray(task.choices) ? task.choices.filter((c) => typeof c === "string" && c.trim()).slice(0, 5) : [];
    const edge = editing ? "#89b4fa" : task.stopped ? "#fab387" : task.failed ? "#f38ba8" : asking ? "#f5c2e7" : held ? "#94e2d5" : checking || reviewing ? CHECK_COLOR : task.mergeErr ? "#fab387" : task.overdue || task.overCost ? "#f9b84a" : repeating ? "#f9e2af" : t.border;
    const answerBox = this.answers.get(task.id);
    const answerRow = asking && canLook ? v_flex().gap(4)
      .when(choices.length > 0, (el) => el.child(h_flex().gap(4).flex_wrap().children(choices.map((c, n) =>
        this.btn(`ch-${task.id}-${n}`, c.length > 36 ? `${c.slice(0, 35)}…` : c, "#f5c2e7", (cx) => this.answer(task, c, cx), `Kirim jawaban ini ke staf: ${c}`)))))
      .when(Boolean(answerBox), (el) => el.child(h_flex().gap(4).items_center()
        .child(div().flex_1().min_w(0).h(24).px(8).flex().items_center().bg(t.background).border_1().border_color(t.border).rounded(4)
          .child(Input.new(answerBox).w_full().text_size(11).text_color(t.foreground)))
        .child(this.btn(`kirim-${task.id}`, "KIRIM ▸", "#f5c2e7", (cx) => this.answer(task, answerBox.value(), cx), "Kirim jawaban ini ke terminal staf (sama kayak ngetik lalu Enter)")))) : null;
    return v_flex().id(`card-${task.id}`).gap(5).p(9).bg(t.surface).border_1().border_color(edge).rounded(6)
      .child(h_flex().gap(6).items_center()
        .when(Boolean(task.failed), (el) => el.child(task.stopped ? this.tag("DIHENTIKAN", "#fab387") : this.tag("GAGAL", "#f38ba8")))
        .when(asking, (el) => el.child(this.tag("PERLU JAWABAN", "#f5c2e7")))
        .when(held, (el) => el.child(this.tag("DITAHAN", "#94e2d5")))
        .when(checking, (el) => el.child(this.tag("NGECEK", CHECK_COLOR)))
        .when(reviewing, (el) => el.child(this.tag("DIREVIEW", CHECK_COLOR)))
        .when(repeating, (el) => el.child(this.tag("JADWAL", "#f9e2af")))
        .when(editing, (el) => el.child(this.tag("LAGI DIEDIT", "#89b4fa")))
        .child(div().flex_1().min_w(0).text_size(12.5).font_semibold().text_color(t.foreground).child(task.title)))
      .when(Boolean(task.detail), (el) => el.child(div().text_size(11).text_color(t.muted).child(task.detail)))
      .when(imagesOf(task).length > 0, (el) => el.child(this.imageRow(task.id, imagesOf(task), false)))
      .child(h_flex().gap(6).items_center().flex_wrap()
        .child(this.tag(task.spaceName ?? "?", t.accent))
        .when(Boolean(task.priority && task.priority !== "normal"), (el) => el.child(this.tag(task.priority === "tinggi" ? "▲ TINGGI" : "▼ RENDAH", PRI_COLOR[task.priority])))
        .when(Boolean(task.model || task.effort), (el) => el.child(this.tag([task.model, task.effort].filter(Boolean).join(" · "), "#cba6f7")))
        .when(Boolean(task.targetName && !task.worktree), (el) => el.child(this.tag(task.targetName, "#f9b84a")))
        .when(Boolean(task.after), (el) => el.child(this.tag(`⛓ setelah: ${(dep?.title ?? task.afterTitle ?? "?").slice(0, 24)}${dep?.column === "done" ? " ✓" : ""}`, dep?.column === "done" ? "#a6e3a1" : "#89dceb")))
        .when(Boolean(task.after && task.carry), (el) => el.child(this.tag("↪ bawa hasil", "#89dceb")))
        .when(scheduled, (el) => el.child(this.tag(task.repeat ? `⟳ ${REPEATS[task.repeat]} ${task.atTime} · berikutnya ${fmtWhen(task.startAt)}` : `⏰ mulai ${fmtWhen(task.startAt)}`, "#f9e2af")))
        .when(Boolean(task.spare), (el) => el.child(this.tag("◔ sisa kuota", "#f9e2af")))
        .when(Boolean(task.fromSpare), (el) => el.child(this.tag("◔ pakai sisa kuota", t.dim)))
        .when(Boolean(task.duel), (el) => el.child(this.tag(`adu lawan ${task.duel.vs}${task.duelWon ? " · menang" : task.duelLost ? " · kalah" : ""}`, task.duelLost ? t.dim : "#f5c2e7")))
        .when(Boolean(task.prUrl), (el) => el.child(this.tag(task.prDraft ? "PR belum dibuat" : `PR${{ MERGED: " digabung ✓", CLOSED: " ditutup" }[task.prState] ?? { lolos: " · CI lolos", gagal: " · CI gagal", jalan: " · CI jalan" }[task.prCi] ?? ""}`,
          task.prCi === "gagal" ? "#f38ba8" : task.prState === "MERGED" || task.prCi === "lolos" ? "#a6e3a1" : "#b4befe")))
        .when(Boolean(task.fromRepeat), (el) => el.child(this.tag("⟳ dari jadwal", t.dim)))
        .when(Boolean(dur), (el) => el.child(this.tag(`⏱ ${dur}${task.limitMin ? ` / ${task.limitMin} mnt` : ""}`, task.overdue ? "#f9b84a" : t.muted)))
        .when(Boolean(!dur && task.limitMin), (el) => el.child(this.tag(`batas ${task.limitMin} mnt${task.limitStop ? " ■" : ""}`, t.muted)))
        .when(Boolean(dur && task.limitStop && !task.failed), (el) => el.child(this.tag("lewat = stop", t.dim)))
        .when(Boolean(task.costMax), (el) => el.child(this.tag(`$ maks ${fmtUsd(task.costMax)}${task.limitStop ? " ■" : ""}`, task.overCost ? "#f9b84a" : t.muted)))
        .when(Boolean(cost), (el) => el.child(this.tag(cost, "#a6e3a1")))
        .when(Boolean(task.check), (el) => el.child(this.tag(`✓ cek: ${task.check.slice(0, 24)}${task.checkOk ? " · lolos" : task.checkRounds ? ` · gagal ${task.checkRounds}x` : ""}`, task.checkOk ? "#a6e3a1" : CHECK_COLOR)))
        .when(Boolean(task.review), (el) => el.child(this.tag(`◎ review${review ? ` · ${review}` : ""}${task.reviewCost ? ` · $${task.reviewCost.toFixed(2)}` : ""}`, task.reviewOk ? "#a6e3a1" : task.reviewErr ? "#fab387" : CHECK_COLOR)))
        .when(Boolean(task.app), (el) => el.child(this.tag(task.appName ?? task.app, "#f9b84a")))
        .when(Boolean(task.worktree && !task.merged && !task.trashed), (el) => el.child(this.tag(`⎇ ${task.wtBranch ?? "worktree baru"}`, "#b4befe")))
        .when(Boolean(task.merged), (el) => el.child(this.tag(`⎇ digabung ke ${task.merged} ✓`, "#a6e3a1")))
        .when(Boolean(diff), (el) => el.child(this.tag(diff, "#a6e3a1")))
        .when(task.source === "hp", (el) => el.child(this.tag("▯ HP", t.dim)))
        .when(task.source === "terminal", (el) => el.child(this.tag("⌨ terminal", t.dim)))
        .when(Boolean(task.overdue && task.column === "doing"), (el) => el.child(this.tag("LEWAT BATAS", "#f9b84a")))
        .when(Boolean(task.overCost && task.column === "doing"), (el) => el.child(this.tag("LEWAT BIAYA", "#f9b84a")))
        .when(Boolean(task.restore?.length), (el) => el.child(this.tag("ngembaliin model…", "#cba6f7"))))
      .when(Boolean(task.note), (el) => el.child(div().text_size(10).text_color(task.stopped || task.mergeErr ? "#fab387" : task.failed ? "#f38ba8" : asking ? "#f5c2e7" : held ? "#94e2d5" : checking ? CHECK_COLOR : task.column === "doing" ? "#f9b84a" : t.dim).child(task.note)))
      .when(Boolean(result), (el) => el.child(this.fold(`hasil-${task.id}`, `${asking ? "PERTANYAAN STAF" : "HASIL"}${task.resultFrom === "layar" ? " (dari layar terminal)" : ""}`,
        asking ? "#f5c2e7" : "#a6e3a1", result, asking ? "Klik buat lihat balasan lengkapnya" : "Klik buat lihat hasil lengkap", asking ? task.question : "")))
      .when(Boolean(task.checkLog && (task.failed || task.checkRounds || task.checkOk)), (el) => el.child(this.fold(`cek-${task.id}`, `OUTPUT CEK${task.checkOk ? " (lolos)" : ""}`,
        task.checkOk ? "#a6e3a1" : CHECK_COLOR, task.checkLog, "Klik buat lihat output cek lengkap")))
      .when(Boolean(task.reviewLog), (el) => el.child(this.fold(`review-${task.id}`, task.reviewOk ? "CATATAN REVIEW" : "TEMUAN REVIEW",
        task.reviewOk ? "#a6e3a1" : CHECK_COLOR, task.reviewLog, "Klik buat lihat review lengkap")))
      .when(Boolean(task.impact?.n), (el) => el.child(this.fold(`dampak-${task.id}`, `DAMPAK: ${task.impact.n} yang diubah dipakai di ${task.impact.uses} tempat lain`,
        "#89dceb", task.impact.text, "Fungsi yang diubah task ini dan tempat lain yang memakainya tapi gak ikut diubah (dari peta kode graphify). Klik buat lihat semua.")))
      .when(Boolean(answerRow), (el) => el.child(answerRow))
      .when(Boolean(plan), (el) => el.child(v_flex().gap(4).p(7).bg(t.background).rounded(4)
        .child(div().text_size(9.5).font_bold().text_color("#cba6f7").child(`RENCANA DARI CLAUDE${task.planCost ? ` · $${task.planCost.toFixed(2)}` : ""}`))
        .children(plan.map((p, n) => h_flex().gap(5).items_start()
          .child(v_flex().flex_1().min_w(0)
            .child(div().text_size(11).text_color(t.foreground).child(`${n + 1}. ${p.title}${p.after == null ? "" : ` (setelah ${p.after + 1})`}`))
            .when(Boolean(p.detail), (el) => el.child(div().text_size(10).text_color(t.muted).child(p.detail.length > 160 ? `${p.detail.slice(0, 159)}…` : p.detail))))
          .child(this.btn(`rx-${task.id}-${n}`, "×", "#f38ba8", (cx) => this.dropPlan(task.id, n, cx), "Buang yang ini dari rencana"))))
        .child(h_flex().gap(4).flex_wrap()
          .child(this.btn(`rm-${task.id}`, `MASUKKAN ${plan.length} TASK`, "#89b4fa", (cx) => this.usePlan(task.id, "todo", cx), "Ganti kartu ini dengan task-task di atas, di Antrean. Pilihan kartu ini (model, worktree, cek, dll.) ikut."))
          .child(this.btn(`rk-${task.id}`, "KERJAKAN SEMUA ▶", "#f9b84a", (cx) => this.usePlan(task.id, "doing", cx), "Sama, tapi langsung dikerjakan. Yang harus berurutan nunggu task sebelumnya."))
          .child(this.btn(`rb-${task.id}`, "BUANG RENCANA", t.muted, (cx) => this.change((d) => { const x = d.tasks.find((y) => y.id === task.id); if (x) { delete x.plan; x.note = ""; } }, cx), "Kartunya tetap, rencananya dibuang")))))
      .child(h_flex().gap(4).flex_wrap()
        .when(i > 0, (el) => el.child(this.btn(`l-${task.id}`, "◀", t.muted, (cx) => this.move(task.id, COLS[i - 1].id, cx), `Pindah ke ${COLS[i - 1].label.toLowerCase()}`)))
        .when(repeating, (el) => el.child(this.btn(`run-${task.id}`, "JALANKAN ▶", "#f9b84a", (cx) => this.runNow(task.id, cx), "Jalankan salinan task ini sekarang. Jadwalnya tetap di Antrean.")))
        .when(i < COLS.length - 1 && !repeating, (el) => el.child(this.btn(`r-${task.id}`, i === 0 ? "KERJAKAN ▶" : "▶", i === 0 ? "#f9b84a" : t.muted, (cx) => this.move(task.id, COLS[i + 1].id, cx),
          i === 0 ? `Pindah ke sedang dikerjakan: agent di space ini langsung ngerjain${scheduled ? " (jadwalnya batal)" : ""}` : `Pindah ke ${COLS[i + 1].label.toLowerCase()}`)))
        .when(canStop, (el) => el.child(this.btn(`s-${task.id}`, "STOP ■", "#fab387", (cx) => this.stop(task.id, cx), "Suruh agent berhenti ngerjain task ini (tombol stop, sama kayak Esc). Kartunya ditandai dihentikan; ULANGI buat kirim lagi.")))
        .when(Boolean(task.stopWanted && task.column === "doing"), (el) => el.child(this.tag("menghentikan…", "#fab387")))
        .when(canLook, (el) => el.child(this.btn(`v-${task.id}`, asking ? "TERMINAL ▸" : "LIHAT ▸", asking ? "#f5c2e7" : "#89dceb", (cx) => this.look(task, cx),
          asking ? "Buka terminal staf (buat jawab panjang atau lihat konteksnya). Setelah dijawab, task jalan lagi sendiri." : "Buka terminal staf yang pegang task ini")))
        .when(asking, (el) => el.child(this.btn(`k-${task.id}`, "KELAR ✓", "#a6e3a1", (cx) => this.markDone(task.id, cx), "Anggap task ini udah beres tanpa jawab pertanyaannya (pindah ke Selesai)")))
        .when(held, (el) => el.child(this.btn(`h-${task.id}`, "KIRIM AJA", "#94e2d5", (cx) => this.sendAnyway(task.id, cx), "Kirim sekarang walau lagi ditahan (usage hampir habis, atau stafnya lagi nanya)")))
        .children(others.map((a) => this.btn(`pakai-${a.key}-${task.id}`, `PAKAI ${a.name.toUpperCase()}`, "#f9b84a", (cx) => this.useApp(task.id, a, cx), `Kerjakan task ini pakai ${a.name}, gak usah nunggu Claude`)))
        .when(reviewing && !task.reviewSkip, (el) => el.child(this.btn(`rv-${task.id}`, "LEWATI REVIEW", CHECK_COLOR, (cx) => this.flag(task.id, "reviewSkip", (x) => x.reviewing, "Review dilewati…", cx), "Gak usah nunggu review: task langsung masuk Selesai")))
        .when(task.column === "todo" && !repeating && !plan && !task.splitWanted, (el) => el.child(this.btn(`pc-${task.id}`, "PECAH", "#cba6f7",
          (cx) => this.flag(task.id, "splitWanted", (x) => x.column === "todo" && !x.repeat, "Mau dipecah Claude…", cx), "Claude membaca kode di folder space ini lalu memecah task ini jadi beberapa task kecil. Hasilnya kamu periksa dulu. Nambah pemakaian Claude.")))
        .when(Boolean(task.splitWanted), (el) => el.child(this.btn(`pb-${task.id}`, "BATAL PECAH", t.muted, (cx) => this.change((d) => { const x = d.tasks.find((y) => y.id === task.id); if (x) { delete x.splitWanted; x.note = ""; } }, cx), "Gak jadi dipecah")))
        .when(canMerge && Boolean(task.duel && !task.duelWon), (el) => el.child(this.btn(`mn-${task.id}`, "PILIH INI ✓", "#f5c2e7", (cx) => this.pickWinner(task.id, cx),
          `Pakai hasil ini: digabung ke ${task.wtBase ?? "branch utama"}, dan lawannya berhenti. Bandingkan dulu lewat DIFF.`)))
        .when(canMerge && !(task.duel && !task.duelWon), (el) => el.child(this.btn(`gb-${task.id}`, `GABUNG${task.wtBase ? ` → ${task.wtBase.slice(0, 20)}` : ""}`, "#a6e3a1",
          (cx) => this.flag(task.id, "mergeWanted", (x) => x.column === "done" && x.wtPath && !x.merging, "Mau digabung…", cx),
          `Gabungkan ${task.wtBranch} ke ${task.wtBase ?? "branch yang lagi aktif di repo utama"}. Perubahan yang belum di-commit di worktree di-commit dulu. Setelah kegabung, tab agent, folder worktree, dan branch-nya dihapus. Kalau bentrok, repo utama gak disentuh dan agent disuruh membereskan.`)))
        .when(canMerge && Boolean(task.wtBase) && !task.prUrl, (el) => el.child(this.btn(`pr-${task.id}`, "BUAT PR", "#b4befe",
          (cx) => this.flag(task.id, "prWanted", (x) => x.column === "done" && x.wtPath && !x.merging && !x.mergeWanted, "Mau dibuatkan PR…", cx),
          `Commit sisa perubahan, push ${task.wtBranch} ke origin, lalu buka pull request ke ${task.wtBase} (lewat gh, atau halaman GitHub/GitLab kalau gh gak ada).`)))
        .when(Boolean(task.prUrl), (el) => el.child(this.btn(`po-${task.id}`, "BUKA PR ▸", "#b4befe", (cx) => cx.open_url(task.prUrl), task.prUrl)))
        .when(Boolean(task.git?.base) && (task.column === "done" || Boolean(task.failed)), (el) => el.child(this.btn(`diff-${task.id}`, "DIFF ▸", "#a6e3a1", (cx) => this.openDiff(task, cx),
          "Buka tab baru berisi perubahan file sejak task ini dikirim (git diff)")))
        .when(Boolean(task.wtPath && !merging), (el) => el.child(this.btn(`wt-${task.id}`, "FOLDER ▸", "#b4befe", (cx) => this.openTab(task, task.wtBranch ?? task.title, task.wtPath, null, cx),
          `Buka terminal di worktree task ini (${task.wtBranch ?? ""})`)))
        .when(ownTree && (task.column === "done" || Boolean(task.failed)), (el) => el.child(this.btn(`bg-${task.id}`, this.sure === task.id ? "YAKIN BUANG?" : "BUANG", "#f38ba8", (cx) => this.trash(task.id, cx),
          `Hasilnya gak dipakai: tutup tab agent-nya, hapus folder worktree dan branch ${task.wtBranch}, walau belum digabung.`)))
        .when(Boolean(task.failed) || task.column === "done", (el) => el.child(this.btn(`u-${task.id}`, "ULANGI ↻", "#f38ba8", (cx) => this.retry(task.id, cx), "Kirim ulang task ini ke agent")))
        .when(canEdit && !editing, (el) => el.child(this.btn(`e-${task.id}`, "EDIT", "#89b4fa", (cx) => this.startEdit(task, cx), "Ubah isi dan pilihan task ini di form atas")))
        .when(canUp, (el) => el.child(this.btn(`up-${task.id}`, "▲", t.muted, (cx) => this.nudge(task.id, -1, cx), "Naikkan urutan")))
        .when(canDown, (el) => el.child(this.btn(`dn-${task.id}`, "▼", t.muted, (cx) => this.nudge(task.id, 1, cx), "Turunkan urutan")))
        .when(task.column !== "done", (el) => el.child(this.btn(`p-${task.id}`, "PRIO", PRI_COLOR[task.priority ?? "normal"] ?? t.muted, (cx) => this.cyclePriority(task.id, cx), "Ganti prioritas: normal → tinggi → rendah")))
        .child(div().flex_1())
        .child(this.btn(`x-${task.id}`, "HAPUS", "#f38ba8", (cx) => this.remove(task.id, cx), task.wtPath ? "Pindahkan ke Sampah (worktree dan branch-nya gak dihapus)" : `Pindahkan ke Sampah, bisa dipulihkan ${TRASH_DAYS} hari`)));
  }

  // Aplikasi HP: kode hubungnya dibuat mesin kanban (company-status/hp.js), di sini cuma ditampilkan.
  hpRow() {
    const t = theme(), cur = shared("pixel-hq.hp"), st = shared("pixel-hq.hp-status") ?? {}, code = cur?.code;
    const link = (cx) => { setShared("pixel-hq.hp-status", null); setShared("pixel-hq.hp", { code: "baru", mode: this.pushMode }); this.say("Kode hubung dibuat sebentar lagi.", cx); };
    const status = !code ? "Mati" : st.err ? st.err : !st.online ? "Nyambung ke server…" : st.seen ? `Nyala · HP terakhir ngirim ${fmtWhen(st.seen)}` : "Nyala · nunggu HP pertama kali nyambung";
    return v_flex().gap(6).p(8).bg(t.background).rounded(6)
      .child(h_flex().gap(6).items_center().flex_wrap()
        .child(div().text_size(10.5).font_bold().text_color("#94e2d5").child("APLIKASI HP"))
        .when(Boolean(code) && code !== "baru", (el) => el.child(div().px(8).h(24).flex().items_center().bg(t.surface).rounded(4).text_size(12.5).font_bold().text_color(t.foreground).child(code))
          .child(this.btn("hp-salin", "SALIN", "#89dceb", (cx) => { cx.write_to_clipboard(code); this.say("Kode disalin. Jangan dibagikan: yang punya kode ini bisa membaca papan dan menjawab agent.", cx); }, "Salin kode hubung")))
        .when(!code, (el) => el.child(this.btn("hp-hubung", "HUBUNGKAN HP", "#a6e3a1", link, "Buat kode hubung buat diketik di aplikasi Pixel HQ di HP Android")))
        .when(Boolean(code), (el) => el.child(this.btn("hp-putus", "PUTUSKAN", "#f38ba8", (cx) => { setShared("pixel-hq.hp", null); setShared("pixel-hq.hp-status", null); this.say("HP diputus. Kode yang lama gak berlaku lagi.", cx); }, "Matikan. Kode yang lama gak berlaku lagi; hubungkan lagi = kode baru")))
        .child(div().text_size(10).text_color(st.err ? "#f38ba8" : t.dim).child(status)))
      .child(div().text_size(10).text_color(t.dim).child("Papan kanban di HP Android: tambah task, KERJAKAN, jawab staf, STOP, GABUNG, dan BUAT PR. Pasang android/dist/pixel-hq-hp.apk dari repo ini, lalu ketik kodenya. Lewat ntfy.sh, isinya dienkripsi. KIRIM di bawah juga menentukan kapan HP bunyi."));
  }

  pushRow(compact) {
    const t = theme(), cur = shared("pixel-hq.push"), res = shared("pixel-hq.push-result");
    const status = res && this.pushTestAt && res.at >= this.pushTestAt
      ? (res.ok ? "Tes terkirim ✓" : `Tes gagal: ${res.msg || "curl error"}`)
      : cur?.url ? `Nyala: ${cur.mode === "always" ? "selalu" : "kalau Herdr gak dilihat"}` : "Mati";
    const modeBtn = div().id("push-mode").h(30).px(10).flex().items_center().cursor_pointer().bg(t.raised).rounded(5).text_size(11).text_color("#cba6f7")
      .tooltip("Kapan dikirim ke HP: cuma kalau jendela Herdr lagi gak kamu lihat (bawaan), atau selalu. Klik SIMPAN setelah ganti.")
      .on_click((_e, cx) => { this.pushMode = this.pushMode === "always" ? "away" : "always"; cx.notify(); })
      .child(`KIRIM: ${this.pushMode === "always" ? "selalu" : "kalau gak dilihat"} ▾`);
    const field = div().h(30).px(10).flex().items_center().bg(t.surface).border_1().border_color(t.border).rounded(5).flex_1().min_w(0)
      .child(Input.new(this.pushUrl).w_full().text_size(12).text_color(t.foreground));
    const btns = h_flex().gap(4).items_center()
      .child(this.btn("push-simpan", "SIMPAN", "#a6e3a1", (cx) => this.savePush(cx), "Simpan alamat dan kapan dikirimnya"))
      .child(this.btn("push-tes", "TES", "#89dceb", (cx) => this.testPush(cx), "Kirim notifikasi tes ke alamat ini"))
      .child(this.btn("push-mati", "MATIKAN", "#f38ba8", (cx) => { this.pushUrl.set_value(""); this.savePush(cx); }, "Hapus alamat, notifikasi HP mati"))
      .child(div().text_size(10).text_color(res && !res.ok && res.at >= this.pushTestAt ? "#f38ba8" : t.dim).child(status));
    const help = div().text_size(10).text_color(t.dim).child("Task kelar, nanya balik, gagal, dan lewat batas dikirim ke alamat ini lewat curl. ntfy: pasang app ntfy di HP, langganan topik yang sama. Discord/Slack: URL webhook. Telegram: https://api.telegram.org/bot<TOKEN>/sendMessage?chat_id=<ID>.");
    return v_flex().gap(6).p(8).bg(t.background).rounded(6)
      .child(compact ? v_flex().gap(6).child(field).child(h_flex().gap(6).child(modeBtn)).child(btns) : h_flex().gap(6).items_center().child(field).child(modeBtn).child(btns))
      .child(help);
  }

  // KALAU SEMUA KELAR: pilihan simpan catatan dan hibernate/shutdown. Dijalankan mesin kanban (company-status), di sini cuma pilihan dan hitung mundurnya.
  powerRow() {
    const t = theme(), kind = shared("pixel-hq.power") ?? null, st = shared("pixel-hq.power-status"), note = Boolean(shared("pixel-hq.note")), on = Boolean(kind || note);
    const label = { hibernate: "HIBERNATE", shutdown: "SHUTDOWN" }[kind];
    const later = kind ? this.tasks.filter((x) => x.column === "todo" && (x.startAt || x.spare)).length : 0;
    const left = on && st?.at ? Math.max(0, Math.ceil((st.at - Date.now()) / 1000)) : null;
    const info = !on ? "" : left != null ? `${note ? "SIMPAN CATATAN" : label} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} lagi` : st?.wait ? `Nunggu: ${st.wait}` : "Sebentar…";
    const set = (key, v) => (cx) => { setShared(key, v); setShared("pixel-hq.power-status", null); cx.notify(); };
    return h_flex().gap(6).items_center().flex_wrap()
      .child(this.btn("daya", `KALAU SEMUA KELAR: ${label ?? "biarin nyala"} ▾`, kind ? "#fab387" : t.muted, set("pixel-hq.power", { hibernate: "shutdown", shutdown: null }[kind] ?? (kind ? null : "hibernate")),
        "Sesudah semua agent dan task kelar: hibernate (sesi tetap ada) atau shutdown (program ditutup). Ada hitung mundur 2 menit, sekali jalan, dan balik mati kalau Herdr ditutup. Klik buat ganti."))
      .child(this.btn("daya-catat", `SIMPAN CATATAN: ${note ? "ya" : "gak"} ▾`, note ? "#a6e3a1" : t.muted, set("pixel-hq.note", note ? null : true),
        "Sesudah semua kelar, tiap staf yang tadi kerja disuruh nyimpen catatan sesinya, supaya bisa dilanjutkan walau komputer pernah dimatikan. Kalau hibernate/shutdown juga dipilih, itu baru jalan sesudah catatannya tersimpan. Sekali jalan."))
      .when(on, (el) => el.child(this.btn("daya-batal", "BATAL", "#f38ba8", (cx) => { setShared("pixel-hq.note", null); set("pixel-hq.power", null)(cx); }, "Gak nyimpen catatan, komputer dibiarkan nyala"))
        .child(div().text_size(10.5).text_color(left != null ? "#fab387" : t.dim).child(info)))
      .when(later > 0, (el) => el.child(div().text_size(10).text_color("#f9b84a").child(`${later} task terjadwal/sisa kuota gak jalan selama komputer mati`)));
  }

  render() {
    const t = theme(), sp = this.space(), overlay = props()?.overlay;
    const compact = !overlay;
    const pushOn = Boolean(shared("pixel-hq.push")?.url || shared("pixel-hq.hp")?.code);
    const map = shared("pixel-hq.map"), mapErr = map === "mati" ? "" : shared("pixel-hq.map-status") || "";
    const header = h_flex().items_center().gap(6).flex_wrap()
      .child(div().flex_1().text_size(13).font_bold().text_color("#b4befe").child(compact ? "KANBAN" : "KANBAN · TUGAS BUAT AGENT"))
      .child(this.btn("rekap", "REKAP", t.muted, () => { setShared("pixel-hq.usage-tab", "rekap"); this.closeSelf(); run("mod.open", { name: "company-usage" }); },
        "Rekap task: berapa yang kelar dan gagal, biaya, dan durasi per hari, per staf, dan per model"))
      .child(this.btn("hp", pushOn ? "HP ●" : "HP", pushOn ? "#a6e3a1" : t.muted, (cx) => { this.pushOpen = !this.pushOpen; cx.notify(); },
        "Aplikasi HP (jawab agent dari HP), dan notifikasi lewat ntfy, Discord, Slack, atau Telegram"))
      .child(this.btn("peta", map === "mati" || mapErr ? "PETA" : map === "agent" ? "PETA ● +AGENT" : "PETA ●", map === "mati" || mapErr ? t.muted : "#89dceb", (cx) => {
        const next = map === "mati" ? null : map === "agent" ? "mati" : "agent";
        setShared("pixel-hq.map", next);
        this.say({ mati: "Peta kode mati.", agent: "Prompt task sekarang ditempeli cara memakai petanya. Kalau Claude minta izin menjalankan graphify, izinkan sekali aja (jangan tanya lagi)." }[next] ?? "Peta kode nyala: DAMPAK muncul di kartu yang kelar.", cx);
      }, `Peta kode (graphify, lokal, tanpa token): kartu yang kelar menunjukkan DAMPAK, dan REVIEW ikut memeriksanya. Klik: nyala, +AGENT (agent juga dikasih tahu cara memakai petanya), mati.${mapErr ? ` Sekarang: ${mapErr}.` : ""}`))
      .child(this.btn("tombol-sampah", this.trash.length ? `SAMPAH ${this.trash.length}` : "SAMPAH", this.trashOpen ? "#f38ba8" : t.muted, (cx) => { this.trashOpen = !this.trashOpen; cx.notify(); },
        `Task yang dihapus, disimpan ${TRASH_DAYS} hari`))
      .child(this.btn("ekspor", "EKSPOR", t.muted, (cx) => this.exportBoard(cx), "Simpan papan ke file JSON (buat impor lagi) dan Markdown (buat dibaca)"))
      .child(this.btn("impor", "IMPOR", t.muted, (cx) => this.importBoard(cx), "Ambil task dari file ekspor JSON. Task yang udah ada gak didobel; yang tadinya jalan masuk antrean."))
      .when(!compact, (el) => el.child(this.btn("tutup", "TUTUP (ESC)", t.muted, () => overlay && closeOverlay(overlay), "Tutup papan")));
    const field = (st, w) => div().h(30).px(10).flex().items_center().bg(t.surface).border_1().border_color(t.border).rounded(5)
      .when(Boolean(w), (el) => el.w(w)).when(!w, (el) => el.flex_1()).child(Input.new(st).w_full().text_size(12).text_color(t.foreground));
    const taskBox = div().px(10).py(6).bg(t.surface).border_1().border_color(t.border).rounded(5).flex_1().min_w(0)
      .child(Textarea.new(this.text).w_full().text_size(12).text_color(t.foreground));
    const spaceBtn = div().id("pilih-space").h(30).px(10).flex().items_center().cursor_pointer().bg(t.raised).rounded(5).text_size(11).text_color(t.accent)
      .tooltip("Space (sesi) yang ngerjain task ini. Klik buat ganti.").on_click((_e, cx) => { this.spaceIdx++; this.agentIdx = 0; cx.notify(); })
      .child(`SPACE: ${sp?.name ?? "-"}${sp?.machine ? ` @${sp.machine}` : ""} ▾`);
    const list = this.choices(), pick = list[this.agentIdx - 1];
    if (this.agentIdx > list.length) this.agentIdx = 0;
    const where = pick ? staffFolder(pick) : "", cutName = (s) => (s.length > 28 ? `${s.slice(0, 27)}…` : s);
    const agentBtn = div().id("pilih-agent").h(30).px(10).flex().items_center().cursor_pointer().bg(t.raised).rounded(5).text_size(11).text_color(pick && !this.worktree ? "#f9b84a" : t.muted)
      .tooltip(this.worktree ? "Task worktree selalu dikerjain agent baru di worktree-nya, pilihan staf diabaikan." : "Staf (sesi terminal) yang ngerjain task ini. Klik buat ganti: otomatis = staf mana pun yang lagi nganggur di space ini.")
      .on_click((_e, cx) => { this.agentIdx = (this.agentIdx + 1) % (this.choices().length + 1); cx.notify(); })
      .child(`STAF: ${this.worktree ? "agent baru" : pick ? `${this.agentLabel(pick)}${where ? `(${cutName(where)})` : ""}` : "otomatis"} ▾`);
    const cyc = (id, text, on, tip, fn, color = "#cba6f7") => div().id(id).h(30).px(10).flex().items_center().cursor_pointer().bg(t.raised).rounded(5).text_size(11)
      .text_color(on ? color : t.muted).tooltip(tip).on_click((_e, cx) => { fn(cx); cx.notify(); }).child(text);
    const modelBtn = cyc("pilih-model", `MODEL: ${this.modelIdx ? MODELS[this.modelIdx - 1] : "bawaan"} ▾`, this.modelIdx,
      "Model Claude buat task ini. Dikirim ke sesi staf lewat /model sebelum task, lalu dikembalikan ke model sebelumnya setelah task kelar. Bawaan = gak diubah.", () => { this.modelIdx = (this.modelIdx + 1) % (MODELS.length + 1); });
    const effortBtn = cyc("pilih-effort", `EFFORT: ${this.effortIdx ? EFFORTS[this.effortIdx - 1] : "bawaan"} ▾`, this.effortIdx,
      "Effort buat task ini. Dikirim lewat /effort sebelum task, lalu dikembalikan setelah task kelar. Bawaan = gak diubah.", () => { this.effortIdx = (this.effortIdx + 1) % (EFFORTS.length + 1); });
    const priBtn = cyc("pilih-prio", `PRIORITAS: ${PRIORITIES[this.priIdx]} ▾`, this.priIdx,
      "Prioritas tinggi dikirim duluan kalau beberapa task nunggu staf yang sama.", () => { this.priIdx = (this.priIdx + 1) % PRIORITIES.length; }, PRI_COLOR[PRIORITIES[this.priIdx]] ?? "#cba6f7");
    const limitBtn = cyc("pilih-batas", `BATAS: ${this.limitIdx ? `${LIMITS[this.limitIdx]} mnt` : "tanpa"} ▾`, this.limitIdx,
      "Batas waktu kerja agent. Lewat batas = notifikasi dan kartunya ditandai; atur di LEWAT BATAS apakah agent sekalian dihentikan.", () => { this.limitIdx = (this.limitIdx + 1) % LIMITS.length; }, "#f9b84a");
    const apps = this.appsIn(sp), follow = Boolean(pick && !this.worktree);
    const appBtn = this.app || apps.some((a) => a.key !== "claude") ? cyc("pilih-app", `AGENT: ${follow ? "ikut staf" : this.app?.name ?? "otomatis"} ▾`, this.app && !follow,
      "Program yang ngerjain task ini. Otomatis = staf mana pun yang nganggur, dan tab baru pakai Claude. MODEL dan EFFORT cuma berlaku buat Claude.", () => {
        const l = [null, ...apps]; this.app = l[(l.findIndex((a) => a?.key === this.app?.key) + 1) % l.length]; }, "#f9b84a") : null;
    const cost = this.costIdx ? COSTS[this.costIdx] : this.costOther;
    const overBtn = cyc("pilih-lewat", `LEWAT BATAS: ${this.limitStop ? "hentikan" : "ingatkan"} ▾`, this.limitStop,
      "Berlaku buat batas waktu dan batas biaya. Ingatkan = cuma notifikasi. Hentikan = agent disuruh berhenti (kayak tombol STOP), kartunya ditandai dihentikan dan bisa diulang.", () => { this.limitStop = !this.limitStop; }, "#fab387");
    const deps = this.afterChoices();
    if (this.afterIdx > deps.length) this.afterIdx = 0;
    const dep = deps[this.afterIdx - 1];
    const afterBtn = cyc("pilih-setelah", `SETELAH: ${dep ? dep.title.slice(0, 18) : "-"} ▾`, this.afterIdx,
      "Task ini baru dikirim setelah task yang dipilih masuk Selesai. Klik buat ganti.", () => { this.afterIdx = (this.afterIdx + 1) % (this.afterChoices().length + 1); }, "#89dceb");
    const n = this.imgs.length;
    const imgBtn = div().id("lampir-gambar").h(30).px(10).flex().items_center().cursor_pointer().bg(t.raised).rounded(5).text_size(11)
      .text_color(n ? "#94e2d5" : t.muted).hover((st) => st.bg(t.hover))
      .tooltip(`Lampirkan gambar ke task (maksimal ${MAX_IMGS}): pilih file, tempel gambar (Ctrl+V di kotak task), atau seret file gambar ke form. Jalur file-nya ikut dikirim ke agent bersama task.`)
      .on_click((_e, cx) => this.pickImages(cx)).child(n ? `GAMBAR: ${n} +` : "+ GAMBAR");
    const extras = Boolean(this.check.value().trim() || cost || this.carry || this.worktree || this.at.value().trim() || this.repeatIdx || this.spare || this.duel);
    const moreBtn = cyc("opsi-lain", `OPSI LAIN ${this.more ? "▴" : "▾"}`, this.more || extras,
      "CEK setelah kelar, batas biaya, bawa hasil task sebelumnya, worktree, jam mulai dan ulang, sisa kuota, adu dua agent, dan template", () => { this.more = !this.more; }, "#94e2d5");
    const costBtn = cyc("pilih-biaya", `BIAYA MAKS: ${cost ? fmtUsd(cost) : "tanpa"} ▾`, cost,
      "Batas biaya task ini (dari biaya sesi staf). Lewat batas = notifikasi, atau agent dihentikan kalau LEWAT BATAS = hentikan.", () => { this.costIdx = (this.costIdx + 1) % COSTS.length; this.costOther = null; }, "#f9b84a");
    const carryBtn = cyc("pilih-bawa", `BAWA HASIL: ${this.carry ? "ya" : "gak"} ▾`, this.carry,
      "Hasil task yang dipilih di SETELAH ditempel di bawah task ini waktu dikirim ke agent.", (cx) => { if (!dep) { this.say("Pilih dulu task di SETELAH.", cx); return; } this.carry = !this.carry; }, "#89dceb");
    const wtBtn = cyc("pilih-worktree", `WORKTREE: ${this.worktree || this.duel ? "ya" : "gak"} ▾`, this.worktree || this.duel,
      "Ya = task dikerjain agent baru di git worktree dan branch sendiri (kanban/<judul>), jadi gak nabrak task lain di repo yang sama. Folder space-nya harus repo git.", () => { this.worktree = !this.worktree; }, "#b4befe");
    const reviewBtn = cyc("pilih-review", `REVIEW: ${this.review ? "nyala" : "mati"} ▾`, this.review,
      "Nyala = setelah agent selesai (dan CEK lolos), Claude kedua membaca diff-nya dan mencari bug. Temuannya dikirim balik ke agent, paling banyak 2x. Butuh repo git, dan nambah pemakaian Claude. Pilihan terakhirmu diingat.",
      () => { this.review = !this.review; setShared("pixel-hq.review", this.review); }, CHECK_COLOR);
    const repeatBtn = cyc("pilih-ulang", `ULANG: ${this.repeatIdx ? REPEATS[REPEAT_KEYS[this.repeatIdx]] : "sekali"} ▾`, this.repeatIdx,
      "Sekali = task masuk Antrean dan jalan sendiri di JAM itu. Tiap hari / hari kerja = jadi jadwal: tiap jam itu salinannya dijalankan.", () => { this.repeatIdx = (this.repeatIdx + 1) % REPEAT_KEYS.length; }, "#f9e2af");
    const spareBtn = cyc("pilih-sisa", `SISA KUOTA: ${this.spare ? "ya" : "gak"} ▾`, this.spare,
      "Ya = task nunggu di Antrean, lalu jalan sendiri di 24 jam terakhir sebelum kuota mingguan Claude reset, kalau kuotanya masih di bawah 85%. Satu-satu, dan berhenti dulu kalau sesi 5 jam lewat 70%.", () => { this.spare = !this.spare; }, "#f9e2af");
    const duelBtn = this.editing ? null : cyc("pilih-adu", `ADU: ${this.duel ? `lawan ${this.duel.label}` : "gak"} ▾`, this.duel,
      "Dua agent ngerjain task yang sama, masing-masing di worktree sendiri. Setelah kelar, bandingkan DIFF-nya, PILIH INI buat yang menang, BUANG yang kalah. Pemakaiannya dobel.",
      () => { const l = [null, ...this.rivals()]; this.duel = l[(l.findIndex((x) => x?.label === this.duel?.label) + 1) % l.length]; }, "#f5c2e7");
    const tp = this.templates[this.tplIdx - 1];
    const tplBtn = cyc("pilih-template", `TEMPLATE: ${tp ? tp.name.slice(0, 18) : "-"} ▾`, tp,
      "Isi form dari template yang disimpan. Klik buat ganti ke template berikutnya.", (cx) => this.nextTemplate(cx), "#94e2d5");
    const saveTplBtn = this.btn("simpan-template", "+ JADI TEMPLATE", "#94e2d5", (cx) => this.saveTemplate(cx), "Simpan isian form sekarang jadi template (namanya = baris pertama). Nama yang sama ditimpa.");
    const delTplBtn = this.btn("hapus-template", "HAPUS TEMPLATE", "#f38ba8", (cx) => this.deleteTemplate(cx), "Hapus template yang lagi dipilih");
    const addBtn = h_flex().gap(6)
      .when(Boolean(this.editing), (el) => el.child(div().id("batal-edit").h(30).px(10).flex().items_center().cursor_pointer().bg(t.raised).text_color(t.muted).rounded(5).text_size(11).font_bold()
        .hover((s) => s.bg(t.hover)).tooltip("Batal ngedit, form kosong lagi").on_click((_e, cx) => this.cancelEdit(cx)).child("BATAL")))
      .child(div().id("tambah").h(30).px(12).flex().items_center().cursor_pointer().bg(this.editing ? "#a6e3a1" : "#89b4fa").text_color(t.chrome).rounded(5).text_size(11).font_bold()
        .hover((s) => s.opacity(0.85)).tooltip(this.editing ? "Simpan perubahan task yang lagi diedit" : "Tambah task ke Antrean").on_click((_e, cx) => this.add(cx)).child(this.editing ? "SIMPAN ✓" : "+ TAMBAH"));
    const showOver = this.limitIdx > 0 || Boolean(cost);
    const more = compact
      ? v_flex().gap(6).child(field(this.check))
        .child(h_flex().gap(6).child(costBtn).child(wtBtn))
        .child(h_flex().gap(6).child(field(this.at, 120)).child(repeatBtn))
        .child(h_flex().gap(6).flex_wrap().child(spareBtn).when(Boolean(duelBtn), (el) => el.child(duelBtn)))
        .when(this.afterIdx > 0, (el) => el.child(h_flex().gap(6).child(carryBtn)))
        .child(h_flex().gap(6).flex_wrap().child(tplBtn).child(saveTplBtn).when(Boolean(tp), (el) => el.child(delTplBtn)))
      : v_flex().gap(6)
        .child(h_flex().gap(6).items_center().flex_wrap().child(field(this.check, 260)).child(costBtn).when(this.afterIdx > 0, (el) => el.child(carryBtn)).child(wtBtn).child(field(this.at, 130)).child(repeatBtn).child(spareBtn).when(Boolean(duelBtn), (el) => el.child(duelBtn)))
        .child(h_flex().gap(6).items_center().flex_wrap().child(tplBtn).child(saveTplBtn).when(Boolean(tp), (el) => el.child(delTplBtn)));
    const form = compact
      ? v_flex().gap(6).child(h_flex().child(taskBox))
        .child(h_flex().gap(6).child(spaceBtn).child(agentBtn))
        .when(Boolean(appBtn), (el) => el.child(h_flex().gap(6).child(appBtn)))
        .child(h_flex().gap(6).child(modelBtn).child(effortBtn))
        .child(h_flex().gap(6).child(priBtn).child(limitBtn))
        .when(showOver, (el) => el.child(h_flex().gap(6).child(overBtn)))
        .child(h_flex().gap(6).child(afterBtn).child(imgBtn))
        .child(h_flex().gap(6).child(reviewBtn).child(moreBtn).child(div().flex_1()).child(addBtn))
        .when(this.more, (el) => el.child(more))
      : v_flex().gap(8)
        .child(h_flex().gap(8).items_start().child(taskBox).child(addBtn))
        .child(h_flex().gap(6).items_center().flex_wrap().child(spaceBtn).child(agentBtn).when(Boolean(appBtn), (el) => el.child(appBtn)).child(modelBtn).child(effortBtn).child(priBtn).child(limitBtn).when(showOver, (el) => el.child(overBtn)).child(afterBtn).child(imgBtn).child(reviewBtn).child(moreBtn))
        .when(this.more, (el) => el.child(more));
    const formBox = form
      .when(n > 0, (el) => el.child(this.imageRow("form", this.imgs, true)))
      .on_drop((e, cx) => { const paths = e?.paths ?? []; if (paths.length) cx.spawn(async (cx) => this.addFiles(paths, cx)); });
    const column = (c, full) => {
      const list = sortedIn(this.tasks, c.id), failed = list.filter((x) => x.failed && !x.stopped).length, asking = list.filter((x) => x.asking && !x.failed).length;
      const checking = list.filter((x) => (x.checking || x.checkWanted || x.reviewing) && !x.failed).length;
      return v_flex().flex_1().h_full().min_w(0).gap(8).p(8).bg(t.background).rounded(8)
        .child(h_flex().gap(6).items_center().child(div().size(7).bg(c.color)).child(div().text_size(11).font_bold().text_color(c.color).child(c.label)).child(div().text_size(10).text_color(t.dim).child(String(list.length)))
          .when(asking > 0, (el) => el.child(div().text_size(10).text_color("#f5c2e7").child(`${asking} nanya`)))
          .when(checking > 0, (el) => el.child(div().text_size(10).text_color(CHECK_COLOR).child(`${checking} dicek`)))
          .when(failed > 0, (el) => el.child(div().text_size(10).text_color("#f38ba8").child(`${failed} gagal`)))
          .when(c.id === "done" && list.length > 0, (el) => el.child(div().flex_1()).child(this.btn(`bersih-${full ? "f" : "c"}`, "BERSIHKAN", t.dim, (cx) => this.clearDone(cx), "Pindahkan semua task di Selesai ke Sampah (rekapnya tetap ada)"))))
        .child(v_flex().id(`kol-${c.id}${full ? "" : "-c"}`).flex_1().min_h(0).gap(8).overflow_y_scrollbar()
          .children(list.length ? list.map((x) => this.card(x)) : [div().text_size(11).text_color(t.dim).child(c.id === "todo" ? "Tambah task di atas." : "Kosong.")]));
    };
    const chips = h_flex().gap(4).children(COLS.map((c) => {
      const on = this.col === c.id, n = this.tasks.filter((x) => x.column === c.id).length;
      return div().id(`chip-${c.id}`).flex_1().h(24).flex().items_center().justify_center().cursor_pointer().rounded(4).text_size(9.5).font_bold()
        .bg(on ? t.raised : t.surface).text_color(on ? c.color : t.dim).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { this.col = c.id; cx.notify(); }).child(`${c.id === "doing" ? "JALAN" : c.label} ${n}`);
    }));
    const body = compact
      ? v_flex().flex_1().min_h(0).gap(8).child(chips).child(column(COLS.find((c) => c.id === this.col) ?? COLS[0], false))
      : h_flex().flex_1().min_h(0).items_stretch().gap(10).children(COLS.map((c) => column(c, true)));
    const root = v_flex().size_full().bg(t.chrome).p(compact ? 10 : 14).gap(compact ? 8 : 12).font_family(MONO).text_color(t.foreground);
    return (compact ? root : root.border_1().border_color(t.border).rounded(10)).child(header)
      .when(this.pushOpen, (el) => el.child(this.hpRow()).child(this.pushRow(compact)))
      .child(formBox)
      .child(this.powerRow())
      .when(Boolean(this.msg), (el) => el.child(h_flex().gap(8).items_center()
        .child(div().min_w(0).text_size(11).text_color("#a6e3a1").child(this.msg))
        .when(Boolean(this.undo), (x) => x.child(this.btn("batal-hapus", "BATAL HAPUS", "#f9b84a", (cx) => { const ids = this.undo; this.undo = null; this.restore(ids, cx); }, "Balikin task yang barusan dihapus")))))
      .child(this.trashOpen ? this.trashList() : body);
  }
}
