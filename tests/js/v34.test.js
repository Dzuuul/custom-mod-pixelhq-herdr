// Tes fitur 3.4: hentikan agent mana pun, dan lihat perubahan kode dari HP (git sungguhan di folder sementara). Jalankan: sh tests/run-js.sh
import GLib from "gi://GLib";
import { M, reset, ntfyPost } from "./mock.js";
import { KanbanEngine } from "./kanban.js";
import { gitStart, diffFiles, diffOf } from "./kanban-git.js";
import { newCode, parseCode, channel, seal, open, parseCommand, detailOf, filesOf, pieceOf, sizeOf, MAX_PLAIN } from "./hp.js";

const FILE = "/cfg/pixel-hq-kanban.json", json = JSON.stringify, now = Date.now();
let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else { failed++; print(`GAGAL: ${msg}`); } };
const flush = async () => { for (let i = 0; i < 400; i++) await null; };
const real = (cmd, args, o = {}) => {
  let env = GLib.get_environ();
  for (const [k, v] of [["GIT_CONFIG_GLOBAL", "/dev/null"], ["GIT_CONFIG_NOSYSTEM", "1"], ["LC_ALL", "C"]]) env = GLib.environ_setenv(env, k, v, true);
  const [, out, err, status] = GLib.spawn_sync(o.cwd ?? null, [cmd, ...args], env, GLib.SpawnFlags.SEARCH_PATH, null), text = (b) => new TextDecoder().decode(b);
  let code = 0;
  try { GLib.spawn_check_wait_status(status); } catch (e) { code = e.code || 1; }
  return { code, stdout: text(out), stderr: text(err) };
};
const TMP = GLib.dir_make_tmp("phq-v34-XXXXXX");
const sh = (script) => { const r = real("sh", ["-c", script], { cwd: TMP }); if (r.code) throw new Error(`${script}: ${r.stderr}`); return r.stdout.trim(); };

try {
  reset(); M.onExec = real;
  sh("git init -q -b main && git config user.email a@b.c && git config user.name tes && printf 'satu\\ndua\\ntiga\\n' > a.txt && echo x > 'nama é [1].txt' && echo hapus > h.txt && echo rahasia > .env && echo .env > .gitignore && git add . && git commit -qm awal");
  const g = await gitStart(TMP, null);
  ok(json(await diffFiles(g)) === "[]", "belum ada perubahan");
  sh("printf 'satu\\nDUA\\ntiga\\n' > a.txt; echo y >> 'nama é [1].txt'; rm h.txt; printf 'baru 1\\nbaru 2\\n' > 'b c.js'; printf '\\000\\001' > gambar.bin; git add gambar.bin");
  const l = await diffFiles(g), of = (p) => l.find((x) => x.path === p);
  ok(l.length === 5 && of("a.txt").add === 1 && of("a.txt").del === 1 && of("h.txt").del === 1 && of("b c.js").fresh && of("nama é [1].txt")?.add === 1, `daftar file: ${json(l)}`);
  ok(await diffOf(g, "a.txt") === "@@ -1,3 +1,3 @@\n satu\n-dua\n+DUA\n tiga", `isi diff: ${json(await diffOf(g, "a.txt"))}`);
  ok((await diffOf(g, "nama é [1].txt")).endsWith("+y") && (await diffOf(g, "b c.js")).endsWith("+baru 1\n+baru 2") && /^new file mode \d+\nBinary files/.test(await diffOf(g, "gambar.bin")), "nama aneh, file baru, dan biner");
  ok(await diffOf(g, ".env") === null && await diffOf(g, "../../etc/passwd") === null && await diffOf(g, "/etc/passwd") === null && await diffFiles({ top: "/gak/ada", base: "x" }) === null, "cuma file yang berubah yang bisa dibaca");
  sh("git add -A && git commit -qm kerjaan"); const tip = sh("git rev-parse HEAD"); sh("echo lain > lain.txt; echo z >> a.txt");
  ok((await diffFiles({ ...g, tip })).length === 5 && !(await diffOf({ ...g, tip }, "a.txt")).includes("+z"), "udah digabung: cuma sampai commit task-nya");

  // potongan buat satu pesan
  const text = Array.from({ length: 900 }, (_, i) => `+baris ${i} é🚀 "kutip"\t`).join("\n") + "\n+" + "x".repeat(9000);
  let from = 0, all = [], n = 0;
  do { const p = pieceOf("k1", "a.txt", text, from, "0123456789abc", now); ok(sizeOf(p) <= MAX_PLAIN && p.d.o === from, `potongan ${n} muat: ${sizeOf(p)}`); all.push(p.d.t); from = p.d.n; } while (from && ++n < 40);
  ok(all.join("\n").split("\n").length === 901 && all.join("\n").includes("baris 899 é🚀") && !from, `potongannya nyambung sampai habis: ${n + 1} pesan`);
  const many = filesOf("k1", Array.from({ length: 300 }, (_, i) => ({ path: `src/folder/panjang/file-${i}.js`, add: i, del: 1 })), "0123456789abc", now);
  ok(sizeOf(many) <= MAX_PLAIN && many.d.m > 0 && many.d.l.length + many.d.m === 300, "daftar yang kepanjangan dihitung sisanya");
  ok(detailOf({ id: "a", git: g, column: "done" }, "r", now).d.y === 1 && !("y" in detailOf({ id: "a", column: "done" }, "r", now).d), "tombolnya cuma kalau ada yang bisa dilihat");
  const p = (o) => parseCommand(json({ v: 1, id: "a-1", ...o }));
  ok(p({ c: "henti", i: "t1", a: now })?.a === now && !p({ c: "henti", i: "t1" }) && json(p({ c: "diff", i: "k", x: "a b", n: -3 })) === '{"id":"a-1","c":"diff","i":"k","x":"a b","n":0}' && !("x" in p({ c: "diff", i: "k" })) && !p({ c: "diff" }), "perintah baru");

  // ujung ke ujung
  M.ntfy = []; M.fetches = []; M.sockets = []; M.fetchStatus = 200; M.windowActive = false;
  const code = newCode(), { master } = parseCode(code), pc = channel(master, "pc"), hp = channel(master, "hp"), claude = { key: "claude", name: "Claude Code" };
  M.shared["pixel-hq.hp"] = { code, mode: "away" };
  M.agents = [{ address: "t1", pane: "p1", space: "s1", status: "working", tab_name: "Luna", app: "claude-code", program: claude }, { address: "t2", pane: "p2", space: "s1", status: "working", tab_name: "Oreo", app: "claude-code", program: claude }];
  M.files.set(FILE, json({ tasks: [{ id: "k1", title: "Kartu", space: "s1", spaceName: "S1", column: "doing", created: 1, order: 1, startedAt: 1, sentAt: now, agent: "t2", git: g }, { id: "k2", title: "Tanpa git", space: "s1", spaceName: "S1", column: "todo", created: 2, order: 2 }] }));
  const e = new KanbanEngine(), phone = () => M.fetches.map(([u, o]) => (u.endsWith(pc.topic) ? JSON.parse(open(pc, o.body)) : null)).filter(Boolean);
  let id = 0;
  const raw = (o) => ntfyPost(hp.topic, seal(hp, json(o))), cmd = (o) => { const m = { v: 1, id: `e${++id}`, a: Date.now(), ...o }; raw(m); return m; };
  const tick = async () => { await flush(); await e.tick(); await flush(); await e.tick(); await flush(); };
  const ack = (m) => phone().flatMap((x) => x.r ?? []).find((x) => x.id === m.id), reply = (m) => phone().find((x) => x.v === 3 && x.id === m.id)?.d;
  const stops = () => M.calls.filter((a) => a[0] === "interrupt").map((a) => a[1]).join();
  await tick();
  let m = cmd({ c: "henti", i: "t1", a: Date.now() - 700000 }); await tick(); ok(ack(m)?.ok === false && !stops(), "perintah berhenti yang telat gak dijalankan");
  m = cmd({ c: "henti", i: "t1" }); await tick(); ok(ack(m)?.ok && stops() === "t1", `agent di luar kanban dihentikan: ${json(ack(m))}`);
  raw(m); await tick(); ok(stops() === "t1", "dikirim ulang orang lain: gak ditekan dua kali");
  e.since.get("t1").at -= 90000; M.agents[0].status = "idle"; await tick(); e.since.get("t1").at -= 20000; await tick(); ok(!phone().some((x) => x.n?.some((q) => /selesai/.test(q.t))), "yang kamu hentikan sendiri gak dikabari selesai");
  m = cmd({ c: "henti", i: "t1" }); await tick(); ok(ack(m)?.ok === false && stops() === "t1", "udah berhenti: tombolnya gak ditekan");
  M.onHc = (a) => { M.hcCode = a[0] === "interrupt" ? 1 : 0; }; M.agents[0].status = "working"; m = cmd({ c: "henti", i: "t1" }); await tick(); ok(ack(m)?.ok === false && /belum kelihatan/.test(ack(m).m), "gak ngaku berhasil kalau belum berhenti"); M.onHc = null; M.hcCode = 0; M.calls = [];
  m = cmd({ c: "henti", i: "t2" }); await tick(); const k1 = JSON.parse(M.files.get(FILE)).tasks[0]; ok(ack(m)?.ok && stops() === "t2" && k1.stopped, `agent kartu kanban: kartunya ikut dihentikan: ${k1.note}`);

  m = cmd({ c: "diff", i: "k1" }); await tick(); let d = reply(m); ok(d?.i === "k1" && d.l.some((x) => x[0] === "a.txt") && d.m === 0, `daftar file di HP: ${json(d)}`);
  m = cmd({ c: "diff", i: "k1", x: "a.txt" }); await tick(); d = reply(m); ok(d?.f === "a.txt" && d.t.includes("+DUA") && d.n === 0, "isi satu file di HP");
  m = cmd({ c: "diff", i: "k1", x: "/etc/passwd" }); await tick(); ok(!reply(m) && ack(m)?.ok === false, "file di luar perubahan ditolak");
  m = cmd({ c: "diff", i: "k2" }); await tick(); ok(ack(m)?.ok === false, "task tanpa repo git");
} finally { real("rm", ["-rf", TMP]); }

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
