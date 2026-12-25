// Tes fitur 3.0: aplikasi HP (enkripsi, papan, perintah), PECAH, SISA KUOTA, BUAT PR, BUANG, level dan piala,
// dan agent di worktree WSL. Jalankan: sh tests/run-js.sh
import GLib from "gi://GLib";
import { M, reset, ntfyPost } from "./mock.js";
import { KanbanEngine, importInbox, historyEntry, addHistory, spareWait, wslArgv } from "./kanban.js";
import { codeOf, newCode, parseCode, channel, seal, open, hmac, snapshot, parseCommand, sha256, HpLink, HP_SERVER } from "./hp.js";
import { parsePlan, planPrompt, planCommand } from "./kanban-plan.js";
import { reviewCommand } from "./kanban-review.js";
import { makeWorktree, discardWorktree, openPr, prState, remoteWeb, newPrUrl, firstRepo } from "./kanban-git.js";
import { snapshot as gitSnap, clashes, newClashes } from "./crew.js";
import { xpOf, levelOf, addScore, levelsOf } from "./level.js";

const FILE = "/cfg/pixel-hq-kanban.json", HIST = "/cfg/pixel-hq-kanban-history.json", LAST = (a) => `/home/.local/state/pixel-hq/last/${a}.json`, USAGE = "/home/.local/state/pixel-hq/claude-usage.json";
let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else { failed++; print(`GAGAL: ${msg}`); } };
const board = () => JSON.parse(M.files.get(FILE)).tasks;
const put = (tasks) => M.files.set(FILE, JSON.stringify({ tasks }, null, 2));
const sends = (addr) => M.calls.filter((c) => c[0] === "send" && c[1] === addr).map((c) => c[2]);
const task = (o) => ({ id: "kabc1234", title: "Bikin tes", space: "s1", spaceName: "S1", column: "doing", created: 1, order: 1, startedAt: 1, ...o });
const claude = (o = {}) => ({ address: "t1", pane: "p1", space: "s1", status: "idle", app: "claude-code", program: { key: "claude", name: "Claude Code" }, ...o });
const nowS = () => Math.floor(Date.now() / 1000);
const flush = async () => { for (let i = 0; i < 80; i++) await null; };
const hexOf = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const json = JSON.stringify;

const real = (cmd, args, o = {}) => {
  let env = GLib.get_environ();
  for (const [k, v] of [["GIT_CONFIG_GLOBAL", "/dev/null"], ["GIT_CONFIG_NOSYSTEM", "1"], ["LC_ALL", "C"], ...(M.path ? [["PATH", M.path]] : [])]) env = GLib.environ_setenv(env, k, v, true);
  let r;
  try { r = GLib.spawn_sync(o.cwd ?? null, [cmd, ...args], env, GLib.SpawnFlags.SEARCH_PATH_FROM_ENVP, null); } catch (e) { return { code: -1, stdout: "", stderr: e.message }; }
  const [, out, err, status] = r, text = (b) => new TextDecoder().decode(b);
  let code = 0;
  try { GLib.spawn_check_wait_status(status); } catch (e) { code = e.code || 1; }
  return { code, stdout: text(out), stderr: text(err) };
};
const TMP = GLib.dir_make_tmp("phq-v30-XXXXXX");
const sh = (cwd, script) => { const r = real("sh", ["-c", script], { cwd }); if (r.code) throw new Error(`${script}: ${r.stderr}`); return r.stdout.trim(); };
const newRepo = (nama) => {
  const dir = `${TMP}/${nama}/repo`;
  sh(TMP, `mkdir -p '${dir}'`);
  sh(dir, "git init -q -b main && git config user.email a@b.c && git config user.name tes && printf 'satu\\ndua\\n' > a.txt && git add . && git commit -qm awal");
  return dir;
};
const wtTask = async (repo, o = {}) => {
  const t = task({ column: "done", title: "Fitur baru", agent: "t1", sentAt: 5, finishedAt: 9, logged: true, ...o }), w = await makeWorktree(repo, t, null);
  return Object.assign(t, { wtPath: w.path, wtBranch: w.branch, wtRepo: w.repo, wtBase: w.base });
};

try {
// ===== Aplikasi HP: enkripsi =====
{
  ok([0, 1, 55, 56, 63, 64, 65, 119, 120, 128, 3000].every((n) => { const x = Uint8Array.from({ length: n }, (_, i) => i * 7); return hexOf(sha256(x)) === GLib.compute_checksum_for_bytes(GLib.ChecksumType.SHA256, new GLib.Bytes(x)); }), "SHA-256 sama dengan GLib di semua batas blok");
  // RFC 4231, kasus 2 dan 6 (kunci lebih panjang dari satu blok)
  const b = (s) => Buffer.from(s, "utf8");
  ok(hexOf(hmac(b("Jefe"), b("what do ya want for nothing?"))) === "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843", "HMAC-SHA256: RFC 4231 kasus 2");
  ok(hexOf(hmac(new Uint8Array(131).fill(0xaa), b("Test Using Larger Than Block-Size Key - Hash Key First"))) === "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54", "HMAC-SHA256: RFC 4231 kasus 6");
  const master = Uint8Array.from({ length: 16 }, (_, i) => i * 17), code = codeOf(master), p = parseCode(code);
  ok(/^(?:[0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{4}$/.test(code) && hexOf(p.master) === hexOf(master) && p.server === HP_SERVER, `kode hubung bolak-balik: ${code}`);
  ok(hexOf(parseCode(` ${code.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l")} `).master) === hexOf(master), "kode: huruf kecil, spasi, O/0 dan l/1 dimaklumi");
  const typo = code.replace(/.$/, (c) => (c === "A" ? "B" : "A"));
  ok(parseCode(typo) === null && parseCode(code.slice(0, -1)) === null && parseCode("") === null, "kode salah ketik ketahuan");
  ok(parseCode(`${code}@http://10.0.2.2:8099`).server === "http://10.0.2.2:8099" && parseCode(`${code}@javascript:x`) === null && parseCode(`${code}@https://a/b?c`) === null, "server ntfy sendiri");
  ok(newCode() !== newCode(), "kode baru selalu beda");
  // contoh tetap di android/test/contoh.txt, dibandingkan juga dengan Crypt.java (android/tes.sh)
  const pc = channel(master, "pc"), hp = channel(master, "hp"), nonce = Uint8Array.from({ length: 16 }, (_, i) => 255 - i);
  const want = new TextDecoder().decode(GLib.file_get_contents(ARGV[0].replace("mods/company-kanban/main.js", "android/test/contoh.txt"))[1]).trim();
  ok(`${code} ${pc.topic} ${hp.topic} ${seal(pc, "halo é 🚀 " + "x".repeat(60), nonce)}` === want.split(" ").slice(0, 4).join(" "), "sama dengan contoh yang dipakai aplikasi Android");
  const s = seal(pc, "halo é 🚀");
  ok(open(pc, s) === "halo é 🚀" && seal(pc, "halo é 🚀") !== s, "segel bolak-balik, nonce selalu baru");
  ok(open(hp, s) === null, "pesan dari komputer gak bisa dipantulkan sebagai perintah HP");
  const raw = Buffer.from(s, "base64");
  ok([0, 16, raw.length - 1].every((i) => { const x = Uint8Array.from(raw); x[i] ^= 1; return open(pc, GLib.base64_encode(x)) === null; }), "pesan yang diubah ditolak");
  ok(["", "abc", "triggered", "!!!!", null, "A".repeat(9000)].every((x) => open(pc, x) === null), "sampah di topik diabaikan");
}

// ===== Aplikasi HP: papan =====
{
  const now = Date.now(), long = "Penjelasan panjang é🚀. ".repeat(200) + "Mau pakai A atau B?";
  const many = Array.from({ length: 60 }, (_, i) => task({ id: `d${i}`, title: `Task ${i} ${"judul ".repeat(30)}`, column: i % 2 ? "done" : "todo", finishedAt: now - i * 1000, result: "hasil ".repeat(100), order: i }));
  const ask = task({ id: "tanya", sentAt: 5, asking: true, result: long, resultAt: 77, choices: ["A", "B"], agentName: "Luna" });
  const s = snapshot([...many, ask, task({ id: "jadwal", column: "todo", repeat: "harian" })], { now, loud: new Set(["tanya:77"]) });
  ok(seal(channel(new Uint8Array(16), "pc"), json(s)).length <= 4096, "muat di satu pesan ntfy");
  ok(s.b[0].i === "tanya" && s.b[0].k === 77 && s.b[0].l === 1 && json(s.b[0].c) === '["A","B"]' && s.b[0].q.endsWith("A atau B?") && s.b[0].a === "Luna", "yang nanya paling atas, akhir pertanyaannya utuh");
  ok(s.m + s.b.length === 61 && !s.b.some((c) => c.i === "jadwal"), "sisanya dihitung, jadwal gak ikut");
  const asks = Array.from({ length: 12 }, (_, i) => ({ ...ask, id: `q${i}`, choices: ["x".repeat(290), "y".repeat(290)] }));
  ok(seal(channel(new Uint8Array(16), "pc"), json(snapshot(asks, { now }))).length <= 4096, "banyak pertanyaan panjang tetap muat");
  ok(snapshot([task({ failed: "Staf ilang", failedAt: 3 })], { now }).b[0].e === "Staf ilang" && snapshot([task({ column: "done", finishedAt: now - 2 * 86400000 })], { now }).b.length === 0, "alasan gagal ikut, yang kelar dari kemarin lusa gak");
  ok(parseCommand('{"v":1,"id":"a1","c":"jawab","i":"x","k":7,"x":" ya\\u001b[31m\\nlanjut "}').x === "ya[31m\nlanjut", "escape sequence di jawaban dibuang");
  ok([null, "x", '{"v":2,"id":"a","c":"sync"}', '{"v":1,"id":"a","c":"rm","i":"x","k":1}', '{"v":1,"id":"a","c":"jawab","i":"x","k":1,"x":" "}', '{"v":1,"id":"a","c":"stop","i":"x"}'].every((x) => parseCommand(x) === null), "perintah aneh ditolak");
}

// ===== Aplikasi HP: kode dari 3.0.0 di Herdr Windows 0.1.21 (huruf pemeriksa dari data kosong) diganti sendiri =====
{
  const good = codeOf(new Uint8Array(16).fill(7)), own = `${good}@http://10.0.2.2:8099`;
  for (const [was, kept] of [["0000-0000-0000-0000-0000-0000-003G", false], ["baru", false], [good, true], [own, true]]) {
    reset(); M.ntfy = []; M.fetches = []; M.sockets = [];
    M.shared["pixel-hq.hp"] = { code: was, mode: "always" };
    put([]);
    await new KanbanEngine().tick();
    const now = M.shared["pixel-hq.hp"];
    ok(parseCode(now.code) !== null && (now.code === was) === kept && now.mode === "always", `kode ${was}: ${kept ? "dibiarkan" : "diganti yang benar"}`);
  }
}

// ===== Aplikasi HP: ujung ke ujung lewat mesin =====
{
  reset(); M.ntfy = []; M.fetches = []; M.sockets = []; M.fetchStatus = 200;
  const code = newCode(), { master } = parseCode(code), pc = channel(master, "pc"), hp = channel(master, "hp");
  M.shared["pixel-hq.hp"] = { code, mode: "away" };
  M.agents = [claude()];
  const sent = Date.now() - 60000;
  put([task({ agent: "t1", agentName: "Luna", sentAt: sent, asking: true, askingSince: Date.now(), result: "Mau pakai A atau B?", resultAt: 77, choices: ["A", "B"] })]);
  const e = new KanbanEngine(), phone = () => M.fetches.map(([u, o]) => (u.endsWith(pc.topic) ? JSON.parse(open(pc, o.body)) : null)).filter(Boolean);
  const cmd = (o) => ntfyPost(hp.topic, seal(hp, json({ v: 1, id: `c${Math.random().toString(36).slice(2)}`, ...o })));
  const tick = async () => { await flush(); await e.tick(); await flush(); };
  await tick();
  ok(phone().length === 1 && phone()[0].b[0].s === "nanya" && phone()[0].b[0].l === 1, `pertanyaan sampai di HP: ${json(phone())}`);
  ok(!M.fetches[0][1].body.includes("Mau") && !M.fetches[0][0].includes(code.slice(0, 4)), "server ntfy gak lihat isinya");
  await tick(); ok(phone().length === 1, "gak ada yang berubah: gak ngirim lagi");

  ntfyPost(hp.topic, "bukan dari HP kamu"); ntfyPost(hp.topic, seal(pc, json({ v: 1, id: "z", c: "jawab", i: "kabc1234", k: 77, x: "jahat" })));
  cmd({ c: "jawab", i: "kabc1234", k: 76, x: "basi" });
  await tick();
  ok(sends("t1").length === 0 && phone().at(-1).r?.[0].ok === false, "pesan asing dan jawaban buat pertanyaan lama gak sampai ke terminal");
  cmd({ c: "jawab", i: "kabc1234", k: 77, x: "A aja" });
  await tick();
  ok(json(sends("t1")) === '["A aja"]' && phone().at(-1).r[0].ok === true && board()[0].answered === 77, "jawaban sampai ke terminal staf, HP dikabari");
  cmd({ c: "jawab", i: "kabc1234", k: 77, x: "A aja" });
  await tick(); ok(sends("t1").length === 1, "jawaban dobel gak dikirim dua kali");

  M.agents[0].status = "working"; await tick();
  cmd({ c: "stop", i: "kabc1234", k: 1 }); await tick();
  ok(!board()[0].failed, "STOP buat kali jalan yang lain ditolak");
  cmd({ c: "stop", i: "kabc1234", k: sent }); await tick();
  ok(board()[0].stopped && M.calls.some((c) => c[0] === "interrupt" && c[1] === "t1"), "STOP dari HP menghentikan agent");

  // KELAR dari HP, waktu jendelanya lagi dilihat: kartunya ikut, tapi HP gak bunyi
  M.windowActive = true; M.agents[0].status = "idle";
  put([task({ id: "b2", agent: "t1", sentAt: sent, asking: true, askingSince: Date.now(), result: "Ada lagi?", resultAt: 90 })]);
  cmd({ c: "sync" }); await tick();
  ok(phone().at(-1).b[0].i === "b2" && !phone().at(-1).b[0].l && !phone().at(-1).n && M.shared["pixel-hq.hp-status"].seen > 0, "jendela lagi dilihat: gak bunyi di HP");
  M.windowActive = false; await tick();
  ok(phone().at(-1).b[0].l === 1, "begitu ditinggal, pertanyaannya bunyi");
  cmd({ c: "kelar", i: "b2", k: 90 }); await tick();
  ok(board()[0].column === "done" && !board()[0].asking, "KELAR dari HP");
  await tick(); ok(phone().some((x) => x.n?.some((n) => n.t === "Task kelar")), "kabar task kelar ikut dikirim");

  // Herdr ditutup lalu dibuka: perintah yang datang selama itu diambil, yang lama gak diulang
  const before = M.calls.length, e2 = new KanbanEngine();
  e.hp.sync(null, Date.now());
  put([task({ id: "c3", agent: "t1", sentAt: sent, asking: true, askingSince: Date.now(), result: "Lanjut?", resultAt: 95 })]);
  cmd({ c: "jawab", i: "c3", k: 95, x: "lanjut" });
  await e2.tick(); await flush(); await e2.tick(); await flush();
  ok(json(M.calls.slice(before).filter((c) => c[0] === "send")) === '[["send","t1","lanjut"]]' && M.sockets[0].url.includes("since=m"), "jawaban selama Herdr tutup tetap sampai, sekali");

  M.fetchStatus = 429; const n = M.fetches.length;
  cmd({ c: "sync" }); await flush(); await e2.tick(); await flush(); await e2.tick(); await flush(); await e2.tick(); await flush();
  ok(M.fetches.length === n + 1 && M.shared["pixel-hq.hp-status"].err.includes("batas ntfy"), "kena batas ntfy: berhenti dulu, dan kelihatan di dialog");
  M.shared["pixel-hq.hp"] = null; await e2.tick();
  ok(M.sockets.length === 0, "diputuskan: sambungannya ditutup");
}
{
  // sambungan gagal dan sambungan diam: dicoba lagi dengan jeda yang makin panjang
  reset(); M.wsFail = true;
  const l = new HpLink({ get: () => null, set() {} }), t0 = Date.now(), code = newCode();
  l.sync(code, t0); await flush();
  ok(l.err === "gak nyambung" && l.retryAt >= t0 + 5000 && !l.online, "gagal nyambung dicatat");
  M.wsFail = false; l.sync(code, t0 + 1000); await flush(); ok(!l.sock, "belum waktunya: belum dicoba lagi");
  l.sync(code, Date.now() + 6000); await flush(); ok(l.sock && l.online && l.err === "", "nyambung lagi");
  const s0 = l.sock; l.sync(code, l.lastAt + 200000); ok(l.online && l.err === "" && s0.closed, "diam lama (ntfy.sh cuma kirim ping): disambung ulang tanpa kelihatan putus");
  await flush(); ok(l.sock && l.sock !== s0 && l.online && l.err === "", "sambungan barunya jalan");
  l.sock = null; l.opening = true; l.sync(code, l.lastAt + 40000); ok(!l.opening && !l.online && l.err === "server gak menjawab", "server yang gak menjawab gak ditunggu selamanya");
  l.sync("ngawur", Date.now()); ok(!l.cfg && l.err.includes("gak valid"), "kode rusak di pengaturan gak bikin error");
}

// ===== PECAH =====
{
  const out = (result, o = {}) => ({ code: 0, stdout: `.bashrc bilang hai\n${json({ type: "result", result, total_cost_usd: 0.1, ...o })}`, stderr: "" });
  const p = parsePlan(out('Ini rencananya:\n```json\n[{"title":"Satu","detail":"a","after":null},{"title":" "},{"title":"Dua","after":1},{"title":"Tiga","after":3},{"title":"Empat","after":9}]\n```'));
  ok(json(p.plan) === json([{ title: "Satu", detail: "a", after: null }, { title: "Dua", detail: "", after: 0 }, { title: "Tiga", detail: "", after: 1 }, { title: "Empat", detail: "", after: null }]) && p.cost === 0.1, `rencana: ${json(p)}`);
  ok(parsePlan(out("maaf gak bisa")).why && parsePlan(out("[]")).why && parsePlan({ code: 127, stdout: "", stderr: "claude: not found" }).why === "claude: not found", "jawaban aneh dan claude gak ada dilaporkan");
  const t = task({ title: "Tujuan $(rm)", detail: "x", git: { top: "/r", base: "abcdef1" } });
  const c = planCommand(t, "/r", "linux", null), rv = reviewCommand(t, "linux", null);
  ok(c.args[1] === rv.args[1] && c.args[4] === "" && rv.args[4] === "abcdef1" && !c.args[1].includes("rm)"), "pemanggil claude dipakai bersama; tanpa diff");
  ok(planCommand(t, "/home/x", "windows", null).cmd === "wsl.exe" && planPrompt(t).includes("Tujuan $(rm)"), "WSL dari Windows");
  let bad = ""; try { reviewCommand({ git: { top: "/r", base: "--output=x" } }, "linux", null); } catch (e) { bad = e.message; }
  ok(bad.includes("gak valid"), "titik awal diff tetap dicek");

  reset(); M.onExec = (cmd, args) => (args[1]?.includes?.("claude -p") ? out('[{"title":"Satu","detail":"d","after":null},{"title":"Dua","after":1}]') : { code: 0, stdout: "/r\n", stderr: "" });
  put([task({ column: "todo", splitWanted: true })]);
  const e = new KanbanEngine();
  await e.tick(); ok(board()[0].splitWanted && board()[0].note.startsWith("Dipecah"), "lagi dipecah");
  await flush(); await e.tick();
  ok(board()[0].plan?.length === 2 && board().length === 1 && board()[0].column === "todo" && !board()[0].splitWanted && board()[0].planCost === 0.1, "rencana ditaruh di kartu, belum jadi task");
  M.files.set(USAGE, json({ at: nowS(), session: { used: 97, resets: nowS() + 999 } }));
  put([task({ column: "todo", splitWanted: true })]); await new KanbanEngine().tick();
  ok(!board()[0].splitWanted && board()[0].planErr.includes("97%"), "usage hampir habis: gak dipecah");
}

// ===== SISA KUOTA =====
{
  const now = Date.now(), H = 3600, u = (week, inH, ses = 10) => ({ week: { used: week, resets: nowS() + inH * H }, session: { used: ses, resets: nowS() + H } });
  ok(spareWait(u(40, 10), now) === "", "20 jam terakhir dan masih longgar: jalan");
  ok(spareWait(u(40, 30), now).includes("24 jam") && spareWait(u(90, 10), now).includes("90%") && spareWait(u(40, 10, 80), now).includes("sesi 5 jam") && spareWait(null, now).includes("nunggu data") && spareWait(u(40, -1), now).includes("nunggu data"), "alasan nunggunya jelas");
  reset(); M.agents = [claude()];
  put([task({ id: "a", column: "todo", spare: true }), task({ id: "b", column: "todo", spare: true, order: 2 }), task({ id: "c", column: "todo", order: 3 })]);
  M.files.set(USAGE, json({ at: nowS(), ...u(40, 30) }));
  await new KanbanEngine().tick(); ok(board().every((t) => t.column === "todo"), "belum waktunya");
  M.files.set(USAGE, json({ at: nowS(), ...u(40, 10) }));
  await new KanbanEngine().tick();
  ok(json(board().map((t) => t.column)) === '["doing","todo","todo"]' && board()[0].fromSpare && !board()[0].spare && sends("t1").length === 1, "satu-satu, dan task biasa di Antrean gak ikut jalan");
  const d = { tasks: [] }; importInbox(d, [{ id: "x1", title: "Beres-beres", column: "doing", spare: true }], M.spaces, M.panes, now);
  ok(d.tasks[0].spare === true && d.tasks[0].column === "todo", "pixel-hq-task --sisa");
}

// ===== BUAT PR =====
{
  ok(remoteWeb("git@github.com:a/b.git") === "https://github.com/a/b" && remoteWeb("https://user:token@github.com/a/b.git") === "https://github.com/a/b" && remoteWeb("ssh://git@gitlab.x.com:2222/g/s/p") === "https://gitlab.x.com/g/s/p" && remoteWeb("/srv/repo") === null && remoteWeb("") === null, "alamat web dari remote, token gak ikut");
  ok(newPrUrl("https://github.com/a/b", "main", "kanban/x-1") === "https://github.com/a/b/compare/main...kanban/x-1?expand=1" && newPrUrl("https://gitlab.com/a/b", "main", "k/x").includes("source_branch%5D=k%2Fx"), "halaman buat PR");
  reset(); M.onExec = real; M.path = "/usr/bin:/bin";
  const repo = newRepo("pr"); sh(TMP, "git init -q --bare -b main asal.git");
  sh(repo, `git remote add origin https://github.com/a/b.git && git config url."${TMP}/asal.git".insteadOf https://github.com/a/b.git && git push -q origin main`);
  const t = await wtTask(repo, { result: "Beres 'semua' $HOME" });
  // `git remote get-url` memakai insteadOf, jadi alamat aslinya dari config
  M.onExec = (c, a, o) => (a.includes("get-url") ? { code: 0, stdout: "git@github.com:a/b.git\n", stderr: "" } : real(c, a, o));
  ok((await openPr(t, null)).error.includes("gak ada perubahan"), "tanpa perubahan gak bikin PR");
  sh(t.wtPath, "echo tiga >> a.txt");
  const r = await openPr(t, null);
  ok(r.draft && r.url === `https://github.com/a/b/compare/main...${t.wtBranch}?expand=1` && sh(`${TMP}/asal.git`, `git show ${t.wtBranch}:a.txt`).endsWith("tiga"), `tanpa gh: branch di-push, halaman PR disiapkan: ${json(r)}`);
  // dengan gh (tiruan yang mencatat argumennya)
  sh(TMP, "mkdir -p bin; printf '#!/bin/sh\\nif [ \"$2\" = view ]; then cat '$PWD'/pr.json; else printf \"%%s\\\\n\" \"$@\" > '$PWD'/gh.log; echo https://github.com/a/b/pull/7; fi\\n' > bin/gh; chmod +x bin/gh");
  M.path = `${TMP}/bin:/usr/bin:/bin`;
  const g = await openPr(t, null);
  ok(g.url === "https://github.com/a/b/pull/7" && !g.draft && sh(TMP, "cat gh.log").includes("Beres 'semua' $HOME"), `dengan gh: ${json(g)}`);
  const st = async (j) => { GLib.file_set_contents(`${TMP}/pr.json`, json(j)); return prState(g.url, t.wtPath, null); };
  ok((await st({ state: "OPEN", statusCheckRollup: [{ conclusion: "SUCCESS" }, { status: "IN_PROGRESS", conclusion: "" }] })).ci === "jalan"
    && (await st({ state: "OPEN", statusCheckRollup: [{ conclusion: "SUCCESS" }, { state: "FAILURE" }] })).ci === "gagal"
    && json(await st({ state: "MERGED", statusCheckRollup: [{ conclusion: "SUCCESS" }] })) === '{"state":"MERGED","ci":"lolos"}' && (await st({ state: "OPEN", statusCheckRollup: [] })).ci === "", "keadaan CI");
  ok((await prState("https://x/pull/1;rm", "/", null)) === null, "alamat PR aneh ditolak");

  // mesinnya
  await st({ state: "OPEN", statusCheckRollup: [{ conclusion: "FAILURE" }] });
  put([{ ...t, prWanted: true }]);
  const e = new KanbanEngine();
  await e.tick(); ok(board()[0].prBusy && !board()[0].prWanted, "PR dibuat di belakang");
  await flush(); await e.tick(); await e.tick();
  ok(board()[0].prUrl === g.url && board()[0].prCi === "gagal" && M.notes.some((n) => n.title === "CI gagal di PR"), `CI gagal dikabari: ${json(board()[0])}`);
}

// ===== BUANG =====
{
  reset(); M.onExec = real; M.path = null;
  const repo = newRepo("buang"), t = await wtTask(repo, { trashWanted: true });
  sh(t.wtPath, "echo x > baru.txt; git add .; git commit -qm x; echo y > lagi.txt");
  ok((await discardWorktree(repo, repo, "main", null)) !== "" && sh(repo, "git branch --list main").includes("main"), "branch utama gak bisa kebuang");
  M.agents = [claude({ status: "working" })]; M.labels.t1 = { "agent.cwd": t.wtPath };
  put([t]); await new KanbanEngine().tick();
  ok(!board()[0].trashWanted && board()[0].wtPath && sh(repo, "git worktree list | wc -l") === "2", "agent masih kerja: gak dibuang");
  M.agents[0].status = "idle"; put([t]);
  const e = new KanbanEngine(); await e.tick();
  ok(M.runs.some((r) => r[0] === "pane.close") && sh(repo, "git worktree list | wc -l") === "2", "tab-nya ditutup dulu");
  M.agents = []; await e.tick();
  ok(!board()[0].wtPath && board()[0].trashed && sh(repo, "git worktree list | wc -l; git branch --format='%(refname:short)'") === "1\nmain", `worktree dan branch dibuang: ${board()[0].note}`);
}

// ===== worktree di WSL dari Herdr Windows =====
{
  reset(); M.platform = "windows"; M.noWsl = false; M.wslRunning = [];
  const calls = [];
  M.onExec = (cmd, args) => {
    calls.push([cmd, ...args]);
    if (cmd === "git") return { code: 128, stdout: "", stderr: "fatal: not a git repository" };
    if (args.includes("--show-toplevel")) return { code: 0, stdout: "/home/u/api\n", stderr: "" };
    if (args.includes("symbolic-ref")) return { code: 0, stdout: "main\n", stderr: "" };
    return { code: args.includes("--verify") ? 1 : 0, stdout: "", stderr: "" };
  };
  M.spaces[0].folder = "C:\\Users\\u"; M.agents = [claude({ status: "working" })]; M.labels.t1 = { "agent.cwd": "/home/u/api/src" };
  put([task({ worktree: true, model: "opus", detail: 'kutip " dan $x' })]);
  await new KanbanEngine().tick();
  const tab = M.runs.find((r) => r[0] === "tab.new")?.[1];
  ok(tab?.argv[0] === "wsl.exe" && tab.argv[2].startsWith("/home/u/.worktrees/api-kanban-") && !tab.folder && !tab.task, `agent dibuka lewat wsl.exe di worktree-nya: ${json(tab)}`);
  ok(json(tab?.argv.slice(3, 8)) === '["-e","bash","-lic","exec \\"$@\\"","bash"]' && json(tab?.argv.slice(8)) === json(["claude", "--model", "opus", 'Bikin tes\n\nkutip " dan $x']), "model dan prompt jadi argumen sendiri");
  ok(wslArgv(["opencode"], "/x", "p").slice(-2)[0] === "--prompt", "opencode butuh --prompt");
  M.platform = "linux";
}

// ===== tabrakan: WSL, notifikasi sekali, dan peserta adu =====
{
  const calls = [], exec = async (cmd, args, o) => {
    calls.push([cmd, args, o]);
    if (cmd === "wsl.exe") return args.includes("/home/u/hilang") ? { code: 128, stdout: "", stderr: "" } : { code: 0, stdout: `${args[args.indexOf("--cd") + 1]}\n/home/u/api/.git\n M src/a.js\n?? b.js\n`, stderr: "" };
    return { code: 0, stdout: args[0] === "status" ? " M src/a.js\n" : args.includes("--git-common-dir") ? "/home/u/api/.git\n" : "/home/u/api\n", stderr: "" };
  };
  const snap = await gitSnap(exec, [{ address: "t1", cwd: "/home/u/api", distro: "" }, { address: "t2", cwd: "/home/u/.worktrees/api-x", distro: "" }, { address: "t3", cwd: "/home/u/api", distro: "Debian" }, { address: "t4", cwd: "/home/u/hilang", distro: "" }, { address: "t5", cwd: "/home/u/api", distro: null }]);
  const c = clashes(snap, () => true);
  ok(json(c.get("t1")) === json({ kind: "file", others: ["t2"], files: ["src/a.js", "b.js"] }) && !c.has("t3") && !c.has("t4") && !c.has("t5"), `file sama di dua worktree WSL; distro lain dan folder Windows gak dicampur: ${json([...c])}`);
  ok(calls.filter((x) => x[0] === "wsl.exe").length === 4 && json(calls.find((x) => x[1].includes("Debian"))[1].slice(0, 4)) === '["-d","Debian","--cd","/home/u/api"]', "satu wsl.exe per folder");
  const told = new Set();
  ok(newClashes(c, told).length === 1 && newClashes(c, told).length === 0, "dikabari sekali");
  newClashes(new Map(), told); ok(newClashes(c, told).length === 1, "beres lalu kejadian lagi: dikabari lagi");
  const many = new Map(["a", "b", "c", "d"].map((x, _i, l) => [x, { kind: "folder", others: l.filter((y) => y !== x), files: [] }])), t2 = new Set();
  const g = newClashes(many, t2); newClashes(new Map(), t2);
  ok(g.length === 1 && g[0].who.length === 4 && newClashes(many, t2).length === 0, "empat staf di satu folder: satu kabar aja, gak diulang tiap mulai kerja lagi");
  const f = (top) => ({ top, common: "/r/.git", files: new Set(["a"]) });
  ok(clashes(new Map([["a", f("/w/r-kanban-adu-x1-judul-1234")], ["b", f("/w/r-kanban-adu-x1-judul-5678")]]), () => true).size === 0 && clashes(new Map([["a", f("/w/r-kanban-adu-x1-judul-1234")], ["b", f("/w/r-kanban-adu-x2-judul-5678")]]), () => true).size === 2, "peserta adu yang sama bukan tabrakan");
}

// ===== dialog: rencana jadi task, ADU, PILIH INI =====
{
  const src = new TextDecoder().decode(GLib.file_get_contents(ARGV[0])[1]);
  const upto = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`gak ketemu: ${a}`); return src.slice(i, j + b.length); };
  const names = ["dropPlan(id, i, cx)", "usePlan(id, column, cx)", "pickWinner(id, cx)", "rivals()", "add(cx)", "flag(id, key, when, text, cx)", "trash(id, cx)"];
  const D = new Function(`${upto("const MODELS =", ";")}${upto("function planTasks(", "\n}")}
    let n = 1000; const newId = () => "k" + n++, REPEATS = {}, fmtWhen = () => "";
    return { board: { tasks: [] }, change(fn) { fn(this.board); }, resetForm() {}, say(m) { this.msg = m; }, formError: () => "", title: { value: () => "x" }, space: () => ({ id: "s1" }),
      appsIn: () => [{ key: "claude", name: "Claude Code" }, { key: "codex", name: "Codex" }], ${names.map((x) => upto(`\n  ${x} {`, "\n  }\n").trim()).join(",\n")} };`)();
  D.board.tasks = [task({ id: "a", column: "todo", model: "opus", worktree: true, after: "z", afterTitle: "Z", plan: [{ title: "1", detail: "", after: null }, { title: "2", detail: "d", after: 0 }, { title: "3", detail: "", after: 1 }] }), task({ id: "b", column: "todo", after: "a" })];
  D.dropPlan("a", 1); ok(json(D.board.tasks[0].plan.map((p) => p.after)) === "[null,0]", "isi rencana dibuang: urutannya disambung lagi");
  D.usePlan("a", "doing");
  const [x, y, b] = D.board.tasks;
  ok(D.board.tasks.length === 3 && x.title === "1" && x.after === "z" && y.after === x.id && y.carry && y.model === "opus" && y.worktree && y.column === "doing" && !y.plan && b.after === y.id, `rencana jadi task: ${json(D.board.tasks)}`);

  D.board.tasks = []; D.modelIdx = 1; D.formFields = () => ({ title: "Adu", detail: "", space: "s1", model: "opus", effort: "high" });
  ok(json(D.rivals().map((r) => r.label)) === '["Codex","Claude sonnet","Claude haiku","Claude fable"]', "pilihan lawan");
  D.duel = D.rivals()[0]; D.add();
  let [p, q] = D.board.tasks;
  ok(p.worktree && q.worktree && p.duel.g === q.duel.g && p.id !== q.id && !p.app && p.model === "opus" && q.app === "codex" && !q.model && !q.effort && p.duel.vs === "Codex" && q.duel.vs === "Claude opus", `dua peserta adu: ${json(D.board.tasks)}`);
  Object.assign(p, { column: "done", wtPath: "/w/p" }); Object.assign(q, { column: "doing", sentAt: 5, wtPath: "/w/q" });
  D.pickWinner(p.id);
  ok(p.mergeWanted && p.duelWon && q.duelLost && q.stopWanted, "PILIH INI: digabung, lawannya dihentikan");
  Object.assign(q, { failed: "Dihentikan", stopWanted: undefined }); D.trash(q.id);
  ok(!q.trashWanted && D.msg.includes("YAKIN"), "BUANG minta konfirmasi"); D.trash(q.id); ok(q.trashWanted, "klik kedua baru dibuang");
  D.trash(p.id); D.trash(p.id); ok(!p.trashWanted, "yang lagi digabung gak bisa dibuang");

  // sampai ke git: dua worktree beda, yang kalah (dihentikan) kebuang
  reset(); M.onExec = real; M.path = null;
  const repo = newRepo("adu"), w = [await wtTask(repo, p.duel && { id: p.id, duel: p.duel }), await wtTask(repo, { id: q.id, duel: q.duel, column: "doing", failed: "Dihentikan", finishedAt: undefined, trashWanted: true })];
  ok(w[0].wtPath !== w[1].wtPath && w[0].wtPath.includes(`-kanban-adu-${p.duel.g}-`), `worktree peserta adu: ${w[0].wtPath}`);
  put([w[1]]); await new KanbanEngine().tick();
  ok(board()[0].trashed && sh(repo, "git worktree list | wc -l") === "2", `yang kalah kebuang: ${board()[0].note}`);
}

// ===== level dan piala =====
{
  const now = Date.now(), run = (i, o = {}) => ({ id: `r${i}`, run: i, at: now - 1000 + i, outcome: "kelar", staff: "Rusa", ...o });
  ok(xpOf(run(1)) === 10 && xpOf(run(1, { check: "lolos", review: "lolos" })) === 23 && xpOf(run(1, { check: "lolos", fixes: 2 })) === 15 && xpOf(run(1, { outcome: "gagal" })) === 0, "XP");
  ok(levelOf(0).lv === 1 && levelOf(19).lv === 1 && levelOf(20).lv === 2 && levelOf(80).lv === 3 && levelOf(80).next === 180, "level");
  let h = addHistory(null, [run(1)], now);
  ok(json(Object.keys(h.score.trophies)) === '["pertama"]' && h.score.xp.Rusa === 10, "piala pertama");
  h = addHistory(h, [run(1)], now); ok(h.score.done === 1, "entri dobel gak dihitung dua kali");
  h = addHistory(h, Array.from({ length: 10 }, (_, i) => run(i + 2, { review: "lolos" })), now);
  ok(h.score.trophies.sibuk && h.score.trophies.teliti && !h.score.trophies.mulus, "10 sehari dan 10 lolos review");
  const old = { runs: h.runs, score: h.score }, later = addHistory(old, [run(50, { at: now + 100 * 86400000 })], now + 100 * 86400000);
  ok(later.runs.length === 1 && later.score.done === 12 && later.score.xp.Rusa > h.score.xp.Rusa, "riwayat lama dibuang, level gak turun");
  ok(addHistory({ v: 1, runs: [run(1), run(2)] }, [run(3)], now).score.done === 3, "riwayat versi lama dihitung dari isinya");
  const e = historyEntry(task({ sentAt: 1, finishedAt: 2, reviewOk: true, reviewRounds: 1, check: "x", checkOk: true, checkRounds: 1 }), "kelar", 3);
  ok(e.review === "lolos" && e.fixes === 2, "riwayat mencatat hasil review");
  reset(); M.files.set(HIST, json({ v: 1, runs: [run(1)] })); put([]);
  const en = new KanbanEngine(); await en.tick();
  ok(M.shared["pixel-hq.levels"].staff.Rusa.lv === 1 && M.shared["pixel-hq.levels"].trophies[0].id === "pertama" && M.notes.length === 0, "level dari riwayat lama tampil tanpa notifikasi");
  put([task({ id: "z", column: "done", sentAt: 5, finishedAt: now, agentName: "Citra" }), ...Array.from({ length: 9 }, (_, i) => task({ id: `y${i}`, column: "done", sentAt: 5, finishedAt: now, agentName: "Citra" }))]);
  await en.tick();
  ok(M.notes.filter((n) => n.title.startsWith("Piala")).length === 1 && M.shared["pixel-hq.levels"].staff.Citra.xp === 100, "piala baru dikabari sekali");
}
} catch (e) { failed++; print(`GAGAL: tes berhenti: ${e.message}\n${e.stack}`); }
finally { real("rm", ["-rf", TMP]); }

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
