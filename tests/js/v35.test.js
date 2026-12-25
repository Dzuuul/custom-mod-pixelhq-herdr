// Tes fitur 3.5: buka proyek dari HP, minta perbaikan buat task yang udah kelar, dan balas agent dari notifikasi. Jalankan: sh tests/run-js.sh
import { M, reset, ntfyPost } from "./mock.js";
import { KanbanEngine, openProjectArgs } from "./kanban.js";
import { newCode, parseCode, channel, seal, open, parseCommand, actionsOf, projectsOf, stampOf, sizeOf, digest, MAX_PLAIN } from "./hp.js";
import { DUA_SOAL, PALSU } from "./layar.js";

const FILE = "/cfg/pixel-hq-kanban.json", TEAM = "/cfg/pixel-hq-team.json", json = JSON.stringify, now = Date.now();
let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else { failed++; print(`GAGAL: ${msg}`); } };
const flush = async () => { for (let i = 0; i < 400; i++) await null; };
const claude = { key: "claude", name: "Claude Code" };
const task = (o) => ({ id: "k1", title: "Tombol", detail: "Bikin merah", space: "s1", spaceName: "S1", column: "done", created: 1, order: 1, startedAt: 1, sentAt: now - 60000, finishedAt: now - 1000, agent: "t1", ...o });

// ===== potongan =====
{
  const has = (o) => actionsOf(task(o)).includes("koreksi");
  ok(has({}) && has({ wtPath: "/w", wtBranch: "b", wtBase: "main" }), "yang kelar bisa dikoreksi, worktree atau bukan");
  ok(!has({ merged: "main" }) && !has({ mergeWanted: true }) && !has({ prUrl: "https://x" }) && !has({ resultWanted: true }) && !has({ trashed: true }) && !has({ sentAt: undefined }) && !has({ column: "doing" }) && !has({ column: "todo" }), "yang udah digabung, lagi digabung, atau belum kelar gak bisa");
  const p = (o) => parseCommand(json({ v: 1, id: "a-1", a: now, ...o }));
  ok(json(p({ c: "koreksi", i: "k1", k: 5, x: " kurang tebal ", f: "a.css" })) === json({ id: "a-1", c: "koreksi", i: "k1", k: 5, x: "kurang tebal", a: now, f: "a.css" }) && !p({ c: "koreksi", i: "k1", k: 5, x: " " }), "perintah koreksi");
  ok(p({ c: "buka", x: "/a", r: 1 }).r === true && !p({ c: "buka", x: "/a", a: undefined }) && !p({ c: "buka" }) && p({ c: "pesan", i: "t1", k: "0".repeat(16), x: "a", r: 1 }).r === 1 && !("r" in p({ c: "pesan", i: "t1", k: "0".repeat(16), x: "a" })), "perintah buka dan balasan notifikasi");
  const e = { cwd: "/home/a/b c", folder: "B c", distro: "Ubuntu" };
  ok(json(openProjectArgs(e, true, "windows").argv) === json(["wsl.exe", "-d", "Ubuntu", "--cd", "/home/a/b c", "-e", "bash", "-lic", "claude --continue; exec bash -i"]) && openProjectArgs({ cwd: "C:\\x" }, false, "windows").folder === "C:\\x" && openProjectArgs(e, false, "linux").argv[2] === "claude; exec bash -i", "perintah membuka proyek: path gak disisipkan ke shell");
  const many = projectsOf(Array.from({ length: 200 }, (_, i) => ({ folder: `Proyek ${i}`, cwd: `/home/budi/Projects/proyek-${i}`, title: "é🚀".repeat(60) })), () => false, "0123456789abc", now);
  ok(sizeOf(many) <= MAX_PLAIN && many.d.l.length > 5, "daftar panjang muat di satu pesan");
}

// ===== ujung ke ujung =====
{
  reset(); M.ntfy = []; M.fetches = []; M.sockets = []; M.fetchStatus = 200; M.windowActive = false;
  const code = newCode(), { master } = parseCode(code), pc = channel(master, "pc"), hp = channel(master, "hp");
  M.shared["pixel-hq.hp"] = { code, mode: "away" };
  M.agents = [{ address: "t1", pane: "p1", space: "s1", status: "idle", tab_name: "Luna", app: "claude-code", program: claude }];
  M.labels.t1 = { "agent.cwd": "/kerja/toko/" }; M.screens.t1 = "layar";
  M.hcOut = (a) => (a[0] === "get" ? json({ cols: 100, status: M.st ?? { state: "idle" } }) : undefined);
  M.files.set(TEAM, json([{ cwd: "/kerja/toko", distro: null, folder: "Toko", title: "Tombol", lastSeen: 2 }, { cwd: "/kerja/api", distro: null, folder: "Api baru", title: null, lastSeen: 1 }, { rusak: 1 }]));
  const file = () => JSON.parse(M.files.get(FILE)), put = (l) => M.files.set(FILE, json({ tasks: l, imported: M.files.has(FILE) ? file().imported : [] }));
  put([]);
  const e = new KanbanEngine(), phone = () => M.fetches.map(([u, o]) => (u.endsWith(pc.topic) ? JSON.parse(open(pc, o.body)) : null)).filter(Boolean);
  let id = 0;
  const raw = (o) => ntfyPost(hp.topic, seal(hp, json(o))), cmd = (o) => { const m = { v: 1, id: `f${++id}`, a: Date.now(), ...o }; raw(m); return m; };
  const tick = async () => { await flush(); await e.tick(); await flush(); await e.tick(); await flush(); };
  const ack = (m) => phone().flatMap((x) => x.r ?? []).find((x) => x.id === m.id), reply = (m) => phone().find((x) => x.v === 3 && x.id === m.id)?.d;
  const sent = () => M.calls.filter((a) => a[0] === "send" || a[0] === "keys").map((a) => a.slice(1).join("|")), news = () => phone().flatMap((x) => x.n ?? []);
  await tick();

  // proyek
  let m = cmd({ c: "proyek" }); await tick(); ok(json(reply(m)?.l) === json([["Toko", "/kerja/toko", null, "Tombol", 1], ["Api baru", "/kerja/api", null, "", 0]]), `daftar proyek: ${json(reply(m))}`);
  m = cmd({ c: "buka", x: "/kerja/api", r: 1 }); await tick();
  const opened = () => M.runs.filter((r) => r[0] === "space.new");
  ok(ack(m)?.ok && opened().length === 1 && opened()[0][1].name === "Api baru" && opened()[0][1].focus === false && opened()[0][1].argv.at(-1).startsWith("claude --continue"), `dibuka: ${json(opened())}`);
  raw(m); await tick(); ok(opened().length === 1, "dikirim ulang orang lain: gak dibuka dua kali");
  m = cmd({ c: "buka", x: "/etc" }); await tick(); ok(ack(m)?.ok === false && opened().length === 1, "folder di luar daftar ditolak");
  m = cmd({ c: "buka", x: "/kerja/api", a: Date.now() - 700000 }); await tick(); ok(ack(m)?.ok === false && opened().length === 1, "yang telat ditolak");

  // koreksi ke agent yang sama
  M.calls = []; put([task({ checkOk: true, reviewOk: true, reviewRounds: 1 })]); await tick();
  m = cmd({ c: "koreksi", i: "k1", k: 1, x: "Kurang tebal" }); await tick(); ok(ack(m)?.ok === false && !sent().length, "kartu yang udah berubah ditolak");
  const k = phone().filter((x) => x.v === 1).at(-1).b[0]; ok(k.o === "c", `tombolnya di kartu: ${json(k)}`);
  M.agents[0].status = "working"; m = cmd({ c: "koreksi", i: "k1", k: k.k, x: "Kurang tebal" }); await tick(); ok(ack(m)?.ok === false && file().tasks[0].column === "done", "agent-nya lagi kerja: ditunggu, kartunya gak berubah");
  M.agents[0].status = "idle"; m = cmd({ c: "koreksi", i: "k1", k: k.k, x: "Kurang tebal", f: "a.css" }); await flush(); await e.tick(); await flush();
  let t = file().tasks[0]; ok(sent().length === 1 && sent()[0].includes('task "Tombol"') && sent()[0].endsWith("Soal file a.css: Kurang tebal"), `koreksinya: ${json(sent())}`);
  ok(t.column === "doing" && !t.finishedAt && !t.reviewOk && !t.checkOk && !t.failed, "kartunya balik ke Dikerjakan, CEK dan REVIEW diulang");
  await tick(); ok(ack(m)?.ok, "dikabari ke HP"); raw(m); await tick(); ok(sent().length === 1, "koreksi gak dikirim dua kali");
  // agent-nya udah ditutup
  M.agents = []; M.known = [{ key: "claude", name: "Claude Code", installed: true, run: ["claude"] }]; M.runs = []; put([task({ git: { top: "/kerja/toko", base: "x" } })]); await tick();
  m = cmd({ c: "koreksi", i: "k1", k: stampOf(file().tasks[0]), x: "Kurang tebal" }); await flush(); await e.tick(); await flush();
  const tab = M.runs.find((r) => r[0] === "tab.new")?.[1]; t = file().tasks[0];
  ok(tab?.folder === "/kerja/toko" && tab.task.includes("Bikin merah") && tab.task.endsWith("Kurang tebal") && t.column === "doing" && !t.agent, `agent baru dikasih isi task-nya: ${json(tab)}`);

  // balas dari notifikasi
  put([]); M.calls = []; M.agents = [{ address: "t1", pane: "p1", space: "s1", status: "working", tab_name: "Luna", app: "claude-code", program: claude }]; M.files.set("/home/.local/state/pixel-hq/last/t1.json", json({ at: 5, text: "Udah kelar. Lanjut?" })); await tick();
  e.since.get("t1").at -= 90000; M.agents[0].status = "idle"; await tick(); e.since.get("t1").at -= 11000; await tick();
  let n = news().at(-1); ok(/selesai/.test(n?.t) && n.k === digest("Udah kelar. Lanjut?") && !n.o, `kabar selesai bisa dibalas: ${json(n)}`);
  m = cmd({ c: "pesan", i: "t1", k: n.k, x: "ya", r: 1 }); await tick(); ok(ack(m)?.ok && sent().join() === "t1|ya", "balasannya sampai");
  M.agents[0].status = "blocked"; M.st = { state: "blocked", kind: "question", msg: "answer: Pilih warna" }; M.screens.t1 = DUA_SOAL; await tick(); e.since.get("t1").at -= 11000; await tick();
  n = news().at(-1); ok(/nunggu kamu/.test(n.t) && n.k && n.o.length >= 2 && n.o.some((o) => o[2] === 1), `pertanyaan bawa pilihannya: ${json(n)}`);
  m = cmd({ c: "pilih", i: "t1", k: n.k, n: n.o[0][0], r: 1 }); await tick(); const count = news().length; e.since.get("t1").at -= 11000; await tick(); ok(ack(m)?.ok && news().length === count + 1, "nanya lagi setelah dijawab dari notifikasi: dikabari lagi");
  M.agents[0].status = "working"; await tick(); M.agents[0].status = "blocked"; M.st = { state: "blocked", kind: "permission", msg: "approve Bash: rm -rf build" }; M.screens.t1 = PALSU; await tick(); e.since.get("t1").at -= 11000; await tick();
  n = news().at(-1); ok(/Minta izin/.test(n.b) && !n.k && !n.o, `izin gak pernah bisa dari notifikasi: ${json(n)}`);
}

// ===== kabar panjang gak bikin papannya macet =====
{
  const e = new KanbanEngine(), out = [];
  e.hp = { publish: async (o) => { out.push(o); return true; }, sentToday: () => 0 };
  e.templates = async () => []; e.otherAgents = async () => []; e.state = async () => null;
  e.news = Array.from({ length: 5 }, (_, i) => ({ t: `Luna ${i} nunggu kamu`, b: "é".repeat(300), l: "warning", s: `t${i}`, k: "0".repeat(16), o: [[1, "x".repeat(300)], [2, "y".repeat(300)]] }));
  for (let i = 0; i < 6 && e.news.length; i++) await e.sendHp([task({ asking: true, result: "é".repeat(2000), resultAt: 5, column: "doing" })], { mode: "away" }, now + i, [], M.spaces);
  ok(!e.news.length && out.every((o) => sizeOf(o) <= MAX_PLAIN) && out.flatMap((o) => o.n ?? []).map((n) => n.s).join() === "t0,t1,t2,t3,t4", `semua kabar sampai, urut, dan muat: ${json(out.map((o) => [sizeOf(o), o.n?.length]))}`);
}

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
