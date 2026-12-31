import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, HoverCard, Popover } from "gpui-base";
import { panes, spaces, props, run, theme, home, layout, shared, setShared, appHome, readTextFile, writeTextFile, window, focused, checking, terminals, nextCommand, notify, exec, hc } from "herdr";
import { agentOf, duckMood, duckWidth, mood } from "./duck.js";
import { uniqueName } from "./names.js";
import { folderActions, wslDistro } from "./folder.js";
import { createTempel, shotsOf, scan, forget, fit, openShot, isClaude, visionCost, tierOf, TIERS, num, sizeText, saveClip, quotePath, restoreCommand, WHY } from "./tempel.js";

const MONO = "JetBrains Mono";

const notch = (c, [l, r, t, b]) => [
  div().absolute().left(l + 2).right(r + 2).top(t).bottom(b).bg(c),
  div().absolute().left(l).right(r).top(t + 2).bottom(b + 2).bg(c),
];

const box = (frame, fill, shadow) => [
  ...notch(shadow, [2, 0, 2, 0]),
  ...notch(frame, [0, 2, 0, 2]),
  ...notch(fill, [2, 4, 2, 4]),
];

const RING = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
const spinner = (c, f) => div().relative().flex_none().size(12)
  .children(RING.map(([x, y], i) => div().absolute().left(x * 4).top(y * 4).size(3).bg(c).opacity([1, 0.8, 0.55, 0.35, 0.2, 0.12, 0.12, 0.12][(f - i + 8) % 8])));
const bang = (c) => div().relative().flex_none().w(4).h(10)
  .children([div().absolute().left(1).top(0).w(2).h(6).bg(c), div().absolute().left(1).top(8).w(2).h(2).bg(c)]);
const tick = (c) => div().relative().flex_none().w(10).h(10)
  .children([[0, 6], [2, 8], [4, 6], [6, 4], [8, 2]].map(([x, y]) => div().absolute().left(x).top(y - 2).w(2).h(4).bg(c)));

const ROLE = (p) => agentOf(p.program?.key)?.role ?? (p.program?.shell ? "Terminal" : (p.program?.name ?? "Pekerja Lepas"));

function paneFrame(node) {
  if (!node || node.hidden) return null;
  if (node.content?.tab && node.content.pane) return node.content.pane;
  let children = node.children ?? [];
  if (node.type === "stack") {
    const visible = children.filter(child => !child.hidden);
    children = [visible.find(child => child.id === node.active) ?? visible[0]];
  }
  for (const child of children) { const f = paneFrame(child); if (f) return f; }
  return null;
}

// Folder buat header: nama foldernya (ditonjolkan) dan jalur lengkapnya, home ditulis "~". Jalurnya bisa jalur Windows,
// atau jalur WSL yang home-nya beda dengan home Herdr. null = gak diketahui.
function folderInfo(cwd, h) {
  if (!cwd) return null;
  const path = cwd.replace(/[\\/]+$/, "") || "/";
  const base = path.startsWith(h) && /^([\\/]|$)/.test(path.slice(h.length)) ? h : /^\/home\/[^/]+(?=\/|$)/.exec(path)?.[0];
  const short = base ? `~${path.slice(base.length)}` : path;
  return { name: short.split(/[\\/]+/).pop() || short, path: short };
}
// Warna per proyek, sama dengan meja staf (projectColor di company-agents/main.js).
const PROJECT_COLORS = ["#a6e3a1", "#fab387", "#89b4fa", "#f5c2e7", "#f9e2af", "#94e2d5", "#cba6f7", "#f38ba8"];
const projectColor = (name) => PROJECT_COLORS[[...name.toLowerCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % PROJECT_COLORS.length];
const folderIcon = (c) => div().relative().flex_none().w(11).h(9)
  .children([div().absolute().left(0).top(0).w(5).h(2).bg(c), div().absolute().left(0).top(2).w(11).h(7).bg(c)]);

export default class CompanyPane extends View {
  init(_props, cx) {
    this.hovered = false;
    this.editing = null;
    this.menu = false; // menu nama folder lagi kebuka
    this.copied = null; // jalur yang barusan disalin lewat tombol salin (ikonnya jadi centang sebentar)
    this.frame = 0;
    this.file = `${appHome()}/pixel-hq-names.json`;
    cx.timer.every(110, (cx) => {
      const p = this.me();
      if (p?.status === "working") {
        this.frame = (this.frame + 1) % 8;
        cx.notify();
      }
    });
    cx.spawn(async (cx) => {
      if (shared("pixel-hq.names")) return;
      const raw = await readTextFile(this.file).catch(() => null);
      try { const v = JSON.parse(raw ?? "{}"); if (v && typeof v === "object" && !shared("pixel-hq.names")) { setShared("pixel-hq.names", v); cx.notify(); } } catch {}
    });
    this.input = InputState.new({ placeholder: "" });
    this.input.on("submit", (_e, cx) => this.commit(cx));
    this.input.on("blur", (_e, cx) => { if (this.editing) { this.editing = null; cx.notify(); } });
    // pratinjau gambar yang ditempel ke Claude Code (tempel.js)
    this.tempel = createTempel();
    this.scanning = false;
    this.slow = 0;
    this.term = null;
    if (!checking()) cx.timer.every(700, (cx) => this.watchPaste(cx));
    // hotkey company-pane.imagePath (ctrl-shift-i): sampai ke semua header yang kelihatan, cuma yang panelnya fokus yang jalan
    cx.spawn(async (cx) => { for (;;) { const c = await nextCommand(); if (c === "imagePath") await this.imagePath(cx).catch(() => {}); } });
  }

  async close() { await forget(this.tempel); }

  // Terminal yang pegang keyboard di jendela yang aktif: dibaca tiap 0,7 detik, karena Ctrl+V cuma bisa ke situ.
  // Gak fokus tapi masih ada pratinjau: tiap ~3 detik, cuma buat membuang yang sudah dikirim.
  watchPaste(cx) {
    if (this.scanning) return;
    const p = this.me();
    const term = p?.terminal ?? null;
    if (this.term && this.term !== term) {
      const old = this.term;
      this.term = null;
      cx.spawn(async (cx) => { await forget(this.tempel, old); cx.notify(); });
      return;
    }
    if (!term) return;
    if (!isClaude(p)) {
      // Claude Code keluar dan terminalnya balik ke shell: pratinjaunya ikut dibuang
      if (this.tempel.seen.has(term)) cx.spawn(async (cx) => { await forget(this.tempel, term); cx.notify(); });
      return;
    }
    this.term = term;
    const w = window();
    const live = Boolean(focused()?.terminal === term && w?.active && w?.visible !== false);
    const baseline = !this.tempel.seen.has(term);
    if (!live && !baseline && !(shotsOf(this.tempel, term).length && ++this.slow % 4 === 0)) return;
    this.scanning = true;
    cx.spawn(async (cx) => {
      try { if (await scan(this.tempel, term, live, Date.now(), () => cx.read_from_clipboard())) cx.notify(); }
      catch {}
      finally { this.scanning = false; }
    });
  }

  // Simpan gambar di clipboard ke file, lalu tempel jalurnya (tanpa Enter) di terminal panel ini. Buat agent atau
  // program yang gak bisa membaca gambar dari clipboard. Isi clipboard dipinjam sebentar buat jalurnya, lalu
  // gambarnya dikembalikan.
  async imagePath(cx) {
    const term = this.me()?.terminal;
    if (!term || focused()?.terminal !== term) return;
    const warn = (body) => { try { notify({ title: "Gambar belum ditempel", body, level: "warning", timeout: 8000 }); } catch {} };
    const r = await saveClip();
    if (r.src) { run("terminal.paste"); return; }   // clipboard berisi file yang disalin: Herdr menempelkan jalurnya sendiri
    if (!r.path) { warn(r.why === WHY.empty ? "Clipboard gak berisi gambar." : `Gambar gak bisa disimpan: ${r.why}.`); return; }
    const platform = window()?.platform ?? "linux";
    const remote = term.includes("/");
    let path = r.path;
    if (remote) {
      // terminal di mesin lain: kirim filenya ke sana dulu, yang ditempel jalur di mesin itu
      const put = await hc(["put", term, r.path, "--json"]).catch(() => null);
      try { path = put?.code === 0 ? JSON.parse(put.stdout).path : null; } catch { path = null; }
      if (!path) { warn(`Gagal mengirim gambarnya ke ${term.split("/")[0]}. File-nya ada di ${r.path}`); return; }
    }
    if (focused()?.terminal !== term) { warn(`Fokus sudah pindah. File-nya ada di ${path}`); return; }
    cx.write_to_clipboard(quotePath(path, remote ? "linux" : platform));
    run("terminal.paste");
    const [cmd, args] = restoreCommand(platform, r.path, r.type);
    exec(cmd, args, { timeout: 10000 }).catch(() => {});
  }

  labelsOf(term) { return terminals().find((k) => k.address === term)?.labels ?? {}; }

  modelOf(term) {
    const L = this.labelsOf(term);
    return L["agent.model"] ?? L["claude.model"] ?? "";
  }

  // Folder yang lagi dipakai: yang dilaporkan statusline agent (satu-satunya yang benar buat Claude di WSL), lalu folder terminalnya.
  // Setelah agent-nya keluar, labelnya bisa basi, jadi shell selalu pakai folder terminal.
  cwdOf(p) { return (p.program?.agent && this.labelsOf(p.terminal)["agent.cwd"]) || p.cwd; }

  // Menu nama folder: salin jalur, buka di VS Code / pengelola file, terminal baru di situ (folder.js).
  folderMenu(p, cwd) {
    const t = theme(), remote = String(p.terminal ?? "").includes("/");
    const distro = wslDistro(terminals().find((k) => k.address === p.terminal));
    const pick = async (a, cx) => {
      if (a.copy) { cx.write_to_clipboard(a.copy); return; }
      let why = null;
      try {
        if (a.tab) { run("tab.new", { space: spaces().find((s) => (s.tabs ?? []).some((x) => x.id === p.tab))?.id, name: folderInfo(cwd, home()).name.slice(0, 40), ...a.tab }); return; }
        const r = await exec(a.cmd, a.args, { timeout: 20000 });
        if (r.code !== 0 && !a.anyCode) why = String(r.stderr || r.stdout || "").trim().split("\n").pop() || `kode ${r.code}`;
      } catch (e) { why = String(e?.message ?? e); }
      if (why) try { notify({ title: `Gagal: ${a.label}`, body: why.slice(0, 200), level: "warning", timeout: 8000 }); } catch {}
    };
    return v_flex().p(4).min_w(210).bg(t.popover).border_1().border_color(t.border).font_family(MONO).text_size(11).text_color(t.foreground)
      .child(div().px(8).py(4).max_w(420).truncate().text_size(10).text_color(t.dim).child(cwd))
      .children(folderActions(cwd, window()?.platform ?? "linux", { remote, distro }).map((a) => div().id(`pf-${a.id}-${p.pane}`).px(8).h(24).flex().items_center().cursor_pointer()
        .hover((s) => s.bg(t.hover)).on_click((_e, cx) => { cx.stop_propagation(); this.menu = false; cx.notify(); cx.spawn(async (cx) => pick(a, cx)); }).child(a.label)));
  }

  // Pratinjau tempelan di header: gambar jadi thumbnail, teks jadi chip. Kartu yang muncul waktu disorot berisi
  // gambar yang lebih besar plus ukuran dan perkiraan token, atau isi teksnya.
  thumbs(t, pane, shots, model) {
    const H = 28;
    const list = shots.slice(-5);
    const warnColor = t.blocked ?? "#e8744f";
    const tier = tierOf(model);
    const card = (...rows) => v_flex().p(8).gap(6).bg(t.popover).border_1().border_color(t.border).children(rows.filter(Boolean));
    const meta = (...kids) => h_flex().gap(10).font_family(MONO).text_size(10.5).text_color(t.muted).children(kids.filter(Boolean));
    const none = (id, s, label) => div().id(id).flex_none().w(24).h(H).flex().items_center().justify_center().border_1().border_color(t.border)
      .font_family(MONO).font_bold().text_size(9).text_color(t.dim)
      .tooltip(`${label}: pratinjau gak ada, ${s.why}`)
      .child(s.kind === "text" ? `≡${s.id}` : `#${s.id}`);
    return h_flex().flex_none().gap(4).items_center()
      .when(shots.length > list.length, el => el.child(div().font_family(MONO).text_size(10).text_color(t.dim).child(`+${shots.length - list.length}`)))
      .children(list.map((s) => {
        const id = `tp-${pane}-${s.kind ?? "image"}-${s.id}`;
        if (s.kind === "text") {
          const label = `TEKS #${s.id}`;
          if (s.text === null || s.text === undefined) return none(id, s, label);
          const all = s.text.split("\n");
          const shown = all.slice(0, 24);
          const more = all.length - shown.length;
          const trigger = div().id(id).flex_none().h(H).px(5).flex().flex_col().justify_center().items_center()
            .bg(t.chrome).border_1().border_color(t.border).cursor_pointer()
            .hover((st) => st.border_color(t.accent))
            .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(s.text); })
            .font_family(MONO).text_size(8.5).text_color(t.dim)
            .child(div().font_bold().text_color(t.foreground).child(`≡ ${s.id}`))
            .child(`${num(all.length)} brs`);
          return HoverCard.new(`${id}-card`).open_delay(150).trigger(trigger).content(card(
            meta(div().font_bold().text_color(t.foreground).child(label), `${num(all.length)} baris`, `${num(s.chars ?? s.text.length)} karakter`,
              div().flex_1(), div().text_color(t.dim).child("klik: salin lagi")),
            v_flex().w(560).p(6).bg(t.chrome).font_family(MONO).text_size(10).text_color(t.foreground)
              .children(shown.map((l) => div().truncate().child(l.replace(/\t/g, "  ") || " ")))
              .when(more > 0 || s.cut, el => el.child(div().text_color(t.dim).child(more > 0 ? `… ${num(more)} baris lagi` : "… dipotong")))));
        }
        const label = `GAMBAR #${s.id}`;
        if (!s.file) return none(id, s, label);
        const sm = fit(s.w, s.h, 72, H - 2);
        const big = fit(s.w, s.h, 560, 380);
        const cost = visionCost(s.w, s.h, s.bytes, tier);
        const trigger = div().id(id).flex_none().relative().w(sm.w + 2).h(H).flex().items_center().justify_center()
          .bg(t.chrome).border_1().border_color(t.border).cursor_pointer()
          .hover((st) => st.border_color(t.accent))
          .on_click((_e, cx) => { cx.stop_propagation(); openShot(s); })
          .child(image(s.file).w(sm.w).h(sm.h))
          .child(div().absolute().right(0).bottom(0).px(2).bg("#11111bcc")
            .font_family(MONO).font_bold().text_size(8).text_color("#cdd6f4").child(String(s.id)))
          .when(Boolean(cost?.tooWide || cost?.tooHeavy), el => el.child(div().absolute().left(0).top(0).w(5).h(5).bg(warnColor)));
        return HoverCard.new(`${id}-card`).open_delay(150).trigger(trigger).content(card(
          image(s.file).w(big.w).h(big.h),
          meta(div().font_bold().text_color(t.foreground).child(label), s.w ? `${s.w}×${s.h}` : null, s.bytes ? sizeText(s.bytes) : null,
            div().flex_1(), div().text_color(t.dim).child("klik: buka ukuran penuh")),
          cost && meta(
            div().text_color(t.foreground).child(`≈${num(cost.tokens)} token`),
            cost.resized ? `Claude melihatnya ${cost.w}×${cost.h}: tulisan kecil bisa gak kebaca` : "dilihat Claude di ukuran asli",
            tier === TIERS.standard ? div().text_color(t.dim).child("(model lama)") : null),
          cost?.tooWide && meta(div().text_color(warnColor).child("melewati batas API: maksimal 8000 px per sisi")),
          cost?.tooHeavy && meta(div().text_color(warnColor).child("melewati batas API: maksimal 10 MB (setelah base64)"))));
      }));
  }

  start(field, pane, current, cx) {
    this.editing = { field, pane };
    this.input.set_value(current);
    cx.notify();
    cx.timer.after(40, () => this.input.focus());
  }

  commit(cx) {
    const e = this.editing;
    if (!e) return;
    let v = this.input.value().trim().slice(0, 40);
    const names = { ...(shared("pixel-hq.names") ?? {}) };
    if (v && e.field === "name") v = uniqueName(names, e.pane, v);
    const mine = { ...(names[e.pane] ?? {}) };
    if (v) mine[e.field] = v; else delete mine[e.field];
    if (Object.keys(mine).length) names[e.pane] = mine; else delete names[e.pane];
    setShared("pixel-hq.names", names);
    const text = JSON.stringify(names, null, 2);
    cx.spawn(async () => { const raw = await readTextFile(this.file).catch(() => null); await writeTextFile(this.file, text, raw).catch(() => {}); });
    this.editing = null;
    cx.notify();
  }

  me() { return panes().find((p) => p.pane === props()?.pane); }

  button(t, id, icon, command, args) {
    return div().id(id).relative().p(4).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { cx.stop_propagation(); run(command, args); })
      .child(svg(`mods/company-pane/${icon}.svg`).size(14).text_color(t.dim));
  }

  render(cx) {
    const t = theme();
    const p = this.me();
    if (!p) return div();
    const st = p.status;
    const pane = p.pane;
    const species = agentOf(p.program?.key)?.species ?? null;
    const bottom = paneFrame(layout())?.header?.position === "bottom";
    const H = 30;
    const custom = (shared("pixel-hq.names") ?? {})[pane] ?? {};
    // karakter staf dari namanya (cast.js), kecuali dimatikan di dialog Figur kolam (company-agents)
    const who = shared("pond-agents.figures")?.cast === false ? null : custom.name;
    const avatar = species
      ? div().flex_none().w(duckWidth(H)).h(H).child(duckMood(mood(st ?? "idle"), H, { species, who }))
      : div().flex_none().size(24).relative().flex().items_center().justify_center()
          .children(box(t.raised, t.chrome, t.surface))
          .font_family(MONO).font_bold().text_size(11).text_color(t.muted).child(">_");
    const title = custom.name ?? ((((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name) || "shell");
    const chip = (text, color, iconEl) => h_flex().flex_none().gap(5).px(7).h(20).items_center().relative()
      .children(notch(color + "22", [0, 0, 0, 0]))
      .child(div().absolute().left(1).right(1).top(0).h(1).bg(color + "66"))
      .child(div().absolute().left(1).right(1).bottom(0).h(1).bg(color + "66"))
      .child(div().absolute().left(0).top(1).bottom(1).w(1).bg(color + "66"))
      .child(div().absolute().right(0).top(1).bottom(1).w(1).bg(color + "66"))
      .font_family(MONO).font_bold().text_size(9.5).text_color(color)
      .when(Boolean(iconEl), el => el.child(iconEl))
      .child(text.toUpperCase());
    const status = st === "working" ? chip("ngetik", "#89b4fa", spinner("#89b4fa", this.frame))
      : st === "blocked" ? chip("nunggu kamu", t.blocked ?? "#e8744f", bang(t.blocked ?? "#e8744f"))
      : st === "done" ? chip("kelar", t.done ?? "#8ec07c", tick(t.done ?? "#8ec07c"))
      : species ? chip("lagi santai", t.dim ?? "#9a8f86") : null;
    const cwd = this.cwdOf(p), dir = folderInfo(cwd, home());
    const shots = p.terminal ? shotsOf(this.tempel, p.terminal) : [];
    const edit = (field, el, width) => this.editing?.pane === pane && this.editing.field === field
      ? div().id(`pe-${pane}-${field}`).flex_none().w(width).h(22).px(6).flex().items_center().relative()
          .children(notch(t.chrome, [0, 0, 0, 0]))
          .child(div().absolute().left(0).right(0).top(0).bottom(0).border_1().border_color(t.accent))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).child(Input.new(this.input).h_full().font_family(MONO).text_size(11.5).text_color(t.foreground))
      : el.cursor_text().hover((s) => s.bg(t.hover)).tooltip("Klik buat ganti nama")
          .on_click((_e, cx) => { cx.stop_propagation(); this.start(field, pane, field === "role" ? (custom.role ?? ROLE(p)) : title, cx); });
    return h_flex()
      .id(`pane-head-${pane}`)
      .size_full()
      .px(10)
      .gap(9)
      .items_center()
      .bg(t.background)
      .when(bottom, el => el.border_t(1))
      .when(!bottom, el => el.border_b(1))
      .border_color(t.border)
      .text_size(12)
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      .child(avatar)
      // panel sempit: nama dan peran yang menyusut duluan, biar nama foldernya tetap kebaca
      .child(h_flex().min_w(0).overflow_hidden().gap(7).items_center()
        .child(edit("name", div().id(`pn-${pane}`).min_w(0).truncate().max_w(220).px(3).font_family(MONO).font_bold().text_size(12).text_color(t.foreground).child(title), 170))
        .child(edit("role", div().id(`pr-${pane}`).min_w(0).overflow_hidden().px(6).h(18).flex().items_center().relative()
          .children(notch("#89b4fa22", [0, 0, 0, 0]))
          .child(div().absolute().left(1).right(1).top(0).h(1).bg("#89b4fa66"))
          .child(div().absolute().left(1).right(1).bottom(0).h(1).bg("#89b4fa66"))
          .child(div().absolute().left(0).top(1).bottom(1).w(1).bg("#89b4fa66"))
          .child(div().absolute().right(0).top(1).bottom(1).w(1).bg("#89b4fa66"))
          .font_family(MONO).font_bold().text_size(9.5).text_color("#b4befe")
          .child((custom.role ?? ROLE(p)).toUpperCase()), 120)))
      .when(Boolean(dir), el => el.child(Popover.new(`pf-menu-${pane}`).open(this.menu).on_open_change((open, cx) => { this.menu = open; cx.notify(); })
        .content(this.menu ? this.folderMenu(p, cwd) : div()).trigger(h_flex().id(`pf-${pane}`).cursor_pointer().min_w(Math.min(150, 34 + dir.name.length * 6.7)).gap(6).px(7).h(20).items_center()
        .bg(projectColor(dir.name) + "1f").border_1().border_color(projectColor(dir.name) + "66").when(!this.menu, (x) => x.tooltip(`Folder yang lagi dipakai: ${dir.path}. Klik buat menunya`))
        .child(folderIcon(projectColor(dir.name)))
        .child(div().min_w(0).max_w(220).truncate().font_family(MONO).font_bold().text_size(11).text_color(projectColor(dir.name)).child(dir.name)))))
      .when(Boolean(dir), el => el.child(div().id(`pc-${pane}`).flex_none().size(20).flex().items_center().justify_center().cursor_pointer()
        .hover((s) => s.bg(t.hover)).tooltip(this.copied === cwd ? "Jalur folder disalin" : "Salin jalur folder")
        .on_click((_e, cx) => {
          cx.stop_propagation(); cx.write_to_clipboard(cwd); this.copied = cwd; cx.notify();
          cx.timer.after(1500, (cx) => { this.copied = null; cx.notify(); });
        })
        .child(this.copied === cwd ? tick(t.done ?? "#8ec07c") : svg("mods/company-pane/copy.svg").size(14).text_color(t.dim))))
      .child(div().flex_1().min_w(0).truncate().font_family(MONO).text_size(11).text_color(t.dim).child(dir && dir.path !== dir.name ? dir.path : ""))
      .when(shots.length > 0, el => el.child(this.thumbs(t, pane, shots, this.modelOf(p.terminal))))
      .when(Boolean(status), el => el.child(status))
      .when(this.hovered, el => el
        .child(this.button(t, `ph-r-${pane}`, "split-right", "pane.split", { direction: "right", pane }))
        .child(this.button(t, `ph-d-${pane}`, "split-down", "pane.split", { direction: "down", pane }))
        .child(this.button(t, `ph-z-${pane}`, p.zoomed ? "unzoom" : "zoom", "pane.zoom", { pane }))
        .child(this.button(t, `ph-x-${pane}`, "close", "pane.close", { pane })));
  }
}
