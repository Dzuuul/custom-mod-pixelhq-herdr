// Dialog usage Claude Code: angka sekarang, grafik riwayat (sesi 5 jam: 24 jam terakhir, mingguan: 14 hari),
// dan pemakaian per staf (token, biaya, context) dari label terminal yang ditulis claude-statusline.sh.
// Data: ~/.local/state/pixel-hq/claude-usage.json dan claude-usage-history.json ([waktu, sesi %, minggu %]).
// Tab REKAP KANBAN: task yang kelar/gagal per hari, per staf, dan per model, dari pixel-hq-kanban-history.json
// (ditulis mesin kanban di company-status/kanban.js). Tombol REKAP di kanban membuka tab ini (shared "pixel-hq.usage-tab").
// Tab RIWAYAT SESI: catatan tiap sesi Claude Code di komputer ini, dari claude-sessions.json di folder yang sama
// (ditulis hook aktivitas, company-agents/claude-activity.py / .ps1). Klik satu sesi buat lihat detailnya.
// Tab JATAH HARIAN: kuota mingguan dibagi per hari (budget.js), pemakaian tiap hari minggu ini, dan pengaturan jatahnya.
// Lewat jatah cuma notifikasi (dari company-status) dan chip HARI merah; gak ada yang ditahan.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import * as fs from "fs/promises";
import { readState } from "./state.js";
import { budgetSettings, saveBudget, budgetWeek, stepAlloc, fitAlloc, fmtPct, fmtDayTime, BUDGET_PRESETS } from "./budget.js";
import { agents, terminals, shared, setShared, theme, home, appHome, readTextFile, closeOverlay, props, run, window } from "herdr";

const MONO = "JetBrains Mono, Menlo, monospace";
const dir = () => `${home()}/.local/state/pixel-hq`;
const color = (p) => (p >= 90 ? "#f38ba8" : p >= 70 ? "#f9b84a" : "#89b4fa");
const staffName = (a) => {
  const own = (shared("pixel-hq.names") ?? {})[a.pane]?.name; // nama acak/pilihan sendiri (company-agents/names.js)
  if (own) return own;
  const tab = (a.tab_name ?? "").trim();
  if (tab && !/^\d+$/.test(tab)) return tab;
  const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
  return a.pane_name || clean(a.title) || a.program?.name || a.address;
};
function fmtLeft(sec) {
  const d = sec * 1000 - Date.now();
  if (!sec || d <= 0) return "";
  const m = Math.floor(d / 60000), h = Math.floor(m / 60);
  if (h >= 48) return `${Math.floor(h / 24)} hari ${h % 24} jam lagi`;
  if (h >= 1) return `${h} jam ${m % 60} menit lagi`;
  return `${m} menit lagi`;
}
const fmtTok = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));
const DAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
// Ambang notifikasi usage, dibaca company-status (usageAlerts). Klik tombol PERINGATAN buat ganti ke pilihan berikutnya.
const THRESHOLDS_KEY = "pixel-hq.usage-thresholds";
const PRESETS = [[80, 95], [70, 90], [50, 80, 95], [90], []];
const thresholds = () => {
  const v = shared(THRESHOLDS_KEY);
  return Array.isArray(v) ? v.filter((n) => typeof n === "number" && n > 0 && n <= 100).sort((a, b) => a - b) : PRESETS[0];
};
const thresholdText = (ths) => (ths.length ? ths.map((n) => `${n}%`).join(" · ") : "mati");
const thresholdSentence = (ths) => ths.length
  ? `Notifikasi muncul saat sesi atau minggu ini lewat ${ths.length > 1 ? `${ths.slice(0, -1).map((n) => `${n}%`).join(", ")} dan ${ths[ths.length - 1]}%` : `${ths[0]}%`}.`
  : "Notifikasi usage dimatikan.";

const fmtDur = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60);
  if (h) return `${h} jam ${m % 60} mnt`;
  if (m) return `${m} mnt ${s % 60} dtk`;
  return `${s} dtk`;
};
const PERIODS = [7, 30, 90];
const MAX_ROWS = 100; // baris sesi yang digambar sekaligus
const fmtWhen = (sec) => {
  const d = new Date(sec * 1000), two = (n) => String(n).padStart(2, "0");
  return `${DAYS[d.getDay()]} ${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`;
};
const oneLine = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
export const folderName = (p) => String(p ?? "").split(/[\\/]/).filter(Boolean).pop() ?? "";
// Isi claude-sessions.json jadi daftar sesi, yang terakhir aktif paling atas. Isi rusak = daftar kosong.
export function parseSessions(text) {
  try {
    const x = JSON.parse(text)?.sessions;
    return Array.isArray(x) ? x.filter((r) => r && typeof r === "object" && typeof r.id === "string").sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0)) : [];
  } catch { return []; }
}
// Sesi yang cocok sama semua kata yang dicari (prompt, balasan, folder, staf, model, atau id-nya).
export function findSessions(list, query) {
  const words = String(query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return words.length ? list.filter((r) => { const s = [r.prompt, r.reply, r.cwd, r.staff, r.model, r.id].join("\n").toLowerCase(); return words.every((w) => s.includes(w)); }) : list;
}
// Argumen tab.new buat melanjutkan sesi di foldernya. Folder WSL dari Herdr di Windows lewat wsl.exe (distro bawaan).
// Shell login, biar PATH-nya sama dengan terminal biasa; sesudah Claude keluar shell-nya tetap ada. null = gak bisa.
export function resumeSpec(r, platform) {
  if (!r?.cwd || !/^[\w-]{1,100}$/.test(r.id ?? "")) return null;
  const cmd = `claude --resume ${r.id}`, bash = ["bash", "-lic", `${cmd}; exec bash -i`];
  if (platform !== "windows") return { folder: r.cwd, argv: bash };
  if (r.cwd.startsWith("/")) return { argv: ["wsl.exe", "--cd", r.cwd, "-e", ...bash] };
  return { folder: r.cwd, argv: ["powershell.exe", "-NoExit", "-Command", cmd] };
}
const sum = (l, k) => l.reduce((a, r) => a + (typeof r[k] === "number" ? r[k] : 0), 0);
const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
// Kelompokkan riwayat per `key` (staf/model): jumlah kelar, gagal, biaya, rata-rata durasi yang kelar. Urut dari yang paling banyak.
export function groupRuns(runs, key) {
  const by = new Map();
  for (const r of runs) {
    const k = r[key] || "-";
    const g = by.get(k) ?? { name: k, ok: 0, bad: 0, cost: 0, ms: [] };
    if (r.outcome === "kelar") { g.ok++; if (typeof r.ms === "number") g.ms.push(r.ms); } else g.bad++;
    if (typeof r.cost === "number") g.cost += r.cost;
    by.set(k, g);
  }
  return [...by.values()].map((g) => ({ ...g, avg: mean(g.ms) })).sort((a, b) => b.ok + b.bad - (a.ok + a.bad) || b.cost - a.cost);
}

// Nilai tertinggi per ember waktu; ember tanpa sampel = null (gak digambar).
function buckets(rows, idx, from, size, n) {
  const out = Array.from({ length: n }, () => null);
  for (const r of rows) {
    const v = r[idx], i = Math.floor((r[0] * 1000 - from) / size);
    if (typeof v !== "number" || i < 0 || i >= n) continue;
    out[i] = Math.max(out[i] ?? 0, v);
  }
  return out;
}

export default class Usage extends View {
  init(_p, cx) {
    this.usage = null;
    this.history = [];
    this.runs = [];
    this.sessions = [];
    this.query = "";
    this.msg = "";
    this.search = InputState.new({ placeholder: "Cari prompt, balasan, folder, staf" });
    this.search.on("change", (_e, cx) => { this.query = this.search.value(); cx.notify(); });
    this.opened = null; // id sesi yang detailnya lagi dibuka
    this.days = PERIODS[0];
    // dibuka dari tombol REKAP di kanban: langsung ke tab rekap (sekali itu aja, berikutnya balik ke usage)
    this.tab = ["rekap", "jatah"].includes(shared("pixel-hq.usage-tab")) ? shared("pixel-hq.usage-tab") : "usage";
    if (shared("pixel-hq.usage-tab")) setShared("pixel-hq.usage-tab", null);
    const load = (cx) => cx.spawn(async (cx) => {
      const [u, h, k, s] = await Promise.all([
        readState("claude-usage.json"),
        readState("claude-usage-history.json"),
        readTextFile(`${appHome()}/pixel-hq-kanban-history.json`).catch(() => null),
        readState("claude-sessions.json"),
      ]);
      this.sessions = parseSessions(s);
      try { this.usage = u ? JSON.parse(u) : null; } catch {}
      try { const x = h ? JSON.parse(h) : []; this.history = Array.isArray(x) ? x : []; } catch {}
      try { const x = k ? JSON.parse(k)?.runs : []; this.runs = Array.isArray(x) ? x.filter((r) => r && typeof r === "object") : []; } catch {}
      cx.notify();
    });
    load(cx);
    cx.timer.every(10000, (cx) => load(cx));
  }

  close() { const ov = props()?.overlay; if (ov) closeOverlay(ov); }

  nextThresholds() {
    const cur = JSON.stringify(thresholds()), i = PRESETS.findIndex((p) => JSON.stringify(p) === cur);
    setShared(THRESHOLDS_KEY, PRESETS[(i + 1) % PRESETS.length]);
  }

  section(title, sub) {
    const t = theme();
    return h_flex().gap(8).items_center().child(div().text_size(11).font_bold().text_color("#b4befe").child(title))
      .when(Boolean(sub), (el) => el.child(div().text_size(10).text_color(t.dim).child(sub)));
  }

  bars(id, values, labels, height = 90) {
    const t = theme();
    return v_flex().id(id).gap(4)
      .child(h_flex().h(height).items_end().gap(2).p(6).bg(t.background).rounded(6)
        .children(values.map((v, i) => div().id(`${id}-${i}`).flex_1().min_w(2)
          .h(v == null ? 1 : Math.max(2, Math.round((height - 12) * Math.min(100, v) / 100)))
          .bg(v == null ? t.surface : color(v)).tooltip(v == null ? `${labels[i]}: gak ada data` : `${labels[i]}: ${Math.round(v)}%`))))
      .child(h_flex().justify_between().text_size(9.5).text_color(t.dim)
        .child(labels[0] ?? "").child(labels[Math.floor(labels.length / 2)] ?? "").child(labels[labels.length - 1] ?? ""));
  }

  now(label, w) {
    const t = theme();
    if (typeof w?.used !== "number") return v_flex().flex_1().gap(4).p(10).bg(t.surface).rounded(6).child(div().text_size(10).text_color(t.dim).child(label)).child(div().text_color(t.dim).child("-"));
    const p = Math.round(w.used), left = fmtLeft(w.resets);
    return v_flex().flex_1().gap(5).p(10).bg(t.surface).rounded(6)
      .child(div().text_size(10).text_color(t.dim).child(label))
      .child(div().text_size(20).font_bold().text_color(color(p)).child(`${p}%`))
      .child(div().relative().w_full().h(6).bg(t.background).child(div().absolute().left(0).top(0).h(6).w(`${Math.max(1, Math.min(100, p))}%`).bg(color(p))))
      .child(div().text_size(10).text_color(t.muted).child(left ? `reset ${left}` : "waktu reset gak diketahui"));
  }

  staff() {
    const labels = new Map(); try { for (const x of terminals()) labels.set(x.address, x.labels ?? {}); } catch {}
    return agents().map((a) => {
      const L = labels.get(a.address) ?? {};
      const cost = Number.parseFloat(L["agent.cost"]), tok = Number.parseInt(L["agent.tokens"], 10), ctx = Number.parseInt(L["agent.context"] ?? L["claude.context"], 10);
      return { a, name: staffName(a), space: a.space_name, model: L["agent.model"] ?? L["claude.model"] ?? "", cost: Number.isFinite(cost) ? cost : null, tok: Number.isFinite(tok) ? tok : null, ctx: Number.isFinite(ctx) ? ctx : null };
    }).filter((r) => r.cost != null || r.tok != null).sort((x, y) => (y.cost ?? 0) - (x.cost ?? 0) || (y.tok ?? 0) - (x.tok ?? 0));
  }

  tile(label, value, sub, color) {
    const t = theme();
    return v_flex().flex_1().gap(4).p(10).bg(t.surface).rounded(6)
      .child(div().text_size(10).text_color(t.dim).child(label))
      .child(div().text_size(18).font_bold().text_color(color).child(value))
      .child(div().text_size(10).text_color(t.muted).child(sub || " "));
  }

  // Batang per hari: hijau = kelar, merah = gagal/dihentikan (ditumpuk), tingginya relatif ke hari tersibuk.
  countBars(id, vals, height = 90) {
    const t = theme(), max = Math.max(1, ...vals.map((v) => v.ok + v.bad)), room = height - 12;
    const seg = (n) => Math.max(2, Math.round(room * n / max));
    return v_flex().id(id).gap(4)
      .child(h_flex().h(height).items_end().gap(2).p(6).bg(t.background).rounded(6)
        .children(vals.map((v, i) => v_flex().id(`${id}-${i}`).flex_1().min_w(2).justify_end()
          .tooltip(`${v.label}: ${v.ok} kelar${v.bad ? `, ${v.bad} gagal/dihentikan` : ""}${v.cost ? ` · $${v.cost.toFixed(2)}` : ""}`)
          .when(v.bad > 0, (el) => el.child(div().w_full().h(seg(v.bad)).bg("#f38ba8")))
          .when(v.ok > 0, (el) => el.child(div().w_full().h(seg(v.ok)).bg("#a6e3a1")))
          .when(!v.ok && !v.bad, (el) => el.child(div().w_full().h(1).bg(t.surface))))))
      .child(h_flex().justify_between().text_size(9.5).text_color(t.dim)
        .child(vals[0]?.label ?? "").child(vals[Math.floor(vals.length / 2)]?.label ?? "").child(vals[vals.length - 1]?.label ?? ""));
  }

  groupTable(id, title, rows) {
    const t = theme();
    const cell = (w, text, color) => div().w(w).flex_none().flex().justify_end().truncate().text_color(color).child(text);
    return v_flex().gap(3)
      .child(h_flex().gap(8).text_size(9.5).font_bold().text_color(t.dim)
        .child(div().flex_1().child(title)).child(cell(60, "KELAR", t.dim)).child(cell(60, "GAGAL", t.dim)).child(cell(110, "RATA DURASI", t.dim)).child(cell(80, "BIAYA", t.dim)))
      .children(rows.slice(0, 12).map((r, i) => h_flex().id(`${id}-${i}`).gap(8).px(4).py(3).text_size(11).rounded(4).hover((s) => s.bg(t.hover))
        .child(div().flex_1().min_w(0).truncate().child(r.name))
        .child(cell(60, String(r.ok), "#a6e3a1"))
        .child(cell(60, String(r.bad), r.bad ? "#f38ba8" : t.dim))
        .child(cell(110, r.avg == null ? "-" : fmtDur(r.avg), t.muted))
        .child(cell(80, r.cost ? `$${r.cost.toFixed(2)}` : "-", "#a6e3a1"))));
  }

  rekap() {
    const t = theme(), now = Date.now(), D = 86400000;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const from = today.getTime() - (this.days - 1) * D;
    const runs = this.runs.filter((r) => (r.at ?? 0) >= from);
    if (!runs.length) {
      return v_flex().gap(8)
        .child(this.section("REKAP KANBAN", `${this.days} hari terakhir`))
        .child(div().text_size(11).text_color(t.dim).child(this.runs.length
          ? `Gak ada task yang kelar atau gagal dalam ${this.days} hari terakhir. Coba periode yang lebih panjang.`
          : "Belum ada riwayat. Rekap terisi setelah task kanban kelar, gagal, atau dihentikan (mulai versi 2.8). BERSIHKAN di kanban gak menghapus rekap."));
    }
    const { staff: levels = {}, trophies = [] } = shared("pixel-hq.levels") ?? {};
    const ok = runs.filter((r) => r.outcome === "kelar"), stopped = runs.filter((r) => r.outcome === "dihentikan"), bad = runs.length - ok.length;
    const cost = sum(runs, "cost"), tok = sum(runs, "tokens"), avg = mean(ok.map((r) => r.ms).filter((x) => typeof x === "number"));
    const checked = runs.filter((r) => r.check), passed = checked.filter((r) => r.check === "lolos"), fixes = sum(checked, "fixes");
    const files = sum(ok.map((r) => r.diff ?? {}), "files");
    const n = Math.min(this.days, 30), start = today.getTime() - (n - 1) * D;
    const vals = Array.from({ length: n }, (_, i) => {
      const d = new Date(start + i * D), a = d.getTime(), b = a + D;
      const day = runs.filter((r) => r.at >= a && r.at < b);
      return { label: `${DAYS[d.getDay()]} ${d.getDate()}`, ok: day.filter((r) => r.outcome === "kelar").length, bad: day.filter((r) => r.outcome !== "kelar").length, cost: sum(day, "cost") };
    });
    return v_flex().gap(12)
      .child(h_flex().gap(10)
        .child(this.tile("KELAR", String(ok.length), files ? `${files} file diubah` : `dari ${runs.length} kali jalan`, "#a6e3a1"))
        .child(this.tile("GAGAL", String(bad), stopped.length ? `${stopped.length} di antaranya dihentikan` : bad ? "" : "mantap", bad ? "#f38ba8" : t.dim))
        .child(this.tile("BIAYA", `$${cost.toFixed(2)}`, ok.length ? `$${(cost / ok.length).toFixed(2)} per task kelar${tok ? ` · ${fmtTok(tok)} token` : ""}` : "", "#f9b84a"))
        .child(this.tile("RATA DURASI", avg == null ? "-" : fmtDur(avg), "task yang kelar, tanpa waktu nunggu jawaban", "#89b4fa"))
        .when(checked.length > 0, (el) => el.child(this.tile("CEK LOLOS", `${passed.length}/${checked.length}`, fixes ? `${fixes}x agent disuruh benerin` : "tanpa perlu dibenerin", "#74c7ec"))))
      .child(this.section("PER HARI", `${n} hari terakhir · hijau kelar, merah gagal/dihentikan`)).child(this.countBars("rekap-hari", vals))
      .child(this.section("PER STAF", "nama staf waktu task dikirim · level naik dari task yang kelar, lolos CEK, dan lolos REVIEW")).child(this.groupTable("rekap-staf", "STAF", groupRuns(runs, "staff").map((g) => ({ ...g, name: levels[g.name] ? `${g.name} · Lv ${levels[g.name].lv}` : g.name }))))
      .when(trophies.length > 0, (el) => el.child(this.section("PIALA", "dipajang di jendela kantor")).child(h_flex().gap(6).flex_wrap().children(trophies.map((x) =>
        div().px(8).h(20).flex().items_center().bg(t.surface).rounded(3).text_size(10.5).text_color(x.color).child(x.name)))))
      .child(this.section("PER MODEL", "model yang dipilih di task, atau model staf waktu itu")).child(this.groupTable("rekap-model", "MODEL", groupRuns(runs, "model")))
      .child(div().text_size(10).text_color(t.dim).child(`Riwayat ${this.runs.length} kali jalan disimpan 90 hari di ~/.config/herdr-app/pixel-hq-kanban-history.json. Biaya = perkiraan dari statusline Claude Code.`));
  }

  // Terminal yang masih membuka sesi ini, atau null. Alamat terminal dipakai ulang, jadi cuma sesi terakhir di alamat itu
  // yang dihitung, dan terminalnya harus udah ada waktu sesi itu terakhir aktif.
  liveTerm(r) {
    if (r.ended || !r.term || this.sessions.find((x) => x.term === r.term)?.id !== r.id) return null;
    const a = agents().find((x) => x.address === r.term && /claude/i.test(`${x.app ?? ""} ${x.program?.name ?? ""}`));
    const born = a && terminals().find((x) => x.address === r.term)?.created_ms;
    return a && (born ?? 0) <= (r.updated ?? 0) * 1000 + 1000 ? a.address : null;
  }

  resume(r, cx) {
    const live = this.liveTerm(r);
    cx.spawn(async (cx) => {
      try {
        if (live) run("agent.focus", { terminal: live });
        else {
          const platform = window()?.platform ?? "linux", spec = resumeSpec(r, platform);
          if (!spec) { this.msg = "Folder atau id sesi ini gak tercatat."; cx.notify(); return; }
          if (spec.folder && !(await fs.exists(spec.folder).catch(() => true))) { this.msg = `Folder ${r.cwd} udah gak ada, sesinya gak bisa dilanjutkan.`; cx.notify(); return; }
          run("tab.new", { name: folderName(r.cwd).slice(0, 40), ...spec });
        }
        this.close();
      } catch (e) { this.msg = `Gagal membuka: ${e?.message ?? e}`; cx.notify(); }
    });
  }

  sessionRow(r, i) {
    const t = theme(), open = this.opened === r.id;
    const cell = (w, text, color) => div().w(w).flex_none().flex().justify_end().truncate().text_color(color).child(text);
    const who = [r.staff, folderName(r.cwd)].filter(Boolean).join(" · ") || "-";
    const row = h_flex().id(`sesi-${i}`).gap(8).px(4).py(3).text_size(11).rounded(4).cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { this.opened = open ? null : r.id; this.msg = ""; cx.notify(); })
      .child(div().w(112).flex_none().text_color(t.muted).child(fmtWhen(r.start ?? r.updated ?? 0)))
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().child(oneLine(r.prompt) || "(tanpa prompt)"))
        .child(div().truncate().text_size(9.5).text_color(t.dim).child(r.ended ? who : `${who} · belum ditutup`)))
      .child(cell(90, r.model || "-", "#cba6f7"))
      .child(cell(80, fmtDur(((r.updated ?? 0) - (r.start ?? 0)) * 1000), t.muted))
      .child(cell(60, typeof r.cost === "number" ? `$${r.cost.toFixed(2)}` : "-", "#a6e3a1"));
    if (!open) return row;
    const field = (label, text) => v_flex().gap(2)
      .child(div().text_size(9.5).font_bold().text_color(t.dim).child(label))
      .child(div().text_size(10.5).child(String(text)));
    const live = this.liveTerm(r);
    return v_flex().gap(6).bg(t.surface).rounded(6).p(4).child(row)
      .child(v_flex().gap(8).px(4).pb(4)
        .child(h_flex().gap(8).items_center()
          .child(div().id(`lanjut-${i}`).px(8).h(22).flex().items_center().cursor_pointer().rounded(4).bg("#89b4fa").text_color(t.chrome).text_size(10).font_bold()
            .hover((s) => s.opacity(0.85)).tooltip(live ? "Sesi ini masih kebuka: pindah ke terminalnya" : "Buka tab baru di folder sesi ini dan lanjutkan percakapannya")
            .on_click((_e, cx) => this.resume(r, cx)).child(live ? "BUKA TERMINALNYA ▸" : "LANJUTKAN ▸"))
          .child(div().text_size(10).text_color("#f38ba8").child(this.msg)))
        .child(field("PROMPT PERTAMA", r.prompt || "-"))
        .child(field("BALASAN TERAKHIR", r.reply || "-"))
        .child(field("FOLDER", r.cwd || "-"))
        .child(field("PERINTAHNYA (dari folder itu)", `claude --resume ${r.id}`))
        .child(field("TRANSKRIP LENGKAP", r.transcript || "-"))
        .child(div().text_size(10).text_color(t.dim).child(`${r.turns ?? 0} prompt${typeof r.tokens === "number" ? ` · ${fmtTok(r.tokens)} token` : ""} · terakhir aktif ${fmtWhen(r.updated ?? 0)}`)));
  }

  riwayat() {
    const t = theme(), from = Date.now() / 1000 - this.days * 86400;
    const q = this.query.trim();
    const list = q ? findSessions(this.sessions, q) : this.sessions.filter((r) => (r.updated ?? 0) >= from); // nyari = semua periode
    const cost = sum(list, "cost");
    return v_flex().gap(6)
      .child(this.section("RIWAYAT SESI", `${list.length} sesi ${q ? "yang cocok" : `dalam ${this.days} hari terakhir`}${cost ? ` · $${cost.toFixed(2)}` : ""} · klik buat detail dan melanjutkan`))
      .child(div().h(28).px(10).flex().items_center().bg(t.surface).border_1().border_color(t.border).rounded(5)
        .child(Input.new(this.search).w_full().text_size(11.5).text_color(t.foreground)))
      .children(list.length ? list.slice(0, MAX_ROWS).map((r, i) => this.sessionRow(r, i)) : [div().text_size(11).text_color(t.dim).child(q ? `Gak ada sesi yang cocok dengan "${q}".` : this.sessions.length
        ? `Gak ada sesi dalam ${this.days} hari terakhir. Coba periode yang lebih panjang.`
        : "Belum ada catatan. Sesi tercatat mulai prompt berikutnya di Claude Code (butuh hook aktivitas: sh install.sh / install.cmd).")])
      .when(list.length > MAX_ROWS, (el) => el.child(div().text_size(10).text_color(t.dim).child(`Ditampilkan ${MAX_ROWS} sesi terbaru.`)))
      .child(div().text_size(10).text_color(t.dim).child("Disimpan di komputer ini: ~/.local/state/pixel-hq/claude-sessions.json (90 hari, maksimal 500 sesi). Durasi dihitung dari prompt pertama sampai aktivitas terakhir. Biaya = perkiraan Claude Code."));
  }

  // Kartu HARI INI di tab usage (cuma kalau jatah harian nyala).
  todayCard(w) {
    const t = theme(), d = w.today;
    const head = h_flex().justify_between().child(div().text_size(10).text_color(t.dim).child("HARI INI"))
      .child(div().id("ke-jatah").text_size(10).text_color("#89b4fa").cursor_pointer().hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => { this.tab = "jatah"; cx.notify(); }).child("atur ›"));
    if (!d || !w.known) return v_flex().flex_1().gap(5).p(10).bg(t.surface).rounded(6).child(head).child(div().text_color(t.dim).child("-"))
      .child(div().text_size(10).text_color(t.muted).child("belum ada data minggu ini"));
    const c = this.dayColor(d);
    return v_flex().flex_1().gap(5).p(10).bg(t.surface).rounded(6).child(head)
      .child(h_flex().gap(6).items_end().child(div().text_size(20).font_bold().text_color(c).child(`${fmtPct(d.used)}%`))
        .child(div().text_size(11).text_color(t.muted).pb(3).child(`dari ${fmtPct(d.alloc)}%`)))
      .child(this.meter(d.used, d.alloc, c))
      .child(div().text_size(10).text_color(d.over ? "#f38ba8" : t.muted).child(d.over
        ? `lewat ${fmtPct(d.used - d.alloc)}% · hari baru ${fmtDayTime(d.end)}`
        : `sisa ${fmtPct(d.alloc - d.used)}% sampai ${fmtDayTime(d.end)}`));
  }

  dayColor(d) {
    const ratio = d.alloc > 0 ? d.used / d.alloc : d.used > 0 ? 2 : 0;
    return d.over ? "#f38ba8" : ratio >= 0.8 ? "#f9b84a" : "#89b4fa";
  }

  // Batang pemakaian dibanding jatah: penuh = jatahnya; lewat jatah = penuh merah.
  meter(used, alloc, c, h = 6) {
    const t = theme(), ratio = alloc > 0 ? Math.min(1, used / alloc) : used > 0 ? 1 : 0;
    return div().relative().w_full().h(h).bg(t.background)
      .child(div().absolute().left(0).top(0).h(h).w(`${Math.max(1, Math.round(ratio * 100))}%`).bg(c));
  }

  btn(id, label, tip, onClick, color) {
    const t = theme();
    return div().id(id).px(7).h(20).flex().items_center().cursor_pointer().bg(t.raised).text_size(10).font_bold()
      .text_color(color ?? t.muted).hover((s) => s.bg(t.hover)).when(Boolean(tip), (el) => el.tooltip(tip))
      .on_click((_e, cx) => { onClick(); cx.notify(); }).child(label);
  }

  jatah() {
    const t = theme(), b = budgetSettings(), now = Date.now(), w = budgetWeek(this.usage, this.history, b.alloc, now);
    const total = b.alloc.reduce((s, n) => s + n, 0), fits = Math.abs(total - 100) < 0.05, d = w.today;
    const set = (alloc) => saveBudget({ ...b, alloc });
    const stale = !this.usage || now / 1000 - (this.usage.at ?? 0) > 3600;
    const tiles = h_flex().gap(10)
      .child(d && w.known
        ? this.tile("HARI INI", `${fmtPct(d.used)}% / ${fmtPct(d.alloc)}%`, d.over ? `lewat ${fmtPct(d.used - d.alloc)}%` : `sisa ${fmtPct(d.alloc - d.used)}%`, this.dayColor(d))
        : this.tile("HARI INI", "-", "belum ada data minggu ini", t.dim))
      .child(w.known
        ? this.tile("MINGGU INI", `${fmtPct(w.used)}% / ${fmtPct(w.plan)}%`, w.used > w.plan ? `di atas jatah sampai hari ini ${fmtPct(w.used - w.plan)}%` : `jatah sampai akhir hari ini: ${fmtPct(w.plan)}%`, w.used > w.plan ? "#f9b84a" : "#a6e3a1")
        : this.tile("MINGGU INI", "-", "", t.dim))
      .child(this.tile("RESET", fmtDayTime(w.end), `mulai ${fmtDayTime(w.start)}`, "#89b4fa"));
    const cell = (wd, text, color) => div().w(wd).flex_none().flex().justify_end().truncate().text_color(color).child(text);
    const rows = w.days.map((x, i) => {
      const future = x.used == null, c = future ? t.dim : this.dayColor(x);
      return h_flex().id(`jatah-${i}`).gap(8).px(6).py(4).text_size(11).rounded(4).items_center()
        .bg(x.today ? t.surface : t.chrome).hover((s) => s.bg(t.hover))
        .child(v_flex().w(150).flex_none()
          .child(div().font_bold().text_color(x.today ? "#b4befe" : future ? t.muted : t.foreground).child(x.today ? `${x.name} · hari ini` : x.name))
          .child(div().text_size(9.5).text_color(t.dim).child(`${fmtDayTime(x.start)} - ${fmtDayTime(x.end)}`)))
        .child(div().flex_1().min_w(0).child(future ? div().w_full().h(6).bg(t.background) : this.meter(x.used, x.alloc, c)))
        .child(cell(70, future || !w.known ? "-" : `${fmtPct(x.used)}%`, c))
        .child(h_flex().w(110).flex_none().gap(4).items_center().justify_end()
          .child(this.btn(`kurang-${i}`, "-", `Kurangi jatah ${x.name} 1%`, () => set(stepAlloc(b.alloc, x.wd, -1))))
          .child(div().w(48).flex().justify_end().font_bold().text_color(x.alloc > 0 ? "#cba6f7" : t.dim).child(`${fmtPct(x.alloc)}%`))
          .child(this.btn(`tambah-${i}`, "+", `Tambah jatah ${x.name} 1%`, () => set(stepAlloc(b.alloc, x.wd, 1)))));
    });
    return v_flex().gap(12)
      .child(h_flex().gap(8).items_center()
        .child(div().flex_1().text_size(11).text_color(t.muted).child(b.on
          ? "Notifikasi muncul sekali per hari kalau pemakaian hari itu lewat jatahnya. Claude tetap jalan."
          : "Jatah harian mati: gak ada notifikasi dan chip HARI di status bar."))
        .child(this.btn("jatah-onoff", b.on ? "PERINGATAN JATAH: NYALA" : "PERINGATAN JATAH: MATI", "Nyalakan/matikan jatah harian", () => saveBudget({ ...b, on: !b.on }), b.on ? "#a6e3a1" : t.dim)))
      .when(stale, (el) => el.child(div().text_size(10).text_color("#f9b84a").child(this.usage
        ? "Data usage udah lebih dari 1 jam. Angkanya ke-update setelah Claude Code jalan lagi."
        : "Belum ada data usage. Muncul setelah Claude Code jalan satu giliran (butuh statusLine Pixel HQ: sh install.sh / install.cmd).")))
      .child(tiles)
      .child(this.section("MINGGU INI PER HARI", "satu hari = 24 jam mulai jam reset · klik - / + buat atur jatah"))
      .child(v_flex().gap(2)
        .child(h_flex().gap(8).px(6).text_size(9.5).font_bold().text_color(t.dim)
          .child(div().w(150).flex_none().child("HARI")).child(div().flex_1().child("TERPAKAI / JATAH")).child(cell(70, "TERPAKAI", t.dim)).child(cell(110, "JATAH", t.dim)))
        .children(rows))
      .child(h_flex().gap(6).items_center().flex_wrap()
        .child(div().text_size(10).font_bold().text_color(fits ? "#a6e3a1" : "#f9b84a").child(fits ? "TOTAL 100%" : `TOTAL ${fmtPct(total)}% (${total < 100 ? "kurang" : "lebih"} ${fmtPct(Math.abs(total - 100))}%)`))
        .child(div().flex_1())
        .children(BUDGET_PRESETS.map((p, i) => this.btn(`preset-${i}`, p.label, p.tip, () => set(p.alloc.slice()))))
        .when(!fits, (el) => el.child(this.btn("pas", "PAS-KAN 100%", "Skalakan semua jatah biar totalnya 100% (yang 0 tetap 0)", () => set(fitAlloc(b.alloc)), "#f9b84a"))))
      .child(div().text_size(10).text_color(t.dim).child(
        "Hari dinamai hari yang paling banyak dicakupnya (reset Jumat 19:00: Jum 19:00 - Sab 19:00 = Sab). "
        + "Terpakai = angka MINGGU di akhir hari itu dikurangi angka sebelum hari itu mulai, dari riwayat usage. "
        + "Pemakaian dari claude.ai atau komputer lain ikut terhitung di hari Claude Code di sini jalan lagi. "
        + "Jatah disimpan per nama hari, berlaku tiap minggu."));
  }

  render() {
    const t = theme(), u = this.usage, H = 3600000, now = Date.now(), ths = thresholds();
    const stale = u && now / 1000 - (u.at ?? 0) > 3600;
    // sesi: 48 ember 30 menit; minggu: 14 hari (mulai tengah malam)
    const fromS = now - 24 * H, sLabels = Array.from({ length: 48 }, (_, i) => { const d = new Date(fromS + i * H / 2); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; });
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const fromW = today.getTime() - 13 * 24 * H, wLabels = Array.from({ length: 14 }, (_, i) => { const d = new Date(fromW + i * 24 * H); return `${DAYS[d.getDay()]} ${d.getDate()}`; });
    const sVals = buckets(this.history, 1, fromS, H / 2, 48), wVals = buckets(this.history, 2, fromW, 24 * H, 14);
    const rows = this.staff();
    const totCost = rows.reduce((s, r) => s + (r.cost ?? 0), 0), totTok = rows.reduce((s, r) => s + (r.tok ?? 0), 0);
    const cell = (w, text, color, right) => div().w(w).flex_none().truncate().text_color(color ?? t.foreground).when(Boolean(right), (el) => el.flex().justify_end()).child(text);
    const table = v_flex().gap(3)
      .child(h_flex().gap(8).text_size(9.5).font_bold().text_color(t.dim)
        .child(div().flex_1().child("STAF")).child(cell(120, "MODEL", t.dim)).child(cell(70, "CONTEXT", t.dim, true)).child(cell(70, "TOKEN", t.dim, true)).child(cell(80, "BIAYA", t.dim, true)))
      .children(rows.length ? rows.map((r) => h_flex().id(`staf-${r.a.address}`).gap(8).px(4).py(3).text_size(11).rounded(4).hover((s) => s.bg(t.hover))
        .child(v_flex().flex_1().min_w(0).child(div().truncate().child(r.name)).child(div().truncate().text_size(9.5).text_color(t.dim).child(r.space ?? "")))
        .child(cell(120, r.model || "-", "#cba6f7"))
        .child(cell(70, r.ctx == null ? "-" : `${r.ctx}%`, r.ctx == null ? t.dim : color(r.ctx), true))
        .child(cell(70, r.tok == null ? "-" : fmtTok(r.tok), t.muted, true))
        .child(cell(80, r.cost == null ? "-" : `$${r.cost.toFixed(2)}`, "#a6e3a1", true)))
        : [div().text_size(11).text_color(t.dim).child("Belum ada data per staf. Muncul setelah sesi Claude Code jalan minimal satu giliran.")])
      .when(rows.length > 1, (el) => el.child(h_flex().gap(8).px(4).pt(4).border_t(1).border_color(t.border).text_size(11).font_bold()
        .child(div().flex_1().child("TOTAL")).child(cell(120, "", t.dim)).child(cell(70, "", t.dim)).child(cell(70, fmtTok(totTok), t.muted, true)).child(cell(80, `$${totCost.toFixed(2)}`, "#a6e3a1", true))));
    const rekap = this.tab === "rekap", sesi = this.tab === "sesi", jatah = this.tab === "jatah", usage = !rekap && !sesi && !jatah;
    const b = budgetSettings(), bw = b.on ? budgetWeek(u, this.history, b.alloc, now) : null;
    const tabBtn = (id, label, on) => div().id(`tab-${id}`).px(8).h(22).flex().items_center().cursor_pointer().rounded(4).text_size(10.5).font_bold()
      .bg(on ? t.raised : t.chrome).text_color(on ? "#b4befe" : t.dim).hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { this.tab = id; cx.notify(); }).child(label);
    const head = h_flex().items_center().gap(10)
      .child(h_flex().flex_1().gap(4).items_center().child(tabBtn("usage", "USAGE CLAUDE CODE", usage)).child(tabBtn("jatah", "JATAH HARIAN", jatah)).child(tabBtn("sesi", "RIWAYAT SESI", sesi)).child(tabBtn("rekap", "REKAP KANBAN", rekap)))
      .when(usage && Boolean(stale), (el) => el.child(div().text_size(10).text_color("#f9b84a").child("data udah lebih dari 1 jam")))
      .when(usage, (el) => el.child(div().id("peringatan").px(7).h(20).flex().items_center().cursor_pointer().bg(t.raised).text_size(10).font_bold()
        .text_color(ths.length ? "#f9b84a" : t.dim).hover((s) => s.bg(t.hover))
        .tooltip("Kapan notifikasi usage muncul. Klik buat ganti: 80·95 → 70·90 → 50·80·95 → 90 → mati")
        .on_click(() => this.nextThresholds()).child(`PERINGATAN: ${thresholdText(ths)} ▾`)))
      .when(rekap || sesi, (el) => el.child(div().id("periode").px(7).h(20).flex().items_center().cursor_pointer().bg(t.raised).text_size(10).font_bold()
        .text_color("#89b4fa").hover((s) => s.bg(t.hover)).tooltip("Periode yang ditampilkan. Klik buat ganti: 7 → 30 → 90 hari")
        .on_click((_e, cx) => { this.days = PERIODS[(PERIODS.indexOf(this.days) + 1) % PERIODS.length]; cx.notify(); }).child(`PERIODE: ${this.days} hari ▾`)))
      .child(div().id("tutup").px(7).h(20).flex().items_center().cursor_pointer().bg(t.raised).text_color(t.muted).text_size(10).font_bold()
        .hover((s) => s.bg(t.hover)).on_click(() => this.close()).child("TUTUP (ESC)"));
    const root = v_flex().size_full().bg(t.chrome).border_1().border_color(t.border).rounded(10).p(14).gap(12).font_family(MONO).text_color(t.foreground).child(head);
    if (rekap) return root.child(v_flex().id("isi-rekap").flex_1().min_h(0).gap(12).overflow_y_scrollbar().child(this.rekap()));
    if (sesi) return root.child(v_flex().id("isi-sesi").flex_1().min_h(0).gap(12).overflow_y_scrollbar().child(this.riwayat()));
    if (jatah) return root.child(v_flex().id("isi-jatah").flex_1().min_h(0).gap(12).overflow_y_scrollbar().child(this.jatah()));
    return root
      .child(v_flex().id("isi").flex_1().min_h(0).gap(12).overflow_y_scrollbar()
        .child(h_flex().gap(10).child(this.now("SESI 5 JAM", u?.session)).child(this.now("MINGGU INI", u?.week)).when(Boolean(bw), (el) => el.child(this.todayCard(bw))))
        .child(this.section("SESI 5 JAM", "24 jam terakhir, tertinggi tiap 30 menit")).child(this.bars("grafik-sesi", sVals, sLabels))
        .child(this.section("MINGGUAN", "14 hari terakhir, tertinggi tiap hari")).child(this.bars("grafik-minggu", wVals, wLabels))
        .child(this.section("PER STAF", "sesi yang lagi terbuka · biaya = perkiraan Claude Code, bukan tagihan"))
        .child(table)
        .child(div().text_size(10).text_color(t.dim).child(`${thresholdSentence(ths)} Riwayat disimpan 14 hari di ~/.local/state/pixel-hq/.`)));
  }
}
