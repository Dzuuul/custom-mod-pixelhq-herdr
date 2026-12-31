// Tes SAMPAH kanban: hapus, pulihkan, kedaluwarsa. Jalankan: sh tests/run-js.sh
import GLib from "gi://GLib";
import { trashTasks, purgeTrash, mergeInto, patchOf, RUNTIME, TRASH_DAYS } from "./kanban.js";

const src = new TextDecoder().decode(GLib.file_get_contents(ARGV[0])[1]);
const grab = (start, end) => { const a = src.indexOf(start), b = src.indexOf(end, a); if (a < 0 || b < 0) throw new Error(`gak ketemu: ${start}`); return src.slice(a, b + end.length); };
const code = [grab("const RUNTIME = [", "];"), grab("const TRASH_DAYS =", "\n"), grab("const trashOf =", "\n"), grab("const everyTask =", "\n"), grab("function trashTasks(", "\n}"),
  grab("const HALF_DONE =", "\n"), grab("function restoreTasks(", "\n}"), grab("function nextRun(", "\n}")].join("\n");
const ui = new Function(`${code}\nreturn { TRASH_DAYS, everyTask, trashTasks, restoreTasks };`)();

let failed = 0, passed = 0;
const ok = (c, m) => { if (c) passed++; else { failed++; print(`GAGAL: ${m}`); } };
const json = JSON.stringify, clone = (x) => JSON.parse(json(x));
const DAY = 86400000, now = Date.now();
const board = () => ({ tasks: [{ id: "a", title: "A", column: "todo" }, { id: "b", title: "B", column: "todo", after: "a", afterTitle: "A", carry: true }] });

ok(ui.TRASH_DAYS === TRASH_DAYS && TRASH_DAYS === 30, "30 hari di dialog dan mesin");
const x = board(), y = board();
ui.trashTasks(x, ["a"], now); trashTasks(y, ["a"], now);
ok(json(x) === json(y), "trashTasks dialog sama dengan mesin");
ok(x.tasks.length === 1 && !("after" in x.tasks[0]) && x.trash[0].deletedAt === now && ui.everyTask(x).length === 2, "masuk Sampah, yang nunggu dilepas");
ok(ui.restoreTasks(x, ["a"], now) === 1 && !x.trash.length && x.tasks[0].after === "a" && x.tasks[0].carry === true, "dipulihkan dan tersambung lagi");
ok(!("deletedAt" in x.tasks[1]) && !("waiters" in x.tasks[1]) && ui.restoreTasks(x, ["a"], now) === 0, "penanda Sampah dibuang; dua kali gak didobel");

// yang lagi jalan masuk Antrean, pekerjaan setengah jalan dan jadwal lewat gak jalan sendiri
const r = { tasks: [
  { id: "j", column: "doing", sentAt: 5, agent: "t1", restore: ["/model"] },
  { id: "s", column: "todo", startAt: now - 1, atTime: "01:00" },
  { id: "u", column: "todo", startAt: now - 1, atTime: "01:00", repeat: "hari" },
  { id: "d", column: "done", finishedAt: 5, mergeWanted: true }] };
ui.trashTasks(r, ["j", "s", "u", "d"], now); ui.restoreTasks(r, ["j", "s", "u", "d"], now);
const get = (id) => r.tasks.find((t) => t.id === id);
ok(get("j").column === "todo" && !RUNTIME.some((k) => k in get("j")) && !get("j").restore, "yang lagi jalan masuk Antrean");
ok(!get("s").startAt && get("u").startAt > now, "jadwal lewat gak langsung jalan");
ok(get("d").column === "done" && get("d").finishedAt === 5 && !get("d").mergeWanted, "selesai tetap selesai, gabung batal");

const old = { tasks: [], trash: [{ id: "o", deletedAt: now - 30 * DAY }, { id: "n", deletedAt: now - 29 * DAY }] };
ok(purgeTrash(old, now) && old.trash.map((t) => t.id).join() === "n" && !purgeTrash(old, now) && !purgeTrash({ tasks: [] }, now), "dibuang tepat 30 hari");

// hapus dari HP waktu papannya barusan ditulis dialog: tetap masuk Sampah lengkap dengan waiters
const fresh = board(), mine = board(), before = clone(mine.tasks);
trashTasks(mine, ["a"], now);
const m = mergeInto(fresh, [{ id: "b", before: before[1], patch: patchOf(before[1], mine.tasks[0]) }], [], null, ["a"], mine.trash);
ok(m.tasks.length === 1 && m.trash[0].id === "a" && m.trash[0].waiters?.[0].id === "b", "konflik tulis: Sampah dan waiters selamat");

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
