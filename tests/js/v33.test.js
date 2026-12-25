// Tes fitur 3.3: jawab agent mana pun dari HP, kabar kuota, rekap harian, template, dan foto dari HP. Jalankan: sh tests/run-js.sh
import GLib from "gi://GLib";
import { M, reset, ntfyPost, fsMock } from "./mock.js";
import { KanbanEngine } from "./kanban.js";
import { newCode, parseCode, channel, seal, open, parseCommand, templateOf, leafOf, snapshot, digest, sizeOf, MAX_PLAIN } from "./hp.js";
import { dialogOf, picked, staffView, askText, quotaNews, recapOf, dayOf, usageThresholds } from "./hp-staf.js";
import { PANJANG, RENCANA, DUA_SOAL, PALSU, KIRIM } from "./layar.js";

const FILE = "/cfg/pixel-hq-kanban.json", USAGE = "/home/.local/state/pixel-hq/claude-usage.json", TPL = "/cfg/pixel-hq-kanban-templates.json";
let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else { failed++; print(`GAGAL: ${msg}`); } };
const json = JSON.stringify, now = Date.now();
const flush = async () => { for (let i = 0; i < 400; i++) await null; };
const labels = (d) => d.options.map((o) => o.label).join("|");

// ===== dialog dari layar Claude Code asli =====
{
  const p = dialogOf(PALSU, 100);
  ok(p?.whole && !p.multi && p.options.length === 4 && p.options[0].label === "Yes" && p.options[3].label === "No" && /^Yes, and always allow access to .* from this project$/.test(p.options[1].label), `izin: ${labels(p)}`);
  ok(p.body.startsWith("Bash command") && p.body.includes("cat > /home/budi") && p.body.includes("baris satu\n────") && p.body.includes("1. Yes\nEOF") && p.body.endsWith("Do you want to proceed?"), `perintah yang berisi dialog palsu tetap kelihatan utuh: ${p.body}`);
  const l = dialogOf(PANJANG, 100);
  ok(l && !l.whole && labels(l).startsWith("Yes|Yes, and switch") && labels(l).endsWith("|No"), `kepotong panel: gak utuh, dan "more lines" bukan bagian pilihan: ${labels(l)}`);
  const r = dialogOf(RENCANA, 100);
  ok(r?.whole && r.body.includes("Append a line") && r.body.startsWith("Ready to code?") && r.options[2].free && r.options[2].label === "Tell Claude what to change", `rencana: ${labels(r)}`);
  const q = dialogOf(DUA_SOAL, 100, " · ");
  ok(q?.whole && q.options[0].label === "Merah · Warna merah" && q.options[2].free && q.body.includes("Pilih warna:"), `pertanyaan: ${labels(q)}`);
  ok(labels(dialogOf(KIRIM, 100)) === "Submit answers|Cancel" && dialogOf(KIRIM, 100).body.includes("Merah"), "halaman kirim jawaban");
  ok(dialogOf("1. satu\n2. dua\n" + "─".repeat(100) + "\n Trust this folder?\n ❯ No, exit\n   Yes, I trust this folder\n enter to confirm · esc to cancel", 100) === null, "daftar bernomor di obrolan bukan pilihan dialog");
  ok(dialogOf(`${"─".repeat(100)}\n❯ 1. halo\n`, 100) === null && dialogOf("", 100) === null && dialogOf("3. x\nesc to cancel", 100) === null, "bukan dialog");
  ok(dialogOf(DUA_SOAL.replace("1. Merah", "1. [ ] Merah"), 100).multi && dialogOf(PALSU, 99)?.whole === false, "pilih banyak, dan lebar yang gak cocok = gak utuh");
  ok(picked(RENCANA, 1) && !picked(RENCANA, 3), "pilihan yang lagi disorot");
}

// ===== isi buat HP =====
{
  const a = { addr: "t1", name: "Luna", program: "Claude Code", status: "blocked", kind: "permission", claude: true, cols: 100, text: "layar" };
  const v = staffView({ ...a, screen: PALSU }, now).d;
  ok(v.h === "izin" && v.o.length === 4 && !v.w && /^[0-9a-f]{16}$/.test(v.k), `izin lengkap: ${json(v.o)}`);
  const c = staffView({ ...a, screen: PANJANG }, now).d;
  ok(c.w === 1 && json(c.o) === '[[3,"No"]]' && c.b.includes("700; do"), `kepotong: cuma boleh menolak: ${json(c.o)}`);
  const big = staffView({ ...a, screen: PALSU.replace(" │ EOF", " │ é🚀\n".repeat(900) + " │ EOF") }, now);
  ok(big.d.w === 1 && json(big.d.o) === '[[4,"No"]]' && sizeOf(big) + 40 <= MAX_PLAIN, "gak muat di satu pesan: cuma boleh menolak");
  ok(staffView({ ...a, screen: PALSU.replace(/\n/g, "\r\n").replace("❯ 1. Yes", "  1. Yes") }, now).d.k === v.k && staffView({ ...a, screen: PALSU.replaceAll("baris satu", "baris dua") }, now).d.k !== v.k, "sidiknya berubah cuma kalau isinya berubah");
  const long = PALSU.replace("Yes, and always allow access to", `Yes, and always ${"x".repeat(300)}`);
  ok(staffView({ ...a, screen: long }, now).d.w === 3 && staffView({ ...a, screen: long }, now).d.o.length === 3, "pilihan yang kepanjangan disembunyikan, bukan dipotong");
  ok(staffView({ ...a, kind: "question", screen: DUA_SOAL.replace("1. Merah", "1. [ ] Merah") }, now).d.w === 2 && staffView({ ...a, claude: false, screen: PALSU }, now).d.w === 2, "pilih banyak dan agent lain: di komputer");
  const idle = staffView({ ...a, status: "done", text: "é🚀 ".repeat(2000) + "Mau lanjut?" }, now);
  ok(sizeOf(idle) <= MAX_PLAIN && idle.d.r.endsWith("Mau lanjut?") && idle.d.k && !idle.d.o, "balasan panjang: ujungnya yang ikut");
  ok(seal(channel(new Uint8Array(16), "pc"), json({ ...idle, id: "x".repeat(40) })).length <= 4096, "muat setelah disegel");
  ok(askText("permission", "approve Bash: ls -la") === "Minta izin Bash: ls -la" && askText("permission", "approve plan").startsWith("Rencananya") && askText("question", "answer: Warna? (a)") === "Warna? (a)" && askText("permission", "permission prompt") === "Minta izin", "kalimat notifikasi");
}

// ===== kuota dan rekap =====
{
  const s = Math.floor(now / 1000), u = (a, b) => ({ at: s, session: { used: a, resets: s + 3600 }, week: { used: b, resets: s + 90000 } }), T = [80, 95];
  let q = quotaNews(u(81, 10), {}, T, now);
  ok(q.news.length === 1 && q.news[0].t.includes("sesi 5 jam udah 81%"), "lewat ambang pertama");
  ok(quotaNews(u(90, 10), q.next, T, now).news.length === 0, "ambang yang sama gak diulang");
  q = quotaNews(u(96.4, 10), q.next, T, now); ok(q.news.length === 1 && q.next.session.h === 95, "ambang berikutnya");
  const back = quotaNews(u(96.4, 10), q.next, T, now + 3601000);
  ok(back.news.length === 1 && back.news[0].t.includes("udah reset") && !back.next.session, `reset: ${json(back)}`);
  ok(quotaNews(null, { session: { r: s - 60, h: 80 } }, T, now).news.length === 0 && quotaNews(null, { session: { r: s - 90000, h: 95 } }, T, now).news.length === 0, "reset yang gak penting atau udah lama: diam");
  ok(quotaNews({ ...u(99, 99), at: s - 7200 }, {}, T, now).news.length === 0 && quotaNews(u(99, 99), q.next, [], now).news.length === 0, "data basi, atau peringatannya dimatikan");
  M.shared["pixel-hq.usage-thresholds"] = [95, "x", 50]; ok(json(usageThresholds()) === "[50,95]", "ambang dari setelan"); delete M.shared["pixel-hq.usage-thresholds"];
  const noon = new Date(now).setHours(12, 0, 0, 0), night = new Date(now).setHours(21, 5, 0, 0);
  const r = recapOf([{ at: noon, outcome: "kelar", title: "A" }, { at: noon, outcome: "gagal", title: "B" }, { at: noon - 86400000, outcome: "kelar", title: "kemarin" }], [{ updated: noon / 1000, start: noon / 1000 - 60, cost: 2.5 }, { updated: noon / 1000, start: noon / 1000 - 90000, cost: 50 }], night);
  ok(r.b === "Kanban: 1 kelar, 1 gagal atau dihentikan\n✗ B\n✓ A\nClaude: 2 sesi dipakai, sekitar $2.50 dari sesi yang mulai hari ini", `rekap: ${r.b}`);
  ok(recapOf([], [{ updated: 5, start: 1 }], night) === null && recapOf(undefined, undefined, night) === null, "hari kosong: gak dikirim");
}

// ===== bentuk perintah =====
{
  const p = (o) => parseCommand(json({ v: 1, id: "a-1", a: now, ...o })), k = "0123456789abcdef", h = "a".repeat(24);
  ok(p({ c: "pesan", i: "t1", k, x: " hai\u001b " }).x === "hai" && p({ c: "pilih", i: "vps/t1", k, n: 2 }).n === 2 && p({ c: "staf", i: "t1" }).c === "staf" && p({ c: "templat", x: "A" }).x === "A", "perintah staf");
  ok([{ c: "pesan", i: "t1", k, x: " " }, { c: "pesan", i: "t1", k: 5, x: "a" }, { c: "pilih", i: "t1", k, n: 0 }, { c: "pilih", i: "t1", k, n: "1" }, { c: "pilih", i: "t1", k, n: 1, a: null }, { c: "staf" }].every((o) => p(o) === null), "yang gak lengkap ditolak");
  const g = p({ c: "baru", x: "a", p: "S1", g: [["abcdef12", h, 2, 10, 20], ["../../x", h, 2, 10, 20], ["abcdef12", h, 9999, 10, 20], ["abcdef12", "zz", 1, 1, 1]] }).g;
  ok(g.length === 1 && g[0][0] === "abcdef12", "alamat dan ukuran foto yang aneh dibuang");
  const big = templateOf({ name: "Besar", f: { title: "x", detail: "é".repeat(3000), spaceName: "S1" } }, "r", now);
  ok(big.d.l === 1 && !("d" in big.d) && sizeOf(big) < MAX_PLAIN && templateOf({ name: "N", f: { title: "T", detail: "D", spaceName: "S1", model: "opus", review: true } }, "r", now).d.f === "r", "template ke HP");
}

// ===== ujung ke ujung =====
{
  reset(); M.ntfy = []; M.fetches = []; M.sockets = []; M.fetchStatus = 200; M.windowActive = true;
  const code = newCode(), { master } = parseCode(code), pc = channel(master, "pc"), hp = channel(master, "hp"), foto = channel(master, "foto");
  M.shared["pixel-hq.hp"] = { code, mode: "away" }; M.shared["pixel-hq.hp-rekap"] = dayOf(now);
  const claude = { key: "claude", name: "Claude Code" };
  M.agents = [{ address: "t1", pane: "p1", space: "s2", status: "blocked", tab_name: "Luna", app: "claude-code", program: claude }, { address: "t2", pane: "p2", space: "s2", status: "idle", tab_name: "Oreo", app: "claude-code", program: claude }];
  M.files.set("/home/.local/state/pixel-hq/last/t2.json", json({ at: 5, text: "Udah kelar. Lanjut ke tes?" }));
  M.screens.t1 = PALSU; M.screens.t2 = "layar oreo";
  const status = { t1: { state: "blocked", kind: "permission", msg: "approve Bash: rm -rf build" }, t2: { state: "idle" } };
  M.hcOut = (a) => (a[0] === "get" ? json({ cols: 100, status: status[a[1]] }) : undefined);
  M.files.set(TPL, json({ templates: [{ name: "Rapikan", f: { title: "Rapikan", detail: "detail asli", space: "s2", spaceName: "Api", model: "opus", check: "npm test", priority: "tinggi", limitMin: 30, atTime: "22:00", repeat: "harian", target: "t9" } }] }));
  const e = new KanbanEngine(), phone = () => M.fetches.map(([u, o]) => (u.endsWith(pc.topic) ? JSON.parse(open(pc, o.body)) : null)).filter(Boolean);
  let n = 0;
  const raw = (o) => ntfyPost(hp.topic, seal(hp, json(o))), cmd = (o) => { const m = { v: 1, id: `d${++n}`, a: Date.now(), ...o }; raw(m); return m; };
  const tick = async () => { await flush(); await e.tick(); await flush(); };
  const ack = (m) => phone().flatMap((x) => x.r ?? []).find((x) => x.id === m.id), reply = (m) => phone().find((x) => x.v === 3 && x.id === m.id)?.d;
  const typed = () => M.calls.filter((a) => a[0] === "keys" || a[0] === "send").map((a) => a.join(" "));
  await tick();
  const first = phone()[0];
  ok(first.x === 33 && json(first.y) === '["Rapikan"]' && first.f[0][4] === "t1", `papan: ${json([first.x, first.y, first.f])}`);

  let v = cmd({ c: "staf", i: "t1" }); await tick(); let d = reply(v);
  // folder kerja: label statusline duluan, lalu panel; pindah folder gak langsung menghabiskan jatah pesan
  {
    ok(first.f[0].length === 6 && !("p" in d), "folder gak ketahuan: gak dikirim");
    M.labels.t1 = { "agent.cwd": "/home/budi/Projects/toko-web/" }; M.panes = [{ pane: "p2", cwd: "C:\\Kerja\\api" }];
    const sent = phone().length; await tick(); ok(phone().length === sent, "pindah folder: ditunggu 30 detik dulu");
    e.hpAt -= 31000; await tick(); const f = phone().at(-1).f;
    ok(f.find((x) => x[4] === "t1")[6] === "toko-web" && f.find((x) => x[4] === "t2")[6] === "api", `folder di papan: ${json(f)}`);
    const k = d.k; v = cmd({ c: "staf", i: "t1" }); await tick(); d = reply(v); ok(d.p === "/home/budi/Projects/toko-web/" && d.k === k, "path lengkap di halaman staf, sidik dialognya tetap");
    ok(leafOf("/home/budi") === "~" && leafOf("C:\\Users\\budi\\") === "~" && leafOf("/srv/a b") === "a b" && leafOf(null) === "" && leafOf("/") === "", "nama folder");
    const t = { id: "x", title: "T", column: "doing", sentAt: now, agent: "t1" }, c = (o) => snapshot([{ ...t, ...o }], { now, folderOf: (x) => (x === "t1" ? "/a/toko" : null) }).b[0].d;
    ok(c({}) === "toko" && c({ column: "todo" }) === undefined && c({ agent: "t2" }) === undefined, "folder di kartu yang jalan saja");
    M.agents[1].foreground = { argv: ["C:\\Windows\\System32\\wsl.exe", "-d", "Ubuntu"] }; e.hpAt -= 31000; await tick();
    ok(phone().at(-1).f.find((x) => x[4] === "t2").length === 6, "agent WSL yang belum melapor: folder Windows-nya gak dipakai"); delete M.agents[1].foreground;
    M.labels = {}; M.panes = []; e.hpAt -= 31000; await tick();
  }
  ok(d?.h === "izin" && d.o.length === 4 && d.b.includes("baris satu"), "dialognya sampai di HP");
  let m = cmd({ c: "pilih", i: "t1", k: "0".repeat(16), n: 1 }); await tick(); ok(ack(m)?.ok === false && !typed().length, "dialog yang udah berubah: gak ada tombol yang ditekan");
  m = cmd({ c: "pilih", i: "t1", k: d.k, n: 1, a: Date.now() - 700000 }); await tick(); ok(ack(m)?.ok === false && !typed().length, "izin yang telat ditolak");
  m = cmd({ c: "pilih", i: "t1", k: d.k, n: 7 }); await tick(); ok(ack(m)?.ok === false && !typed().length, "pilihan yang gak ada");
  m = cmd({ c: "pesan", i: "t1", k: d.k, x: "1" }); await tick(); ok(ack(m)?.ok === false && !typed().length, "pesan biasa gak pernah masuk ke dialog izin");
  m = cmd({ c: "pilih", i: "t1", k: d.k, n: 1 }); await tick(); ok(ack(m)?.ok && json(typed()) === '["keys t1 1"]', `disetujui sekali tekan: ${json(typed())}`);
  raw(m); await tick(); ok(typed().length === 1, "izin yang dikirim ulang orang lain: gak ditekan dua kali");

  M.calls = []; M.screens.t1 = RENCANA; v = cmd({ c: "staf", i: "t1" }); await tick(); d = reply(v);
  m = cmd({ c: "pilih", i: "t1", k: d.k, n: 3 }); await tick(); ok(ack(m)?.ok === false && !typed().length, "isian bebas tanpa isi");
  m = cmd({ c: "pilih", i: "t1", k: d.k, n: 3, x: "pakai y" }); await tick(); ok(ack(m)?.ok === false && json(typed()) === '["keys t1 3"]', "kolomnya gak kebuka: teksnya gak dikirim");
  M.calls = []; M.onHc = (a) => { if (a[0] === "keys") M.screens.t1 = RENCANA.replace("❯ 1.", "  1.").replace("  3. Tell", "❯ 3. Tell"); };
  m = cmd({ c: "pilih", i: "t1", k: d.k, n: 3, x: "pakai y" }); await tick(); ok(ack(m)?.ok && json(typed()) === '["keys t1 3","send --force t1 pakai y"]', `masukan buat rencana: ${json(typed())}`);
  M.onHc = null; M.calls = [];

  v = cmd({ c: "staf", i: "t2" }); await tick(); d = reply(v); ok(d?.r === "Udah kelar. Lanjut ke tes?" && d.s === "idle", "balasan terakhir");
  m = cmd({ c: "pesan", i: "t2", k: d.k, x: "ya, lanjut" }); await tick(); ok(ack(m)?.ok && typed().join() === "send t2 ya, lanjut", "balas agent di luar kanban");
  status.t2 = { state: "working" }; m = cmd({ c: "pesan", i: "t2", k: digest("layar oreo"), x: "lagi" }); await tick(); ok(ack(m)?.ok === false && typed().length === 1, "lagi kerja: gak disela");
  m = cmd({ c: "staf", i: "t99" }); await tick(); ok(ack(m)?.ok === false, "staf yang udah gak ada");

  // kabar staf: nunggu kamu, dan selesai setelah kerja lama
  const news = () => phone().flatMap((x) => x.n ?? []);
  e.since.get("t1").at -= 20000; await tick(); ok(!news().length, "kamu lagi di depan Herdr: gak bunyi");
  M.windowActive = false; await tick(); await tick(); await tick();
  ok(news().length === 1 && news()[0].t === "Luna nunggu kamu" && news()[0].b === "Minta izin Bash: rm -rf build" && news()[0].s === "t1", `nunggu izin: ${json(news())}`);
  M.agents[1].status = "working"; await tick(); e.since.get("t2").at -= 90000; M.agents[1].status = "done"; status.t2 = { state: "done" }; await tick(); ok(news().length === 1, "baru berhenti: ditunggu dulu");
  e.since.get("t2").at -= 11000; await tick(); await tick();
  ok(news().length === 2 && news()[1].t === "Oreo selesai" && news()[1].b.startsWith("Udah kelar"), `selesai: ${json(news())}`);
  M.agents[1].status = "working"; await tick(); M.agents[1].status = "idle"; await tick(); e.since.get("t2").at -= 11000; await tick(); await tick(); ok(news().length === 2, "kerja sebentar gak dikabari");
  M.agents[1].status = "working"; await tick();

  // kuota
  const s = Math.floor(Date.now() / 1000); M.files.set(USAGE, json({ at: s, session: { used: 97, resets: s + 3600 }, week: { used: 5, resets: s + 90000 } })); e.reads.clear();
  await tick(); await tick(); await tick(); ok(news().filter((x) => x.t.startsWith("Kuota")).length === 1 && /^Reset \d\d:\d\d\.$/.test(news().at(-1).b), `kuota sekali: ${json(news().at(-1))}`);

  // template
  v = cmd({ c: "templat", x: "Rapikan" }); await tick(); d = reply(v); ok(d?.d === "detail asli" && d.p === "Api" && d.m === "opus", "isi template");
  const board = () => JSON.parse(M.files.get(FILE)).tasks, get = (id) => board().find((t) => t.id === id);
  m = cmd({ c: "baru", x: "Rapikan FAQ", p: "S1", m: "haiku", f: "k", y: "Rapikan", l: 1 }); await tick(); let t = get(m.id);
  ok(t?.check === "npm test" && t.priority === "tinggi" && t.limitMin === 30 && t.detail === "detail asli" && t.model === "haiku" && t.space === "s1" && t.column === "doing" && !t.atTime && !t.target, `template: yang di HP menang, sisanya dari template: ${json(t)}`);
  m = cmd({ c: "baru", x: "Nanti", p: "Api", f: "", y: "Rapikan", d: "x" }); await tick(); ok(get(m.id).atTime === "22:00" && get(m.id).detail === "x" && get(m.id).column === "todo", "antrean: jadwalnya ikut");
  m = cmd({ c: "baru", x: "Hilang", p: "Api", f: "", y: "Gak ada" }); await tick(); ok(ack(m)?.ok === false && !get(m.id), "template yang udah dihapus");

  // pilih agent
  M.agents[1].status = "idle";
  m = cmd({ c: "baru", x: "Buat Oreo", p: "Api", f: "", t: "t2" }); await tick(); ok(get(m.id).target === "t2" && get(m.id).targetName === "Oreo" && !get(m.id).app, "staf pilihan");
  m = cmd({ c: "baru", x: "Salah space", p: "S1", f: "", t: "t2" }); await tick(); ok(ack(m)?.ok === false && !get(m.id), "staf di space lain ditolak");
  m = cmd({ c: "baru", x: "Codex", p: "Api", f: "w", e: "codex", t: "t2" }); await tick(); ok(get(m.id).app === "codex" && !get(m.id).target && get(m.id).worktree, "agent lain, worktree = agent baru");
  M.known = [{ key: "claude", name: "Claude Code", installed: true, run: ["claude"] }, { key: "codex", name: "Codex", installed: true, run: ["codex"] }, { key: "amp", name: "Amp", installed: false, run: ["amp"] }]; e.others.at = 0;
  await tick(); await tick(); e.hpAt = 0; await tick(); ok(json(phone().filter((x) => x.v === 1).at(-1).g) === '[["codex","Codex"]]', "agent lain yang terpasang");

  // langsung selama aplikasinya kebuka, dijarangkan kalau jatah pesannya menipis
  const boards = () => phone().filter((x) => x.v === 1).length, flip = async (ago) => { const was = boards(); M.agents[1].status = M.agents[1].status === "working" ? "idle" : "working"; return later(ago, was); }, later = async (ago, was = boards()) => { e.hpAt = Date.now() - ago; await tick(); return boards() - was; };
  const day = Math.floor(Date.now() / 86400000), used = (x) => { M.shared["pixel-hq.hp-sent"] = { d: day, n: x }; };
  used(10); ok(await flip(3000) === 1, "staf berganti: dikirim beberapa detik kemudian"); used(160); ok(await flip(3000) === 0 && await later(31000) === 1, "jatah menipis: tiap 30 detik");
  used(210); ok(await flip(31000) === 0 && await later(301000) === 1, "sisa jatah disimpan buat yang penting"); used(10);
  let was = boards(); await tick(); cmd({ c: "sync", q: 1 }); was = boards(); await tick(); ok(boards() === was && Date.now() - e.hpSeen < 5000, "lapor masih dibuka: gak dibalas papan");
  e.hpSeen = 0; ok(await flip(31000) === 0, "aplikasinya ketutup: staf gak dikirim sendiri"); e.hpSeen = Date.now();
  M.agents[1].status = "working"; await tick();

  // foto
  const jpg = new Uint8Array(7000).map((_, i) => i * 7); jpg.set([255, 216, 255]);
  const head = "00112233445566778899aabb", piece = (i) => { const nonce = new Uint8Array(16); for (let j = 0; j < 12; j++) nonce[j] = parseInt(head.slice(j * 2, j * 2 + 2), 16); nonce[15] = i; return sealBytes(foto, jpg.slice(i * 3000, i * 3000 + 3000), nonce); };
  const lines = [0, 1, 2].map(piece), url = (id) => `https://ntfy.sh/file/${id}.txt`;
  M.web[url("fotoBaik1")] = lines.join("\n"); M.web[url("fotoAcak1")] = [lines[1], lines[0], lines[2]].join("\n"); M.web[url("fotoKurang")] = lines.slice(0, 2).join("\n");
  m = cmd({ c: "baru", x: "Bug tombol", p: "S1", f: "k", g: [["fotoBaik1", head, 3, 800, 600]] }); await tick(); ok(get(m.id).photos && !get(m.id).images, "fotonya belum: task disimpan dulu");
  await tick(); await tick(); t = get(m.id);
  const img = t.images?.[0], disk = fsMock.files.get(`/cfg/${img?.file}`);
  ok(img?.w === 800 && img.bytes === 7000 && /^pixel-hq-kanban-img\/k-\d+-\w+\.jpg$/.test(img.file) && disk?.length === 7000 && disk.every((x, i) => x === jpg[i]) && !t.photos && t.column === "doing", `foto dilampirkan utuh: ${json(t.images)}`);
  for (const [id, why] of [["fotoAcak1", "rusak"], ["fotoKurang", "lengkap"], ["fotoBasi1", "kedaluwarsa"]]) {
    m = cmd({ c: "baru", x: "Bug", p: "S1", f: "k", g: [[id, head, 3, 800, 600]] }); await tick(); await tick(); await tick(); t = get(m.id);
    ok(t.column === "todo" && !t.photos && !t.images && t.note.includes(why), `${id}: ${t.note}`);
  }
  // rekap
  const real = Date.prototype.getHours; Date.prototype.getHours = () => 21; M.shared["pixel-hq.hp-rekap"] = "x"; M.files.set("/cfg/pixel-hq-kanban-history.json", json({ runs: [{ at: Date.now(), outcome: "kelar", title: "A" }] }));
  await tick(); await tick(); await tick(); Date.prototype.getHours = real; ok(news().filter((x) => x.t === "Rekap hari ini").length === 1, "rekap sekali sehari");
}
// segel byte, sama dengan Crypt.seal(byte[], nonce) di Android
function sealBytes(ch, data, nonce) {
  // teks latin-1 disegel apa adanya: seal() cuma menerima teks, jadi kuncinya diambil dari segel nol
  const zero = GLib.base64_decode(seal(ch, "\u0000".repeat(data.length), nonce)), body = zero.slice(16, 16 + data.length).map((b, i) => b ^ data[i]);
  return GLib.base64_encode(new Uint8Array([...nonce, ...body, ...hmacTag(ch, nonce, body)]));
}
function hmacTag(ch, nonce, body) {
  const h = GLib.Hmac.new(GLib.ChecksumType.SHA256, ch.mac); h.update(nonce); h.update(body); const s = h.get_string();
  return Array.from({ length: 16 }, (_, i) => parseInt(s.slice(i * 2, i * 2 + 2), 16));
}

// potongan foto ketiga dari contoh yang sama di android/test/Tes.java
{
  const f = new TextDecoder().decode(GLib.file_get_contents(ARGV[0].replace("mods/company-kanban/main.js", "android/test/contoh.txt"))[1]).trim().split(" "), nonce = new Uint8Array(16); nonce[15] = 2;
  const got = sealBytes(channel(parseCode(f[0]).master, "foto"), new Uint8Array(1000).map((_, i) => (i + 6000) * 7), nonce);
  ok(got === f[4], `potongan foto sama dengan Android: ${got}`);
}

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
