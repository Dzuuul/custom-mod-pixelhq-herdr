// Tes fitur 2.9: REVIEW otomatis, GABUNG worktree (pakai git sungguhan di folder sementara), pilihan AGENT,
// lanjutkan sesi, dan menu folder. Jalankan: sh tests/run-js.sh
import GLib from "gi://GLib";
import { M, reset } from "./mock.js";
import { KanbanEngine, importInbox, runCopy, historyEntry } from "./kanban.js";
import { makeWorktree, mergeWorktree, gitDiff } from "./kanban-git.js";
import { base64, parseReview, reviewCommand, reviewPrompt, REVIEW_FIXES } from "./kanban-review.js";
import { folderActions, wslDistro } from "./folder.js";

const FILE = "/cfg/pixel-hq-kanban.json", LAST = (a) => `/home/.local/state/pixel-hq/last/${a}.json`;
let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else { failed++; print(`GAGAL: ${msg}`); } };
const board = () => JSON.parse(M.files.get(FILE)).tasks;
const put = (tasks) => M.files.set(FILE, JSON.stringify({ tasks }, null, 2));
const sends = (addr) => M.calls.filter((c) => c[0] === "send" && c[1] === addr).map((c) => c[2]);
const task = (o) => ({ id: "kabc1234", title: "Bikin tes", space: "s1", spaceName: "S1", column: "doing", created: 1, order: 1, startedAt: 1, ...o });
const claude = (o = {}) => ({ address: "t1", pane: "p1", space: "s1", status: "idle", app: "claude-code", program: { key: "claude", name: "Claude Code" }, ...o });
const nowS = () => Math.floor(Date.now() / 1000);
const flush = async () => { for (let i = 0; i < 60; i++) await null; };

// Jalankan perintah sungguhan (git, sh). Keluarannya sama bentuknya dengan exec Herdr.
const real = (cmd, args, o = {}) => {
  let env = GLib.get_environ();
  for (const [k, v] of [["GIT_CONFIG_GLOBAL", "/dev/null"], ["GIT_CONFIG_NOSYSTEM", "1"], ["LC_ALL", "C"], ...(o.path ? [["PATH", o.path]] : [])]) env = GLib.environ_setenv(env, k, v, true);
  const [, out, err, status] = GLib.spawn_sync(o.cwd ?? null, [cmd, ...args], env, GLib.SpawnFlags.SEARCH_PATH, null), text = (b) => new TextDecoder().decode(b);
  let code = 0;
  try { GLib.spawn_check_wait_status(status); } catch (e) { code = e.code || 1; }
  return { code, stdout: text(out), stderr: text(err) };
};
const TMP = GLib.dir_make_tmp("phq-v29-XXXXXX");
const sh = (cwd, script) => { const r = real("sh", ["-c", script], { cwd }); if (r.code) throw new Error(`${script}: ${r.stderr}`); return r.stdout.trim(); };
const newRepo = (nama) => {
  const dir = `${TMP}/${nama}/repo`;
  sh(TMP, `mkdir -p '${dir}'`);
  sh(dir, "git init -q -b main && git config user.email a@b.c && git config user.name tes && printf 'satu\\ndua\\ntiga\\n' > a.txt && git add . && git commit -qm awal");
  return dir;
};
const wtTask = async (repo, o = {}) => {
  const t = task({ column: "done", title: "Fitur baru", ...o });
  const w = await makeWorktree(repo, t, null);
  return Object.assign(t, { wtPath: w.path, wtBranch: w.branch, wtRepo: w.repo, wtBase: w.base });
};

try {
// --- GABUNG: git-nya ---
{
  reset(); M.onExec = real;
  const repo = newRepo("bersih"), t = await wtTask(repo);
  ok(t.wtBase === "main" && t.wtRepo === repo, "worktree mencatat repo dan branch asalnya");
  sh(t.wtPath, "echo empat >> a.txt; echo baru > b.txt"); // agent gak commit
  sh(repo, "echo lain > c.txt; git add c.txt; git commit -qm lain; echo coretan > catatan.txt"); // main maju, ada file belum dilacak
  const r = await mergeWorktree(t, null);
  ok(r.ok && r.into === "main" && r.before !== r.after, `gabung: ${JSON.stringify(r)}`);
  ok(sh(repo, "tail -1 a.txt; cat b.txt c.txt catatan.txt") === "empat\nbaru\nlain\ncoretan", "isi dua sisi ada, file kamu yang belum dilacak tetap ada");
  const df = await gitDiff({ top: repo, base: r.before, tip: r.after }, null);
  ok(df.files === 2 && df.add === 2 && df.fresh === 0, `diff gabungan: ${JSON.stringify(df)}`);
}
{
  reset(); M.onExec = real;
  const repo = newRepo("bentrok"), t = await wtTask(repo);
  sh(t.wtPath, "sed -i.bak s/dua/DUA-agent/ a.txt; rm -f a.txt.bak");
  sh(repo, "sed -i.bak s/dua/DUA-kamu/ a.txt; rm -f a.txt.bak; git commit -qam kamu");
  const head = sh(repo, "git rev-parse HEAD"), r = await mergeWorktree(t, null);
  ok(JSON.stringify(r) === JSON.stringify({ conflict: ["a.txt"], into: "main" }), `bentrok dilaporkan: ${JSON.stringify(r)}`);
  ok(sh(repo, "git rev-parse HEAD; git status --porcelain") === head, "bentrok: repo utama gak berubah");
  ok(sh(t.wtPath, "git status --porcelain; cat a.txt") === "satu\nDUA-agent\ntiga", "bentrok: worktree balik bersih, kerjaan agent utuh");
}
{
  reset(); M.onExec = real;
  const repo = newRepo("kotor"), t = await wtTask(repo);
  sh(t.wtPath, "echo empat >> a.txt"); sh(repo, "echo punyaku >> a.txt");
  const r = await mergeWorktree(t, null);
  ok(r.error?.includes("a.txt") && sh(repo, "tail -1 a.txt") === "punyaku", `perubahanmu yang belum di-commit gak ketimpa: ${JSON.stringify(r)}`);
  sh(repo, "git checkout -q -- a.txt; git checkout -qb lain");
  ok((await mergeWorktree(t, null)).error?.includes("branch lain"), "repo utama pindah branch: gak digabung ke branch yang salah");
  sh(repo, "git checkout -q --detach");
  ok((await mergeWorktree(t, null)).error?.includes("gak di branch"), "repo utama di luar branch: ditolak");
  sh(t.wtPath, "git checkout -qb punya-agent");
  ok((await mergeWorktree(t, null)).error?.includes("punya-agent"), "agent pindah branch: ditolak");
}

// --- GABUNG: mesinnya ---
{
  reset(); M.onExec = real;
  const repo = newRepo("mesin"), t = await wtTask(repo, { agent: "t1", sentAt: 5, finishedAt: 9, logged: true, mergeWanted: true });
  sh(t.wtPath, "echo empat >> a.txt");
  M.agents = [claude()]; M.labels.t1 = { "agent.cwd": t.wtPath };
  put([t]);
  const e = new KanbanEngine();
  await e.tick(); ok(board()[0].merging === true && !board()[0].mergeWanted, "gabung jalan di belakang");
  await flush(); await e.tick();
  ok(board()[0].merged === "main" && M.runs.some((r) => r[0] === "pane.close" && r[1].pane === "p1"), "kegabung: tab agent ditutup dulu");
  M.agents = [];
  await e.tick();
  const x = board()[0];
  ok(!x.wtPath && !x.wtBranch && x.dropWanted == null && x.diff.files === 1 && x.git.tip, `worktree dilepas dari kartu: ${JSON.stringify(x)}`);
  ok(sh(repo, "git branch --format='%(refname:short)'; git worktree list | wc -l; tail -1 a.txt").replace(/ /g, "") === "main\n1\nempat", "worktree dan branch dihapus, hasilnya ada di main");
}
{
  // agent masih kerja: ditolak
  reset(); M.onExec = real;
  const repo = newRepo("sibuk"), t = await wtTask(repo, { agent: "t1", sentAt: 5, finishedAt: 9, logged: true, mergeWanted: true });
  M.agents = [claude({ status: "working" })]; M.labels.t1 = { "agent.cwd": t.wtPath };
  put([t]); await new KanbanEngine().tick();
  ok(board()[0].mergeErr && !board()[0].merging && !board()[0].mergeWanted, "agent masih kerja: belum digabung");

  // bentrok: agent disuruh membereskan, lalu digabung sendiri
  const r2 = newRepo("bentrok2"), t2 = await wtTask(r2, { agent: "t1", sentAt: Date.now() - 9000, finishedAt: Date.now() - 5000, logged: true, mergeWanted: true, result: "x", resultAt: nowS() - 60 });
  sh(t2.wtPath, "sed -i.bak s/dua/A/ a.txt; rm -f a.txt.bak"); sh(r2, "sed -i.bak s/dua/B/ a.txt; rm -f a.txt.bak; git commit -qam b");
  M.agents = [claude()]; M.labels.t1 = { "agent.cwd": t2.wtPath }; M.calls = [];
  put([t2]);
  const e = new KanbanEngine();
  await e.tick(); await flush(); await e.tick();
  ok(board()[0].column === "doing" && board()[0].mergeNext && sends("t1").some((m) => m.includes("git merge main") && m.includes("a.txt")), "bentrok: agent disuruh membereskan");
  M.agents[0].status = "working"; await e.tick();
  sh(t2.wtPath, "git merge -q main || true; printf 'satu\\nAB\\ntiga\\n' > a.txt; git commit -qam beres");
  M.agents[0].status = "idle"; M.files.set(LAST("t1"), JSON.stringify({ at: nowS() + 2, text: "Beres." }));
  for (let i = 0; i < 6; i++) { await e.tick(); await flush(); }
  ok(board()[0].merged === "main" && sh(r2, "sed -n 2p a.txt") === "AB", `habis dibereskan digabung sendiri: ${board()[0].note}`);

  // agent-nya udah ditutup: agent baru dibuka di worktree itu
  const r3 = newRepo("bentrok3"), t3 = await wtTask(r3, { agent: "t9", sentAt: 5, finishedAt: 9, logged: true, mergeWanted: true });
  sh(t3.wtPath, "sed -i.bak s/dua/A/ a.txt; rm -f a.txt.bak"); sh(r3, "sed -i.bak s/dua/B/ a.txt; rm -f a.txt.bak; git commit -qam b");
  M.agents = []; M.runs = []; put([t3]);
  const e3 = new KanbanEngine();
  await e3.tick(); await flush(); await e3.tick();
  const run = M.runs.find((r) => r[0] === "tab.new");
  ok(run?.[1].folder === t3.wtPath && run[1].task.includes("git merge main") && !board()[0].agent, "agent udah gak ada: agent baru dibuka di worktree");
}

// --- staf di worktree task lain gak dikasih task biasa ---
{
  reset();
  M.agents = [claude()]; M.labels.t1 = { "agent.cwd": "/.worktrees/repo-kanban-x/src" };
  put([task({ id: "w", column: "done", wtPath: "/.worktrees/repo-kanban-x", wtBranch: "kanban/x", agent: "t1", sentAt: 1, logged: true }), task({ id: "b", title: "Task lain" })]);
  await new KanbanEngine().tick();
  ok(sends("t1").length === 0 && M.runs.some((r) => r[0] === "tab.new" && !r[1].folder), "staf worktree dilewati, tab baru dibuka");
}

// --- AGENT ---
{
  const codex = { address: "t2", pane: "p2", space: "s1", status: "idle", app: "codex", program: { key: "codex", name: "Codex" } };
  reset(); M.agents = [claude(), codex];
  put([task({ app: "codex", appName: "Codex", model: "opus" })]);
  await new KanbanEngine().tick();
  ok(sends("t2")[0] === "Bikin tes" && !sends("t1").length, "task Codex ke staf Codex, tanpa /model");
  ok(board()[0].ranModel === "Codex", "rekap mencatat Codex, bukan model Claude");
  reset(); M.agents = [claude()]; M.known = [{ key: "codex", name: "Codex", run: ["codex", "--no-daemon"], installed: true }, { key: "gemini", name: "Gemini", run: ["gemini"], installed: false }];
  M.files.set("/home/.local/state/pixel-hq/claude-usage.json", JSON.stringify({ at: nowS(), session: { used: 97, resets: nowS() + 3600 } }));
  put([task({ app: "codex" })]);
  await new KanbanEngine().tick();
  ok(JSON.stringify(M.runs[0]?.[1].argv) === '["codex","--no-daemon"]' && !board()[0].held, "belum ada staf Codex: tab Codex dibuka, gak ditahan usage Claude");
  put([task({ app: "gemini" })]); M.runs = [];
  await new KanbanEngine().tick();
  ok(board()[0].failed === "Gemini gak terpasang di sini" && !M.runs.length, "agent gak terpasang: gagal dengan alasannya");
  put([task({ app: "claude" })]);
  await new KanbanEngine().tick();
  ok(board()[0].held === true, "pilihan Claude tetap ditahan usage");
}

// --- REVIEW ---
const answer = (result, o = {}) => ({ code: 0, stdout: `noise\n${JSON.stringify({ type: "result", is_error: false, result, total_cost_usd: 0.02, ...o })}\n`, stderr: "" });
{
  ok(parseReview(answer("LOLOS")).ok === true && parseReview(answer("**LOLOS**\nrapi")).ok === true, "LOLOS");
  const bad = parseReview(answer("MASALAH\n1. a.js:3 salah"));
  ok(bad.ok === false && bad.text === "1. a.js:3 salah" && bad.cost === 0.02, "MASALAH dengan daftarnya");
  ok(parseReview(answer("Kayaknya LOLOS deh")).ok === null && parseReview(answer("MASALAH")).ok === null, "jawaban gak jelas bukan lolos");
  ok(parseReview({ code: 1, stdout: "", stderr: "sh: claude: not found\n" }).why === "sh: claude: not found", "claude gak ada: alasannya dibawa");
  ok(parseReview(answer("LOLOS", { is_error: true })).ok === null, "error gak dianggap lolos");
  ok(parseReview({ code: 0, stdout: JSON.stringify([{ type: "system" }, { type: "result", result: "LOLOS" }]) }).ok === true, "keluaran verbose (daftar)");
  for (const x of ["", "a", "ab", "abc", "Gak \"boleh\" rusak: $HOME 'x' é 🎉\n%41"]) ok(base64(x) === GLib.base64_encode(new TextEncoder().encode(x)), `base64 ${JSON.stringify(x)}`);
  const g = { top: "/home/u/r", base: "abcdef1" };
  ok(reviewCommand(task({ git: g }), "windows", null).cmd === "wsl.exe" && reviewCommand(task({ git: { ...g, top: "C:/r" } }), "windows", null).cmd === "powershell.exe"
    && reviewCommand(task({ git: g }), "windows", "vps").cmd === "bash" && reviewCommand(task({ git: g }), "linux", null).cmd === "sh", "perintah review per platform");
  let threw = false; try { reviewCommand(task({ git: { ...g, base: "x; rm -rf /" } }), "linux", null); } catch { threw = true; }
  ok(threw, "titik awal diff yang aneh ditolak");
}
{
  // perintahnya dijalankan sungguhan dengan claude tiruan yang menyalin stdin dan argumennya
  const repo = newRepo("review"), base = sh(repo, "git rev-parse HEAD");
  sh(repo, "mkdir ../bin; printf '#!/bin/sh\\ncat > ../masuk.txt; echo \"$@\" > ../arg.txt\\n' > ../bin/claude; chmod +x ../bin/claude; echo empat >> a.txt; echo x > 'file baru.txt'");
  const c = reviewCommand(task({ title: "Judul \"kutip\" $HOME é", model: "haiku", git: { top: repo, base } }), "linux", null);
  const r = real(c.cmd, c.args, { cwd: c.cwd, path: `${TMP}/review/bin:${GLib.getenv("PATH")}` });
  const seen = sh(`${TMP}/review`, "cat masuk.txt"), arg = sh(`${TMP}/review`, "cat arg.txt");
  ok(r.code === 0 && seen.includes('Judul "kutip" $HOME é') && seen.includes("+empat") && seen.includes("file baru.txt"), `reviewer dapat task, diff, dan file baru: ${r.stderr}`);
  ok(arg.includes("--tools Read,Grep,Glob --model haiku") && arg.includes("--safe-mode"), `cuma alat baca: ${arg}`);
}
const fakeGit = (stat = " 1 file changed, 2 insertions(+)") => (cmd, args) => (args[0] === "diff" ? { code: 0, stdout: stat, stderr: "" } : { code: 0, stdout: "", stderr: "" });
const stopped = (o = {}) => { // task yang agent-nya baru berhenti
  reset(); M.agents = [claude()]; M.labels.t1 = { "agent.cwd": "/repo" };
  M.files.set(LAST("t1"), JSON.stringify({ at: nowS(), text: "Udah." }));
  put([task({ sentAt: Date.now() - 5000, agent: "t1", seen: true, review: true, git: { top: "/repo", base: "abcdef1", untracked: 0 }, ...o })]);
};
const isReview = (cmd, args) => cmd === "sh" && args[1].includes("claude -p");
const turns = async (e, n) => { for (let i = 0; i < n; i++) { await e.tick(); await flush(); } };
{
  const answers = ["MASALAH\n1. a.js:3 lupa kasus kosong", "LOLOS"], prompts = [];
  stopped({ check: "npm test" });
  const order = [];
  M.onExec = (cmd, args) => { if (isReview(cmd, args)) { order.push("review"); prompts.push(args[3]); return answer(answers.shift()); } if (args[1] === "npm test") { order.push("cek"); return { code: 0, stdout: "ok", stderr: "" }; } return fakeGit()(cmd, args); };
  const e = new KanbanEngine();
  await turns(e, 5);
  let t = board()[0];
  ok(order.join() === "cek,review" && t.column === "doing" && t.reviewRounds === 1, `cek dulu, baru review: ${order} ${t.note}`);
  ok(sends("t1").some((m) => m.includes("a.js:3 lupa kasus kosong")), "temuan dikirim ke agent");
  M.agents[0].status = "working"; await e.tick(); M.agents[0].status = "idle";
  M.files.set(LAST("t1"), JSON.stringify({ at: nowS() + 2, text: "Udah aku benerin." }));
  await turns(e, 6);
  t = board()[0];
  ok(t.column === "done" && t.reviewOk && order.join() === "cek,review,cek,review" && t.note.includes("review lolos"), `lolos di putaran kedua: ${order} ${t.note}`);
  ok(t.reviewCost === 0.04 && historyEntry({ ...t, cost: 1 }, "kelar", 1).cost === 1.04, "biaya review dicatat dan ikut rekap");
  ok(reviewPrompt({ title: "x", reviewRounds: 1, reviewLog: "1. a", result: "keliru karena b" }).includes("keliru karena b"), "putaran kedua tau temuan dan jawaban sebelumnya");
}
{
  stopped({ reviewRounds: REVIEW_FIXES });
  M.onExec = (cmd, args) => (isReview(cmd, args) ? answer("MASALAH\n1. masih") : fakeGit()(cmd, args));
  await turns(new KanbanEngine(), 4);
  ok(board()[0].failed?.includes("Review masih nemu masalah"), "gak muter terus: gagal setelah batas putaran");

  stopped(); M.onExec = (cmd, args) => (isReview(cmd, args) ? { code: 127, stdout: "", stderr: "claude: not found" } : fakeGit()(cmd, args));
  await turns(new KanbanEngine(), 4);
  ok(board()[0].column === "done" && board()[0].reviewErr === "claude: not found" && !board()[0].reviewOk && board()[0].note.includes("review gak jalan"), "review gak bisa jalan: kelar, tapi ditandai");

  let ran = 0;
  stopped(); M.onExec = (cmd, args) => { if (isReview(cmd, args)) ran++; return fakeGit("")(cmd, args); };
  await turns(new KanbanEngine(), 4);
  ok(!ran && board()[0].column === "done" && board()[0].reviewErr === "gak ada file yang berubah", "tanpa perubahan: Claude gak dipanggil");

  stopped({ review: undefined }); M.onExec = (cmd, args) => { if (isReview(cmd, args)) ran++; return fakeGit()(cmd, args); };
  await turns(new KanbanEngine(), 3);
  ok(!ran && board()[0].column === "done", "REVIEW mati: gak direview");

  stopped({ reviewing: true, reviewSkip: true }); M.onExec = fakeGit();
  await turns(new KanbanEngine(), 1);
  ok(board()[0].column === "done" && board()[0].reviewErr === "kamu lewati", "LEWATI REVIEW");

  stopped({ reviewing: true }); M.agents[0].status = "working"; M.onExec = fakeGit();
  await turns(new KanbanEngine(), 1);
  ok(!board()[0].reviewing && board()[0].column === "doing", "agent kerja lagi: review dibatalin");
}

// --- agent yang kerjanya kilat: gak pernah kelihatan "working" ---
{
  stopped({ review: undefined, seen: false, sentAt: Date.now() - 9000 });
  await turns(new KanbanEngine(), 2);
  ok(board()[0].column === "done", "balasan baru = kelar, gak nunggu 2 menit");
  stopped({ review: undefined, seen: false, sentAt: Date.now() - 3000 });
  M.files.set(LAST("t1"), JSON.stringify({ at: nowS() - 60, text: "Balasan lama." }));
  await turns(new KanbanEngine(), 2);
  ok(board()[0].column === "doing", "balasan lama gak dianggap kelar");
}

// --- dari terminal dan jadwal ---
{
  const d = { tasks: [] };
  importInbox(d, [{ id: "c1", title: "A", review: true, app: "codex" }, { id: "c2", title: "B", app: "x; rm", review: "ya" }], M.spaces, [], 1);
  ok(d.tasks[0].review === true && d.tasks[0].app === "codex" && !d.tasks[1].app && !d.tasks[1].review, "review dan agent dari terminal, yang gak valid dibuang");
  const c = runCopy({ ...d.tasks[0], repeat: "harian", atTime: "09:00" }, 5);
  ok(c.review === true && c.app === "codex", "salinan jadwal membawa review dan agent");
}

// --- git di WSL dari Herdr Windows ---
{
  reset(); M.platform = "windows"; const seen = [];
  M.onExec = (cmd, args) => { seen.push([cmd, args]); return { code: 0, stdout: "", stderr: "" }; };
  await gitDiff({ top: "/home/u/r", base: "abcdef1" }, null);
  ok(seen[0][0] === "wsl.exe" && seen[0][1].slice(0, 5).join(" ") === "--cd /home/u/r -e git diff", "folder WSL: git lewat wsl.exe");
  M.platform = "linux";
}

// --- lanjutkan sesi (diambil dari company-usage/main.js) ---
{
  const src = new TextDecoder().decode(GLib.file_get_contents(ARGV[2])[1]);
  const fn = (name) => { const a = src.indexOf(`export function ${name}(`); return src.slice(a + 7, src.indexOf("\n}", a) + 2); };
  const { findSessions, resumeSpec } = new Function(`${fn("findSessions")}\n${fn("resumeSpec")}\nreturn { findSessions, resumeSpec };`)();
  const S = [{ id: "a", prompt: "Perbaiki Login", cwd: "/x/api" }, { id: "b", prompt: "Tes", cwd: "/x/web", staff: "Luna" }];
  ok(findSessions(S, "login api").length === 1 && findSessions(S, "LUNA")[0].id === "b" && findSessions(S, " ").length === 2 && !findSessions(S, "zzz").length, "cari sesi");
  ok(resumeSpec({ id: "ab-1", cwd: "/x" }, "linux").argv[2].startsWith("claude --resume ab-1;"), "lanjutkan di Linux");
  ok(resumeSpec({ id: "ab-1", cwd: "/x" }, "windows").argv.slice(0, 3).join(" ") === "wsl.exe --cd /x" && resumeSpec({ id: "ab-1", cwd: "C:\\x" }, "windows").folder === "C:\\x", "lanjutkan di Windows dan WSL");
  ok(resumeSpec({ id: "a; rm -rf /", cwd: "/x" }, "linux") === null && resumeSpec({ id: "a" }, "linux") === null, "id aneh atau tanpa folder ditolak");
}

// --- menu folder ---
{
  const ids = (l) => l.map((a) => a.id).join(), get = (l, id) => l.find((a) => a.id === id);
  ok(ids(folderActions("/x", "linux")) === "salin,terminal,code,file" && ids(folderActions("/x", "linux", { remote: true })) === "salin,terminal", "mesin lain: cuma salin dan terminal");
  const w = folderActions("/home/u/a b", "windows", { distro: "Ubuntu" });
  ok(get(w, "terminal").tab.argv.join("|") === "wsl.exe|-d|Ubuntu|--cd|/home/u/a b" && get(w, "code").args.join("|") === "-d|Ubuntu|--cd|/home/u/a b|-e|bash|-lic|code .", "folder WSL dibuka lewat distronya");
  ok(get(folderActions("C:/a/b", "windows"), "file").args[0] === "C:\\a\\b" && get(folderActions("/a", "macos"), "file").label === "Buka di Finder", "Windows dan macOS");
  ok(wslDistro({ foreground: { argv: ["C:\\Windows\\wsl.exe", "-d", "Debian"] } }) === "Debian" && wslDistro({ foreground: { argv: ["bash"] } }) === "" && wslDistro(undefined) === "", "distro dari terminal");
}
} catch (e) { failed++; print(`GAGAL: ${e}\n${e.stack}`); }
real("rm", ["-rf", TMP]);

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
