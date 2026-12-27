// Tes fitur 3.9.2: kartu PERLU JAWABAN cuma nampilin pertanyaannya, dengan saran jawaban. Jalankan: sh tests/run-js.sh
import { M, reset } from "./mock.js";
import { KanbanEngine, questionOf, answerChoices } from "./kanban.js";
import { cardOf } from "./hp.js";

let failed = 0, passed = 0;
const ok = (c, m) => { if (c) passed++; else { failed++; print(`GAGAL: ${m}`); } };
const j = JSON.stringify, same = (a, b, m) => ok(j(a) === j(b), `${m}: ${j(a)}`);

const REAL = "Pengingat waktu layar sudah jadi di Manyar 1.12.0.\n## Cara kerjanya\n- **Hanya hiburan yang dihitung.** Instagram, TikTok.\n\nVersi 1.10.0, 1.11.0, dan 1.12.0 belum di-commit. Setelah Anda coba di HP dan cocok, boleh saya commit ketiganya lalu push ke `master`?";
same(questionOf(REAL), "Setelah Anda coba di HP dan cocok, boleh saya commit ketiganya lalu push ke master?", "pertanyaannya aja");
same(answerChoices(REAL), ["Ya, lanjut", "Gak usah"], "tanya di tengah kalimat");
same(questionOf("Udah beres semua di branch fitur.\n\nLanjut?"), "Udah beres semua di branch fitur.\nLanjut?", "pendek: bawa konteks");
same(questionOf("Versi 3.9.1 siap. Lanjut?"), "Versi 3.9.1 siap. Lanjut?", "pendek di baris yang sama");
same(questionOf("Ada dua cara:\n1. **Refactor** modulnya\n2. Tambal cepat\n\nPilih yang mana?"), "1. Refactor modulnya\n2. Tambal cepat\nPilih yang mana?", "pilihan ikut");
same(questionOf("Selesai. Mau saya commit perubahannya sekarang? Atau tunggu dulu sampai dites?"), "Mau saya commit perubahannya sekarang? Atau tunggu dulu sampai dites?", "dua pertanyaan");
same(questionOf("- **Mau saya pasang di Windows dan WSL?**"), "Mau saya pasang di Windows dan WSL?", "markdown dibuang");
same(questionOf(""), "", "kosong");
ok(questionOf(`${"a".repeat(5000)}?`).length <= 600, "dibatasi");

same(answerChoices("Untuk screen time, apakah Anda setuju, dan berapa batas hiburan per hari yang wajar?"), ["Pakai saranmu aja"], "minta angka");
same(answerChoices("Mau nama apa?"), ["Pakai saranmu aja"], "minta isian");
same(answerChoices("Apa mau lanjut?"), ["Ya, lanjut", "Gak usah"], "apa di depan = ya/gak");
same(answerChoices("Gimana kalau aku commit sekarang?"), ["Ya, lanjut", "Gak usah"], "gimana kalau");
same(answerChoices("Kalau sudah dicoba, mau pakai Postgres atau SQLite?"), ["Postgres", "SQLite"], "atau di tengah kalimat");
same(answerChoices("Should I merge when the tests pass?"), ["Ya, lanjut", "Gak usah"], "when di tengah bukan isian");
same(answerChoices("Ada lagi yang bisa dibantu?"), [], "basa-basi");

// mesin
const FILE = "/cfg/pixel-hq-kanban.json", LAST = "/home/.local/state/pixel-hq/last/t1.json";
const task = (o) => ({ id: "x", title: "T", detail: "", space: "s1", column: "doing", created: 1, order: 1, agent: "t1", seen: true, ...o });
const start = (t) => { reset(); M.files.set(FILE, j({ tasks: [t] })); M.agents = [{ address: "t1", pane: "p1", space: "s1", status: "idle", title: "Claude", program: { name: "Claude Code" }, app: "Claude" }]; };
const card = () => JSON.parse(M.files.get(FILE)).tasks[0];
start(task({ asking: true, askingSince: Date.now(), sentAt: Date.now() - 5000, result: REAL, resultAt: 77 }));
await new KanbanEngine().tick();
ok(card().question?.startsWith("Setelah Anda coba") && card().choices.length === 2, `kartu lama dilengkapi: ${j(card())}`);
ok(cardOf(card(), false).q === card().question, "HP dapat pertanyaannya aja");

// balasan panjang sekali: pertanyaannya di ujung tetap kebaca
start(task({ sentAt: Date.now() - 5000, resultWanted: true, notifyDone: true, column: "done", finishedAt: Date.now() }));
M.files.set(LAST, j({ at: Math.floor(Date.now() / 1000), text: `Awal. ${"isi panjang. ".repeat(600)}\n\nVersi 1.0 siap. Boleh saya push ke master sekarang?` }));
await new KanbanEngine().tick();
const c = card();
ok(c.asking && c.question === "Boleh saya push ke master sekarang?" && c.result.startsWith("Awal.") && c.result.endsWith("sekarang?") && c.result.length <= 4000, `balasan panjang: ${c.asking} ${c.question} ${c.result?.length}`);
ok(M.notes.some((n) => n.title === "Staf nanya balik" && n.body === "T: Boleh saya push ke master sekarang?"), "notifikasi: pertanyaannya");

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
