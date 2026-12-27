// Sesudah semua agent kelar: staf disuruh nyimpen catatan sesi (shared "pixel-hq.note"), lalu komputer
// dihibernate atau dimatikan (shared "pixel-hq.power"). Pilihannya di dialog kanban, dijalankan mesin kanban.
// Di sini cuma hitungannya.
export const GRACE_MS = 2 * 60000; // harus sepi selama ini dulu; sekaligus waktu buat membatalkan
const STALL_MS = 60000; // mesinnya sempat berhenti selama ini (komputer ditidurkan sendiri): hitungan diulang
export const POWER = { hibernate: "Hibernate", shutdown: "Shutdown" };
const STEPS = { ...POWER, note: "Simpan catatan" }; // "note": cuma nyimpen catatan, komputer tetap nyala
export const NOTE_LIMIT_MS = 10 * 60000; // staf belum selesai nyatet selama ini: dianggap gagal, komputer dibiarkan nyala
export const NOTE_PROMPT = "Simpan catatan update ini supaya anda ingat sesi ini meskipun komputer/laptop pernah dimatikan, jadi kapanpun bisa dilanjutkan";

// Kenapa belum boleh, atau "" kalau semuanya udah kelar.
export function powerBusy(tasks, agents) {
  const n = (status) => agents.filter((a) => a.status === status).length;
  if (n("working")) return `${n("working")} agent masih kerja`;
  if (n("blocked")) return `${n("blocked")} agent nunggu jawaban kamu`;
  const doing = tasks.filter((t) => t.column === "doing" && !t.failed).length;
  if (doing) return `${doing} task belum kelar`;
  if (tasks.some((t) => t.merging || t.mergeWanted || t.dropWanted != null || t.prWanted || t.prBusy || t.splitWanted || t.impactWanted || t.resultWanted || t.restore?.length)) return "kanban masih beres-beres";
  return "";
}

// Satu putaran. `prev` = hasil putaran sebelumnya. { wait } belum boleh, { at } hitung mundur, { fire } jalankan sekarang.
export function powerStep(prev, kind, now, busy) {
  if (!STEPS[kind]) return null;
  if (busy) return { kind, seen: now, wait: busy };
  if (!prev?.at || prev.kind !== kind || now - prev.seen > STALL_MS) return { kind, seen: now, at: now + GRACE_MS, started: true };
  return { kind, seen: now, at: prev.at, fire: now >= prev.at };
}

// Perintahnya per sistem. Tanpa paksa: program yang punya isian belum disimpan masih bisa menahan shutdown.
export function powerCommand(kind, platform) {
  const win = kind === "hibernate" ? ["/h"] : ["/s", "/t", "0"];
  if (platform === "windows") return ["shutdown.exe", win];
  if (platform === "macos") return kind === "hibernate" ? ["pmset", ["sleepnow"]] : ["osascript", ["-e", 'tell application "System Events" to shut down']];
  // Herdr Linux di dalam WSL: yang dimatikan Windows-nya
  return ["sh", ["-c", `if grep -qi microsoft /proc/version 2>/dev/null; then exec /mnt/c/Windows/System32/shutdown.exe ${win.join(" ")}; fi; exec systemctl ${kind === "hibernate" ? "hibernate" : "poweroff"}`]];
}
