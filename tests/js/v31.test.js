// Tes PETA KODE (3.1): bangun peta di luar repo, DAMPAK dengan git dan python sungguhan, reviewer, dan petunjuk agent.
// graphify-nya tiruan (menyalin graf yang disiapkan), jadi gak perlu dipasang. Jalankan: sh tests/run-js.sh
import GLib from "gi://GLib";
import { M, reset } from "./mock.js";
import { KanbanEngine } from "./kanban.js";
import { mapCommand, parseMap, impactCommand, parseImpact, mapHint } from "./kanban-map.js";
import { reviewPrompt } from "./kanban-review.js";

const FILE = "/cfg/pixel-hq-kanban.json", LAST = (a) => `/home/.local/state/pixel-hq/last/${a}.json`;
let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else { failed++; print(`GAGAL: ${msg}`); } };
const json = JSON.stringify, nowS = () => Math.floor(Date.now() / 1000);
const flush = async () => { for (let i = 0; i < 80; i++) await null; };
const board = () => JSON.parse(M.files.get(FILE)).tasks, put = (tasks) => M.files.set(FILE, json({ tasks }));
const sends = () => M.calls.filter((c) => c[0] === "send").map((c) => c[2]);
const task = (o) => ({ id: "kabc1234", title: "Bikin tes", space: "s1", spaceName: "S1", column: "doing", created: 1, order: 1, startedAt: 1, ...o });
const claude = (o = {}) => ({ address: "t1", pane: "p1", space: "s1", status: "idle", app: "claude-code", program: { key: "claude", name: "Claude Code" }, ...o });

const TMP = GLib.dir_make_tmp("phq-v31-XXXXXX"), REPO = `${TMP}/toko 'uji'`;
let PATH = `${TMP}/bin:${GLib.getenv("PATH")}`;
const real = (cmd, args, o = {}) => {
  let env = GLib.get_environ();
  for (const [k, v] of [["GIT_CONFIG_GLOBAL", "/dev/null"], ["GIT_CONFIG_NOSYSTEM", "1"], ["LC_ALL", "C"], ["HOME", TMP], ["XDG_CACHE_HOME", `${TMP}/cache`], ["PATH", PATH]]) env = GLib.environ_setenv(env, k, v, true);
  let r;
  try { r = GLib.spawn_sync(o.cwd ?? null, [cmd, ...args], env, GLib.SpawnFlags.SEARCH_PATH_FROM_ENVP, null); } catch (e) { return { code: -1, stdout: "", stderr: e.message }; }
  const text = (b) => new TextDecoder().decode(b);
  let code = 0;
  try { GLib.spawn_check_wait_status(r[3]); } catch (e) { code = e.code || 1; }
  return { code, stdout: text(r[1]), stderr: text(r[2]) };
};
const sh = (cwd, script) => { const r = real("sh", ["-c", script], { cwd }); if (r.code) throw new Error(`${script}: ${r.stderr}`); return r.stdout.trim(); };
const write = (p, text) => GLib.file_set_contents(p, text);
const go = (c) => real(c.cmd, c.args, { cwd: c.cwd });

const LIB = "export function tambah(a, b) {\n  return a + b;\n}\n\nexport function kali(a, b) {\n  const bantu = (x) => x * b;\n  return bantu(a);\n}\n";
const PAKAI = "import { tambah, kali } from './lib.js';\n\nexport const total = () => tambah(1, 2);\nexport const luas = () => kali(3, 4);\n";
// baris di grafnya sengaja geser 2 dari isi file: peta yang basi harus tetap ketemu fungsinya
const N = (id, label, f, l, type = "code") => ({ id, label, source_file: f, source_location: `L${l}`, file_type: type });
const E = (source, target, relation, f, l) => ({ source, target, relation, source_file: f, source_location: `L${l}` });
const GRAPH = json({
  nodes: [N("lib", "lib.js", "lib.js", 1), N("tambah", "tambah()", "lib.js", 3), N("kali", "kali()", "lib.js", 7), N("bantu", "bantu()", "lib.js", 8), N("pakai", "pakai.js", "pakai.js", 1), N("total", "total()", "pakai.js", 3), N("luas", "luas()", "pakai.js", 4), N("lain", "lain.js", "lain.js", 1)],
  edges: [E("lib", "tambah", "contains", "lib.js", 1), E("kali", "bantu", "calls", "lib.js", 7), E("pakai", "tambah", "imports", "pakai.js", 1), E("pakai", "kali", "imports", "pakai.js", 1), E("total", "tambah", "calls", "pakai.js", 3), E("luas", "kali", "calls", "pakai.js", 4), E("lain", "kali", "imports", "lain.js", 1)],
});

try {
  sh(TMP, `mkdir -p bin "${REPO}"`);
  write(`${TMP}/graf.json`, GRAPH);
  write(`${TMP}/bin/graphify`, `#!/bin/sh\necho "$PWD|$GRAPHIFY_BACKEND|$*" >> "${TMP}/panggilan"\nwhile [ $# -gt 0 ]; do [ "$1" = --out ] && o=$2; shift; done\n[ -f "${TMP}/rusak" ] && { echo "meledak"; exit 1; }\nmkdir -p "$o/graphify-out" && cp "${TMP}/graf.json" "$o/graphify-out/graph.json"\n`);
  sh(TMP, "chmod +x bin/graphify");
  write(`${REPO}/lib.js`, LIB); write(`${REPO}/pakai.js`, PAKAI); write(`${REPO}/lain.js`, "import { kali } from './lib.js';\nmodule.exports = kali;\n");
  sh(REPO, "git init -q -b main && git config user.email a@b.c && git config user.name tes && git add . && git commit -qm awal");
  const base = sh(REPO, "git rev-parse HEAD"), at = (top = REPO, tip) => ({ top, base, ...(tip ? { tip } : {}) }), impact = (g = at()) => parseImpact(go(impactCommand(g, "linux", null)));

  // ===== peta =====
  ok(impact().n === 0 && go(impactCommand(at(), "linux", null)).code === 3, "belum ada peta: DAMPAK kosong, bukan error");
  const m = parseMap(go(mapCommand(REPO, "linux", null)));
  ok(m.main === REPO && m.graph?.startsWith(`${TMP}/cache/pixel-hq/peta/toko_`) && m.why === "", `peta di luar repo: ${m.graph}`);
  const call = sh(TMP, "cat panggilan");
  ok(call.startsWith(`${REPO}|none|extract . --code-only --no-cluster`) && sh(REPO, "git status --porcelain") === "", "tanpa LLM, dan repo-nya gak disentuh");
  sh(REPO, "git worktree add -q -b kanban/x ../wt");
  ok(parseMap(go(mapCommand(`${TMP}/wt`, "linux", null))).graph === m.graph, "worktree memakai peta repo utamanya");
  ok(parseMap(go(mapCommand(TMP, "linux", null))).why === "bukan repo git", "bukan repo git");
  write(`${TMP}/rusak`, ""); ok(parseMap(go(mapCommand(REPO, "linux", null))).why === "meledak", "graphify gagal: alasannya dibawa"); sh(TMP, "rm rusak");
  const p0 = PATH;
  sh(TMP, 'mkdir kosong && for x in sh git sed basename tr cksum cut mkdir; do ln -s "$(command -v $x)" kosong/$x; done');
  PATH = `${TMP}/kosong`; ok(parseMap(go(mapCommand(REPO, "linux", null))).why === "graphify gak terpasang", "graphify gak ada"); PATH = p0;
  ok(mapCommand("C:\\repo", "windows", null) === null && mapCommand("/home/x", "windows", null).cmd === "wsl.exe" && mapCommand("/srv/x", "windows", "vps").cmd === "sh" && mapCommand(null, "linux", null) === null, "repo di WSL dan mesin lain bisa, folder Windows dilewati");

  // ===== DAMPAK =====
  ok(impact().n === 0, "gak ada perubahan");
  write(`${REPO}/lib.js`, LIB.replace("x * b", "x * b * 1"));
  let d = impact();
  ok(d.n === 1 && d.uses === 2 && d.text === "kali() (lib.js) dipakai di 2 tempat lain:\n  pakai.js:4  luas()\n  lain.js:1  lain.js", `isi fungsi dalam berubah: yang dilaporkan fungsi luarnya, import dobel gak dihitung: ${json(d)}`);
  write(`${REPO}/pakai.js`, PAKAI.replace("3, 4", "3, 5"));
  d = impact(); ok(d.uses === 1 && d.text.includes("lain.js:1") && !d.text.includes("pakai.js"), "file yang ikut diubah gak dilaporkan");
  write(`${REPO}/pakai.js`, PAKAI);
  write(`${REPO}/lib.js`, LIB.replace("}\n\n", "}\n\n--- a/pakai.js\nexport const baru = 1;\n\n"));
  ok(impact().n === 0, "fungsi baru di antara dua fungsi: gak ada yang kena");
  write(`${REPO}/lib.js`, LIB.replace("  return a + b;\n", "  a = +a;\n  return a + b;\n"));
  ok(impact().text.startsWith("tambah() (lib.js) dipakai di 1"), "sisipan di dalam fungsi");
  write(`${REPO}/lib.js`, LIB.slice(LIB.indexOf("export function kali")));
  ok(impact().text === "tambah() (lib.js) dipakai di 1 tempat lain:\n  pakai.js:3  total()", "fungsi yang dihapus tapi masih dipakai");
  sh(REPO, "git commit -qam hapus"); const tip = sh(REPO, "git rev-parse HEAD"); sh(REPO, "git revert --no-edit HEAD >/dev/null");
  ok(impact().n === 0 && impact(at(REPO, tip)).n === 1, "rentang commit sesudah GABUNG");
  sh(`${TMP}/wt`, "sed -i 's/a + b/b + a/' lib.js"); ok(impact(at(`${TMP}/wt`)).n === 1, "di worktree");
  ok(impactCommand({ top: REPO, base: "--output=x" }, "linux", null) === null && impactCommand(null, "linux", null) === null, "titik awal diff dicek");
  ok(parseImpact(null).n === 0 && parseImpact({ code: 0, stdout: "bashrc hai\n" }).n === 0, "keluaran aneh = kosong");
  ok(reviewPrompt(task({ impact: d })).includes(`${d.text}`) && !reviewPrompt(task({ impact: { n: 0, uses: 0, text: "" } })).includes("YANG MEMAKAI"), "reviewer dikasih daftarnya");
  ok(mapHint("/a/it's/g.json").includes(`--graph '/a/it'\\''s/g.json'`), "jalur di petunjuk dikutip");

  // ===== lewat mesin =====
  sh(`${TMP}/wt`, "git checkout -q .");
  const start = (mode) => {
    reset(); M.panes = [{ pane: "p1", tab: "a", cwd: REPO }]; M.spaces = [{ id: "s1", name: "S1", folder: REPO, tabs: [{ id: "a" }] }]; M.agents = [claude()];
    if (mode) M.shared["pixel-hq.map"] = mode;
    M.onExec = (cmd, args, o) => (args[1]?.includes?.("claude -p") ? { code: 0, stdout: json({ type: "result", result: "LOLOS" }), stderr: "" } : real(cmd, args, o));
    sh(TMP, "rm -rf cache panggilan");
    return new KanbanEngine();
  };
  const run = async (mode, o = {}) => {
    const e = start(mode);
    put([task({ column: "todo", ...o })]); await e.tick(); await flush();
    put([task(o)]); await e.tick(); await flush();
    const sent = sends()[0];
    M.agents[0].status = "working"; await e.tick();
    write(`${REPO}/lib.js`, LIB.replace("x * b", "x * b * 1"));
    M.agents[0].status = "idle"; M.files.set(LAST("t1"), json({ at: nowS() + 1, text: "Beres." }));
    const seen = [];
    for (let i = 0; i < 8; i++) { await e.tick(); await flush(); seen.push(board()[0].column); }
    sh(REPO, "git checkout -q .");
    return { t: board()[0], sent, seen, e };
  };
  let r = await run(null);
  ok(r.sent === "Bikin tes" && r.t.column === "done" && r.t.impact?.uses === 2 && !r.t.impactWanted, `kartu yang kelar dapat DAMPAK, prompt-nya gak ditambahi: ${json([r.sent, r.t.column, r.t.impact])}`);
  ok(M.shared["pixel-hq.map-status"] === "" && sh(TMP, "wc -l < panggilan").trim() === "1", "petanya dibangun sekali, gak tiap putaran");
  r = await run("agent", { review: true });
  ok(r.sent.startsWith("Bikin tes\n\n(Peta kode repo ini") && r.sent.includes("graphify callers NAMA --graph '"), "+AGENT: petunjuknya ditempel di prompt");
  ok(r.t.reviewOk && r.t.column === "done" && r.t.impact?.uses === 2, `REVIEW jalan sesudah DAMPAK: ${r.t.note}`);
  r = await run("mati");
  ok(r.sent === "Bikin tes" && r.t.column === "done" && r.t.impact?.n === 0 && !GLib.file_test(`${TMP}/panggilan`, GLib.FileTest.EXISTS), "mati: graphify gak pernah dipanggil");
  M.onExec = () => { throw new Error("gak ada sh"); };
  put([task({ id: "z", column: "done", finishedAt: 1, sentAt: 1, git: at(), impactWanted: true })]);
  M.shared["pixel-hq.map"] = null;
  for (let i = 0; i < 3; i++) { await r.e.tick(); await flush(); }
  ok(board()[0].impact?.n === 0 && !board()[0].impactWanted, "exec gagal: kartunya gak nyangkut");
} catch (e) { failed++; print(`GAGAL: error ${e}\n${e.stack}`); }
GLib.spawn_command_line_sync(`rm -rf ${TMP}`);
print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
