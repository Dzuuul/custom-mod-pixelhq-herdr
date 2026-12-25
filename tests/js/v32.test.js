// Tes fitur 3.2: kanban di aplikasi HP (tombol per kartu, task baru, detail, kuota, staf). Jalankan: sh tests/run-js.sh
import GLib from "gi://GLib";
import { M, reset, ntfyPost } from "./mock.js";
import { KanbanEngine, RUNTIME, mergeInto } from "./kanban.js";
import { newCode, parseCode, channel, seal, open, snapshot, parseCommand, detailOf, actionsOf, stampOf, usageOf, crewOf, spaceNames, spaceNamed } from "./hp.js";

const FILE = "/cfg/pixel-hq-kanban.json", USAGE = "/home/.local/state/pixel-hq/claude-usage.json";
let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else { failed++; print(`GAGAL: ${msg}`); } };
const json = JSON.stringify;
const file = () => JSON.parse(M.files.get(FILE)), board = () => file().tasks, get = (id) => board().find((t) => t.id === id);
const put = (tasks, more = {}) => M.files.set(FILE, json({ tasks, ...more }));
const task = (o) => ({ id: "kabc1234", title: "Bikin tes", space: "s1", spaceName: "S1", column: "doing", created: 1, order: 1, ...o });
const flush = async () => { for (let i = 0; i < 80; i++) await null; };
const now = Date.now();

// ===== daftar hasil kerja yang dibuang waktu diulang sama dengan dialog kanban =====
{
  const src = new TextDecoder().decode(GLib.file_get_contents(ARGV[0])[1]), a = src.indexOf("const RUNTIME = ["), b = src.indexOf("];", a);
  ok(json(new Function(`${src.slice(a, b + 2)}\nreturn RUNTIME;`)()) === json(RUNTIME), "RUNTIME di kanban.js sama dengan company-kanban/main.js");
}

// ===== tombol yang boleh =====
{
  const wt = { column: "done", finishedAt: now, wtPath: "/w", wtBranch: "phq/a", wtBase: "main" };
  for (const [o, want, why] of [
    [{ column: "todo" }, "kerjakan,hapus", "antrean"], [{ column: "todo", plan: [{}] }, "hapus", "rencana diperiksa di komputer"], [{ column: "todo", splitWanted: true }, "hapus", "lagi dipecah"],
    [{ sentAt: 5 }, "", "lagi jalan"], [{ failed: "x", failedAt: 3 }, "ulang", "gagal"], [{ column: "done", finishedAt: 3 }, "", "kelar tanpa worktree"],
    [wt, "gabung,pr", "kelar di worktree"], [{ ...wt, prUrl: "https://x" }, "gabung", "PR udah ada"], [{ ...wt, wtBase: null }, "gabung", "tanpa branch asal"],
    [{ ...wt, merged: "main" }, "", "udah digabung"], [{ ...wt, merging: true }, "", "lagi digabung"], [{ ...wt, dropWanted: 0 }, "", "worktree lagi dibuang"], [{ ...wt, prBusy: true }, "", "lagi dibuatkan PR"],
    [{ ...wt, duel: { g: 1 } }, "", "adu belum dipilih"], [{ ...wt, duel: { g: 1 }, duelWon: true }, "gabung,pr", "pemenang adu"], [{ ...wt, duelLost: true }, "", "kalah adu"],
  ]) ok(actionsOf(task(o)).join() === want, `${why}: ${actionsOf(task(o)).join()}`);
  const card = snapshot([task(wt)], { now }).b[0];
  ok(card.o === "gp" && card.k === now && stampOf(task({ column: "todo", created: 9 })) === 9, `huruf tombol dan penanda di kartu: ${json(card)}`);
  ok(snapshot([task({ ...wt, mergeErr: true, note: "Belum digabung: bentrok" })], { now }).b[0].e.includes("bentrok") && snapshot([task({ ...wt, merging: true, note: "Menggabungkan…" })], { now }).b[0].r === "Menggabungkan…", "gagal gabung dan lagi digabung kelihatan");
}

// ===== detail, space, kuota, staf =====
{
  const big = task({ column: "done", sentAt: now - 60000, finishedAt: now, detail: "é🚀 ".repeat(900), result: "hasil 🚀 ".repeat(900), reviewLog: "temuan ".repeat(900), impact: { n: 2, uses: 5, text: "f() dipakai di a.js\n".repeat(90) }, diff: { files: 3, add: 10, del: 2, fresh: 0 }, cost: 2.736, tokens: 34000, ranModel: "opus", wtBranch: "phq/a", wtBase: "main", prUrl: "https://github.com/a/b/pull/1" });
  const m = detailOf(big, "r1", now);
  ok(seal(channel(new Uint8Array(16), "pc"), json(m)).length <= 4096, "detail panjang muat di satu pesan");
  ok(m.v === 2 && m.id === "r1" && m.d.c === 2.74 && json(m.d.g) === "[3,10,2]" && json(m.d.u) === "[2,5]" && json(m.d.b) === '["phq/a","main",0]' && m.d.s === 60000 && m.d.r.length > 200, "isi detail");
  ok(!detailOf(task({ prUrl: "javascript:alert(1)" }), "r", now).d.w && !("n" in detailOf(task({ impact: { n: 0, uses: 0, text: "" } }), "r", now).d), "alamat PR aneh dan dampak kosong gak ikut");
  const sps = [{ id: "a", name: "Toko" }, { id: "b", name: "Nama yang panjang banget sampai lebih dari empat puluh huruf" }, { id: "c", name: "Toko" }];
  ok(spaceNames(sps).length === 2 && spaceNames(sps).every((n) => spaceNamed(sps, n)) && spaceNamed(sps, spaceNames(sps)[1]).id === "b", "nama space bolak-balik, walau dipotong");
  ok(json(usageOf({ session: { used: 72.6, resets: now / 1000 + 60 }, week: { used: 9, resets: 5 } }, now)).startsWith("[[73,") && usageOf({ week: { used: 9, resets: 5 } }, now) === null, "kuota yang udah reset gak ditampilkan");
  const crew = crewOf([["Santai", "idle"], ["Kerja", "working"], ["Nanya", "blocked"], ...Array.from({ length: 9 }, (_, i) => [`x${i}`, "idle"])].map(([name, status]) => ({ name, program: "Claude", status, since: 5000, addr: `t-${name}`, space: "S1" })));
  ok(crew.length === 8 && crew[0][0] === "Nanya" && json(crew[1]) === '["Kerja","claude","working",5,"t-Kerja","S1"]', "staf yang sibuk duluan");
}

// ===== perintah =====
{
  const p = (o) => parseCommand(json({ v: 1, id: "a-1", a: now, ...o }));
  ok(json(p({ c: "baru", x: " Judul\nbaru\u001b ", d: "isi\nlagi", p: "S1", m: "opus", f: "kr" })) === json({ id: "a-1", c: "baru", a: now, x: "Judul baru", d: "isi\nlagi", p: "S1", m: "opus", run: true, review: true, worktree: false }), "task baru");
  ok([{ c: "baru", x: " ", p: "S1" }, { c: "baru", x: "a" }, { c: "baru", x: "a", p: "S1", a: "x" }, { c: "gabung", i: "x" }, { c: "gabung", i: "x", k: 1, a: null }, { c: "lihat" }, { c: "buang", i: "x", k: 1 }].every((o) => p(o) === null), "yang kurang lengkap atau gak dikenal ditolak");
  ok(p({ c: "stop", i: "x", k: 1, a: undefined }).c === "stop" && p({ c: "lihat", i: "x" }).c === "lihat", "perintah dari aplikasi 3.0 tetap diterima");
}

// ===== hapus waktu papannya barusan ditulis dialog =====
{
  const m = mergeInto({ tasks: [task({ id: "a", column: "todo" }), task({ id: "b", column: "doing" }), task({ id: "c", column: "todo" })] }, [], [], null, ["a", "b"]);
  ok(m.tasks.map((t) => t.id).join() === "b,c", "yang dihapus hilang, yang keburu dijalankan dibiarkan");
}

// ===== ujung ke ujung =====
{
  reset(); M.ntfy = []; M.fetches = []; M.sockets = []; M.fetchStatus = 200;
  const code = newCode(), { master } = parseCode(code), pc = channel(master, "pc"), hp = channel(master, "hp");
  M.shared["pixel-hq.hp"] = { code, mode: "away" };
  M.files.set(USAGE, json({ session: { used: 41, resets: Math.floor(now / 1000) + 3600 }, week: { used: 60, resets: Math.floor(now / 1000) + 7200 } }));
  M.agents = [{ address: "t1", pane: "p1", space: "s2", status: "working", tab_name: "Luna", program: { key: "claude", name: "Claude Code" } }]; // sibuk: task baru nunggu, gak langsung terkirim
  const wt = { column: "done", finishedAt: now, sentAt: 5, logged: true, impact: { n: 0 }, wtPath: "/w/a", wtBranch: "phq/a", wtBase: "main", wtRepo: "/r" };
  put([task({ id: "q1", column: "todo", created: 11 }), task({ id: "q2", column: "todo", created: 12, after: "q3", afterTitle: "x", carry: true }), task({ id: "q3", column: "todo", created: 13 }),
    task({ id: "g1", failed: "Staf ilang", failedAt: 21, sentAt: 5, cost: 3, wtPath: "/w/z", prevModel: "opus" }), task({ id: "m1", ...wt })]);
  const e = new KanbanEngine(), phone = () => M.fetches.map(([u, o]) => (u.endsWith(pc.topic) ? JSON.parse(open(pc, o.body)) : null)).filter(Boolean);
  let n = 0;
  const raw = (o) => ntfyPost(hp.topic, seal(hp, json(o)));
  const cmd = (o) => { const m = { v: 1, id: `c${++n}`, a: Date.now(), ...o }; raw(m); return m; };
  const tick = async () => { await flush(); await e.tick(); await flush(); };
  const last = () => phone().filter((x) => x.r).at(-1).r;
  await tick();
  const first = phone()[0];
  ok(json(first.z) === '["S1","Api"]' && first.u[0][0] === 41 && first.f[0][0] === "Luna" && first.f[0][2] === "working", `space, kuota, dan staf ikut papan: ${json([first.z, first.u, first.f])}`);

  // staf berganti keadaan: gak menghabiskan jatah pesan kalau aplikasinya gak lagi dibuka
  const count = phone().length;
  M.agents[0].status = "done"; e.hpAt = 0; await tick();
  ok(phone().length === count, "staf berganti keadaan, HP gak dibuka: gak ngirim");
  cmd({ c: "sync" }); await tick(); M.agents[0].status = "working"; e.hpAt = Date.now() - 31000; await tick();
  ok(phone().length === count + 2 && phone().at(-1).f[0][2] === "working", "aplikasinya lagi dibuka: strip stafnya ikut");

  // widget di layar utama: staf yang berganti keadaan dikabari paling sering 10 menit sekali
  cmd({ c: "sync", w: 1 }); await tick(); const w0 = phone().length;
  e.hpSeen = 0; M.agents[0].status = "blocked"; e.hpAt = Date.now() - 300000; await tick(); const early = phone().length;
  e.hpAt = Date.now() - 601000; await tick();
  ok(early === w0 && phone().length === w0 + 1 && phone().at(-1).f[0][2] === "blocked", "ada widget: staf dikabari tiap 10 menit");
  cmd({ c: "sync", w: 0 }); await tick(); ok(!M.shared["pixel-hq.hp-widget"], "widgetnya dibuang");
  M.agents[0].status = "working"; await tick();

  cmd({ c: "lihat", i: "m1" }); await tick();
  ok(phone().some((x) => x.v === 2 && x.id === `c${n}` && x.d.i === "m1"), "detail dikirim");

  cmd({ c: "kerjakan", i: "q1", k: 99 }); await tick();
  ok(get("q1").column === "todo" && last()[0].ok === false, "KERJAKAN buat kartu yang udah berubah ditolak");
  const go = cmd({ c: "kerjakan", i: "q1", k: 11 }); await tick();
  ok(get("q1").column === "doing" && last()[0].ok === true, "KERJAKAN dari HP");
  put(board().map((t) => (t.id === "q1" ? task({ id: "q1", column: "todo", created: 11 }) : t)), { imported: file().imported });
  raw(go); await tick();
  ok(get("q1").column === "todo", "perintah yang sama dikirim ulang orang lain: gak jalan dua kali");
  cmd({ c: "kerjakan", i: "q1", k: 11, a: Date.now() - 2 * 86400000 }); await tick();
  ok(get("q1").column === "todo" && last()[0].ok === false, "perintah basi ditolak");
  cmd({ c: "gabung", i: "q1", k: 11 }); await tick();
  ok(!get("q1").mergeWanted && last()[0].ok === false, "GABUNG buat kartu yang gak bisa digabung ditolak");

  cmd({ c: "hapus", i: "q3", k: 13 }); await tick();
  ok(!get("q3") && !("after" in get("q2")) && !("carry" in get("q2")), "HAPUS: task-nya hilang, yang nunggu dia dilepas");
  cmd({ c: "hapus", i: "g1", k: 21 }); await tick(); ok(Boolean(get("g1")), "HAPUS cuma buat Antrean");
  cmd({ c: "ulang", i: "g1", k: 21 }); await tick();
  ok(!get("g1").failed && get("g1").column === "doing" && get("g1").cost === undefined && get("g1").wtPath === "/w/z" && !("prevModel" in get("g1")), "ULANGI: hasil lama dibuang, worktree-nya dipakai lagi");

  cmd({ c: "pr", i: "m1", k: now }); cmd({ c: "gabung", i: "m1", k: now }); await flush();
  await e.tick(); await flush();
  const m1 = get("m1");
  ok((m1.prWanted || m1.prBusy || m1.mergeErr || m1.prUrl) && !m1.mergeWanted && !m1.merging, `BUAT PR jalan, GABUNG sesudahnya ditolak: ${m1.note}`);
  put([task({ id: "m2", ...wt })], { imported: file().imported }); cmd({ c: "gabung", i: "m2", k: now }); await tick();
  ok(get("m2").mergeWanted || get("m2").merging || get("m2").mergeErr, `GABUNG dari HP diambil mesin: ${get("m2").note}`);

  const baru = cmd({ c: "baru", x: "Dari jalan", d: "isi", p: "Api", m: "sonnet", f: "rw" }); await tick();
  const b = get(baru.id);
  ok(b?.column === "todo" && b.space === "s2" && b.detail === "isi" && b.model === "sonnet" && b.review && b.worktree && b.source === "hp" && b.note === "Ditambah dari HP" && last()[0].ok, `task baru: ${json(b)}`);
  raw(baru); await tick(); ok(board().filter((t) => t.title === "Dari jalan").length === 1, "task yang sama gak dibuat dua kali");
  const run = cmd({ c: "baru", x: "Langsung", p: "S1", m: "ngawur", f: "k" }); await tick();
  ok(get(run.id).column === "doing" && !get(run.id).model && !get(run.id).sentAt, "langsung dikerjakan: disimpan dulu, baru dikirim di putaran berikutnya");
  cmd({ c: "baru", x: "Nyasar", p: "Gak ada" }); await tick();
  ok(!board().some((t) => t.title === "Nyasar") && last()[0].ok === false, "space yang udah gak ada: ditolak, gak nyasar ke space lain");
}

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
