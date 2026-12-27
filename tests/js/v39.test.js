// Tes fitur 3.9: hibernate/shutdown sesudah semua agent kelar. Jalankan: sh tests/run-js.sh
import { M, reset } from "./mock.js";
import { KanbanEngine } from "./kanban.js";
import { GRACE_MS, NOTE_LIMIT_MS, NOTE_PROMPT, powerBusy, powerStep, powerCommand } from "./power.js";

let failed = 0, passed = 0;
const ok = (c, m) => { if (c) passed++; else { failed++; print(`GAGAL: ${m}`); } };
const j = JSON.stringify;

ok(powerBusy([{ column: "todo" }, { column: "done" }, { column: "doing", failed: "x" }], [{ status: "idle" }, { status: "done" }]) === "", "semua kelar");
ok(powerBusy([], [{ status: "working" }, { status: "working" }]) === "2 agent masih kerja" && powerBusy([], [{ status: "blocked" }]).includes("nunggu jawaban"), "agent kerja atau nanya");
ok(powerBusy([{ column: "doing" }], []).includes("1 task") && powerBusy([{ column: "done", merging: true }], []) && powerBusy([{ column: "done", dropWanted: 0 }], []), "task jalan, gabungan");

let p = powerStep(null, "hibernate", 1000, "");
ok(p.started && p.at === 1000 + GRACE_MS && !p.fire, "mulai hitung mundur");
let q = powerStep(p, "hibernate", 4000, "");
ok(!q.started && !q.fire && q.at === p.at, "jalan terus");
ok(powerStep({ ...q, seen: p.at - 3000 }, "hibernate", p.at, "").fire === true, "habis: jalankan");
ok(powerStep(q, "shutdown", 5000, "").started, "ganti pilihan: ulang");
ok(powerStep(q, "hibernate", 5000, "1 task belum kelar").wait && powerStep(powerStep(q, "hibernate", 5000, "x"), "hibernate", 8000, "").started, "ada kerjaan lagi: ulang");
ok(powerStep(q, "hibernate", p.at + 3600000, "").started, "komputer sempat tidur: ulang, bukan langsung jalan");
ok(powerStep(q, null, 5000, "") === null && powerStep(null, "aneh", 1, "") === null, "mati");

ok(j(powerCommand("hibernate", "windows")) === j(["shutdown.exe", ["/h"]]) && j(powerCommand("shutdown", "windows")[1]) === j(["/s", "/t", "0"]), "windows, tanpa /f");
ok(powerCommand("shutdown", "linux")[1][1].includes("systemctl poweroff") && powerCommand("hibernate", "linux")[1][1].includes("shutdown.exe /h") && powerCommand("hibernate", "macos")[0] === "pmset", "linux, wsl, macos");

// mesin: pilihan lama dibuang, lalu dijalankan sekali sesudah hitung mundur
reset(); M.platform = "windows"; M.execs = [];
M.onExec = () => ({ code: 0, stdout: "", stderr: "" });
const realNow = Date.now; let now = 1e12; Date.now = () => now;
const fired = () => M.execs.filter((e) => e[0] === "shutdown.exe");
M.shared["pixel-hq.power"] = "shutdown";
const e = new KanbanEngine();
await e.tick();
ok(!M.shared["pixel-hq.power"], "pilihan dari Herdr sebelumnya dibuang");
M.shared["pixel-hq.power"] = "hibernate";
M.agents = [{ address: "t1", pane: "p1", space: "s1", status: "working", program: { name: "Claude Code" } }];
await e.tick();
ok(M.shared["pixel-hq.power-status"].wait && !fired().length, "nunggu agent");
M.agents[0].status = "idle";
for (let i = 0; i * 3000 <= GRACE_MS + 3000; i++) { await e.tick(); now += 3000; }
ok(fired().length === 1 && j(fired()[0][1]) === j(["/h"]), `dijalankan sekali: ${fired().length}`);
ok(!M.shared["pixel-hq.power"] && !M.shared["pixel-hq.power-status"] && M.notes.some((n) => n.title.includes("Hibernate 2 menit")), "mati sendiri, ada peringatan");
M.onExec = () => ({ code: 1, stdout: "", stderr: "Hibernation is not enabled." });
M.shared["pixel-hq.power"] = "hibernate";
for (let i = 0; i * 3000 <= GRACE_MS + 3000; i++) { await e.tick(); now += 3000; }
await new Promise((r) => r());
ok(M.notes.some((n) => n.title === "Hibernate gagal" && n.body.includes("not enabled")), "gagal dikabari");

// simpan catatan: dikirim ke staf yang tadi kerja, komputer baru mati sesudah mereka selesai
const start = () => {
  reset(); M.platform = "windows"; M.execs = []; M.onExec = () => ({ code: 0, stdout: "", stderr: "" });
  M.agents = ["t1", "t2"].map((t) => ({ address: t, pane: t, space: "s1", status: "idle", program: { name: "Claude Code" } }));
  return new KanbanEngine();
};
const run = async (n, x) => { for (let i = 0; i < n; i++) { await x.tick(); now += 3000; } };
const sends = () => M.calls.filter((c) => c[0] === "send");
const WAIT = Math.ceil(GRACE_MS / 3000) + 2;
let g = start();
await g.tick();
M.shared["pixel-hq.note"] = true; M.shared["pixel-hq.power"] = "shutdown";
M.agents[0].status = "working"; await run(1, g); M.agents[0].status = "done";
await run(WAIT, g);
ok(j(sends()) === j([["send", "t1", NOTE_PROMPT]]) && !fired().length, `cuma yang kerja, belum mati: ${j(sends())}`);
M.agents[0].status = "working"; await run(WAIT, g);
ok(!fired().length && M.shared["pixel-hq.power-status"].wait.includes("nyimpen"), "nunggu selesai nyatet");
M.agents[0].status = "idle"; await run(1, g);
ok(!M.shared["pixel-hq.note"] && M.notes.some((n) => n.title === "Catatan sesi tersimpan") && !fired().length, "tersimpan");
await run(WAIT, g);
ok(fired().length === 1 && sends().length === 1, `baru dimatikan, gak disuruh nyatet lagi: ${fired().length} ${sends().length}`);

g = start(); await g.tick();
M.shared["pixel-hq.note"] = true;
await run(WAIT, g);
ok(!sends().length && M.shared["pixel-hq.power-status"].wait === "belum ada staf yang kerja", "belum ada yang kerja");
M.agents[1].status = "working"; await run(1, g); M.agents[1].status = "idle"; await run(WAIT, g);
M.files.set("/home/.local/state/pixel-hq/last/t2.json", j({ at: Math.floor(now / 1000), text: "Sudah dicatat." })); now += 20000; await run(1, g);
ok(sends().length === 1 && !M.shared["pixel-hq.note"] && !fired().length, "selesai kilat terbaca dari balasannya; catatan saja gak matiin");

for (const [why, spoil] of [["10 menit", () => { now += NOTE_LIMIT_MS + 1000; }], ["ketutup", () => { M.agents = []; }]]) {
  g = start(); await g.tick();
  M.shared["pixel-hq.note"] = true; M.shared["pixel-hq.power"] = "shutdown";
  M.agents[0].status = "working"; await run(1, g); M.agents[0].status = "idle"; await run(WAIT, g);
  spoil(); await run(WAIT, g);
  ok(!fired().length && !M.shared["pixel-hq.power"] && M.notes.some((n) => n.title === "Simpan catatan gagal"), `gagal (${why}): tetap nyala`);
}

g = start(); await g.tick(); M.hcCode = 1;
M.shared["pixel-hq.note"] = true; M.shared["pixel-hq.power"] = "shutdown";
M.agents[0].status = "working"; await run(1, g); M.agents[0].status = "idle"; await run(WAIT * 2, g);
ok(!fired().length && sends().length === 1 && !M.shared["pixel-hq.note"], "gagal kirim: tetap nyala");
Date.now = realNow;

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
