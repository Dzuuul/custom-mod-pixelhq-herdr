// Pratinjau gambar yang ditempel ke Claude Code.
//
// Claude Code cuma menulis [Image #1] di kotak input dan membaca gambarnya sendiri dari clipboard (Ctrl+V di Herdr
// diteruskan apa adanya ke program), jadi gambarnya gak pernah lewat Herdr. Di sini header panel membaca layar
// terminalnya (hc read). Begitu ada [Image #N] baru di kotak input, gambar di clipboard saat itu juga disalin ke
// ~/.config/herdr-app/pixel-hq-tempel/ (image() cuma bisa membaca dari folder Herdr) dan ditampilkan di header.
// Salinannya dihapus begitu [Image #N] hilang dari kotak input (prompt dikirim atau tanda gambarnya dihapus).
// [Pasted text #N +X lines] diperlakukan sama: teksnya dibaca dari clipboard (cuma disimpan di memori) lalu dicek
// jumlah barisnya, biar yang ditampilkan memang teks yang ditempel.
// saveClip() dipakai hotkey "gambar jadi jalur file": gambar di clipboard disimpan ke pixel-hq-gambar/.
import { hc } from "herdr";
import * as fs from "fs/promises";
import { GRAB_WHY, abs, grab, openImage } from "./clipimg.js";

// dipakai tes dan header panel lewat modul ini
export { imageSize, fit, filesFrom, captureCommand } from "./clipimg.js";
import { psq } from "./clipimg.js";

export const DIR = "pixel-hq-tempel";
const KEEP_MS = 12 * 3600 * 1000;   // salinan yatim (Herdr ditutup sebelum prompt dikirim) dibuang setelah 12 jam

export const WHY = {
  before: "sudah ada sebelum Herdr memantau terminal ini",
  away: "ditempel waktu panel ini gak fokus",
  ...GRAB_WHY,
  changed: "isi clipboard sudah beda waktu dibaca",
  text: "teks di clipboard gak bisa dibaca",
};
const TEXT_MAX = 512 * 1024;   // teks tempelan yang disimpan di memori (karakter)

export const isClaude = (p) => /claude/i.test(`${p?.app ?? ""} ${p?.program?.key ?? ""} ${p?.program?.name ?? ""}`);

// Kotak input Claude Code: baris di antara dua garis ──── paling bawah, yang pertama diawali ❯ (! di mode bash).
// null kalau kotaknya gak kelihatan (dialog izin, menu, layar lain): yang sudah ada jangan diubah.
export function inputBox(screen) {
  const lines = String(screen ?? "").split("\n");
  const rules = [];
  for (let i = lines.length - 1; i >= 0 && rules.length < 2; i--) if (/^\s*─{8,}/.test(lines[i])) rules.push(i);
  if (rules.length < 2) return null;
  const body = lines.slice(rules[1] + 1, rules[0]);
  if (!body.length || !/^\s*[❯>!]/.test(body[0])) return null;
  // baris yang terlipat disambung tanpa spasi: "[Image" + "#2]" tetap ketemu
  return body.map((l) => l.trim()).join("");
}

// Nomor [Image #N] di kotak input, urut dan tanpa kembar. null = kotak input gak ketemu.
export function imageIds(screen) {
  const box = inputBox(screen);
  if (box === null) return null;
  const ids = new Set();
  for (const m of box.matchAll(/\[Image\s*#\s*(\d+)\s*\]/g)) ids.add(Number(m[1]));
  return [...ids].sort((a, b) => a - b);
}

// [Pasted text #N +X lines] di kotak input: [{ id, lines }] (lines null kalau Claude Code gak menulis jumlah baris).
// null = kotak input gak ketemu. Baris yang terlipat disambung tanpa spasi, jadi spasinya boleh hilang.
export function textMarks(screen) {
  const box = inputBox(screen);
  if (box === null) return null;
  const out = new Map();
  for (const m of box.matchAll(/\[Pasted\s*text\s*#\s*(\d+)(?:\s*\+\s*(\d+)\s*lines?)?\s*\]/g)) {
    const id = Number(m[1]);
    if (!out.has(id)) out.set(id, { id, lines: m[2] === undefined ? null : Number(m[2]) });
  }
  return [...out.values()].sort((a, b) => a.id - b.id);
}

// Teks dari clipboard cocok dengan [Pasted text #N +X lines]? Claude Code menghitung X = jumlah ganti baris.
export function textMatches(text, lines) {
  if (typeof text !== "string" || !text.length) return false;
  const n = (text.match(/\r\n|\r|\n/g) ?? []).length;
  return lines === null ? n <= 1 : Math.abs(n - lines) <= 1;
}



// Biaya gambar buat Claude (platform.claude.com/docs/en/build-with-claude/vision dan vision-coordinates):
// 1 token per petak 28x28 piksel. Gambar yang melewati batas tier diperkecil dulu (rasio tetap) sampai muat:
// tier tinggi (Claude 4.7 ke atas) 2576 px sisi terpanjang / 4784 token, tier standar 1568 px / 1568 token.
// Lebih dari 8000 px per sisi atau lebih dari 10 MB (base64) ditolak API.
export const TIERS = { high: { name: "tinggi", edge: 2576, tokens: 4784 }, standard: { name: "standar", edge: 1568, tokens: 1568 } };
export const API_EDGE = 8000;
export const API_B64 = 10 * 1024 * 1024;

// Tier dari nama model (label agent.model: "Opus 5.5", "Sonnet 4.6", "claude-haiku-4-5"). Gak diketahui: tinggi,
// karena model bawaan Claude Code sekarang semuanya 4.7 ke atas.
export function tierOf(model) {
  const m = /(\d+)(?:[.-](\d+))?/.exec(String(model ?? ""));
  if (!m) return TIERS.high;
  const major = Number(m[1]), minor = Number(m[2] ?? 0);
  return major < 4 || (major === 4 && minor < 7) ? TIERS.standard : TIERS.high;
}

const patches = (w, h) => Math.ceil(w / 28) * Math.ceil(h / 28);
// pembulatan setengah ke genap, sama dengan API (contoh resmi memakai round() Python)
const even = (v) => { const f = Math.floor(v); return v - f !== 0.5 ? Math.round(v) : f % 2 === 0 ? f : f + 1; };

// Ukuran yang benar-benar dilihat Claude (sebelum padding), persis algoritme di dokumentasi.
export function visionSize(w, h, tier = TIERS.high) {
  const fits = (a, b) => Math.ceil(a / 28) * 28 <= tier.edge && Math.ceil(b / 28) * 28 <= tier.edge && patches(a, b) <= tier.tokens;
  if (fits(w, h)) return { w, h };
  if (h > w) { const r = visionSize(h, w, tier); return { w: r.h, h: r.w }; }
  const ar = w / h;
  let lo = 1, hi = w;
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid, Math.max(even(mid / ar), 1))) lo = mid; else hi = mid;
  }
  return { w: lo, h: Math.max(even(lo / ar), 1) };
}

// { w, h, tokens, resized, tooWide, tooHeavy } buat gambar w x h berukuran `bytes`. null kalau ukurannya gak diketahui.
export function visionCost(w, h, bytes, tier = TIERS.high) {
  if (!(w > 0 && h > 0)) return null;
  const r = visionSize(w, h, tier);
  return {
    w: r.w, h: r.h, tokens: patches(r.w, r.h), resized: r.w !== w || r.h !== h,
    tooWide: Math.max(w, h) > API_EDGE, tooHeavy: bytes > 0 && Math.ceil(bytes / 3) * 4 > API_B64,
  };
}

// 4784 -> "4.784"; 1536000 B -> "1,5 MB"
export const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export function sizeText(n) {
  if (!(n >= 0)) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${num(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}



const safe = (s) => String(s).replace(/[^A-Za-z0-9_-]+/g, "_");

// Buang file di `dir` yang stempel waktunya (…-<ms>.<ext>) lebih tua dari keepMs.
async function prune(dir, keepMs, now) {
  const names = await fs.readdir(abs(dir)).catch(() => []);
  for (const n of names) {
    const ts = Number(/-(\d{10,})\.\w+$/.exec(n)?.[1]);
    if (ts && now - ts > keepMs) await fs.unlink(`${abs(dir)}/${n}`).catch(() => {});
  }
}



// Salin gambar di clipboard buat [Image #id] di terminal itu: { kind: "image", id, file, w, h, bytes } atau
// { kind: "image", id, file: null, why }.
export async function capture(terminal, id, now = Date.now()) {
  await fs.mkdir(abs(DIR), { recursive: true }).catch(() => {});
  await prune(DIR, KEEP_MS, now);
  const r = await grab(`${DIR}/${safe(terminal)}-${id}-${now}`);
  return { kind: "image", id, ...r };
}

// Teks buat [Pasted text #id +lines lines] dari clipboard (readText: () => string | undefined).
function grabText(mark, readText) {
  let text;
  try { text = readText?.(); } catch { text = undefined; }
  if (typeof text !== "string") return { kind: "text", ...mark, text: null, why: WHY.text };
  if (!textMatches(text, mark.lines)) return { kind: "text", ...mark, text: null, why: WHY.changed };
  const t = text.replace(/\r\n?/g, "\n");
  return { kind: "text", ...mark, text: t.slice(0, TEXT_MAX), chars: t.length, cut: t.length > TEXT_MAX };
}

export const createTempel = () => ({ shots: new Map(), seen: new Set() });
export const shotsOf = (st, terminal) => st.shots.get(terminal) ?? [];
const keyOf = (s) => `${s.kind ?? "image"}:${s.id}`;

// Buka salinan gambar di penampil gambar bawaan sistem.
export const openShot = (shot) => openImage(shot?.file);

const drop = (list) => Promise.all(list.filter((s) => s.file).map((s) => fs.unlink(abs(s.file)).catch(() => {})));

// Lupakan satu terminal (atau semuanya) dan hapus salinan gambarnya.
export async function forget(st, terminal) {
  const terms = terminal === undefined ? [...st.shots.keys()] : [terminal];
  for (const t of terms) { await drop(shotsOf(st, t)); st.shots.delete(t); if (terminal !== undefined) st.seen.delete(t); }
  if (terminal === undefined) st.seen.clear();
}

// Baca layar terminal lalu samakan pratinjau dengan [Image #N] dan [Pasted text #N] di kotak input.
// live: panelnya fokus dan jendela Herdr aktif, jadi tanda yang baru pasti baru saja ditempel.
// readText: pembaca teks clipboard (cx.read_from_clipboard). Pembacaan pertama tiap terminal cuma mencatat yang sudah
// ada. Mengembalikan true kalau ada yang berubah.
export async function scan(st, terminal, live, now = Date.now(), readText = null) {
  const r = await hc(["read", terminal, "--json"]).catch(() => null);
  if (!r || r.code !== 0) return false;
  let text = null;
  try { text = JSON.parse(r.stdout).text; } catch { return false; }
  const ids = imageIds(text), texts = textMarks(text);
  if (ids === null || texts === null) return false;
  const marks = [...ids.map((id) => ({ kind: "image", id })), ...texts.map((m) => ({ kind: "text", ...m }))];
  const want = new Set(marks.map(keyOf));
  const first = !st.seen.has(terminal);
  st.seen.add(terminal);
  const cur = shotsOf(st, terminal);
  const gone = cur.filter((s) => !want.has(keyOf(s)));
  const keep = cur.filter((s) => want.has(keyOf(s)));
  const fresh = marks.filter((m) => !cur.some((s) => keyOf(s) === keyOf(m)));
  if (!fresh.length && !gone.length) return false;
  for (const m of fresh) {
    const none = (why) => (m.kind === "text" ? { ...m, text: null, why } : { ...m, file: null, why });
    keep.push(first ? none(WHY.before) : !live ? none(WHY.away)
      : m.kind === "text" ? grabText(m, readText) : await capture(terminal, m.id, now));
  }
  keep.sort((a, b) => a.id - b.id || keyOf(a).localeCompare(keyOf(b)));
  if (keep.length) st.shots.set(terminal, keep); else st.shots.delete(terminal);
  await drop(gone);
  return true;
}


// --- hotkey "gambar jadi jalur file"
export const SAVE_DIR = "pixel-hq-gambar";
const SAVE_KEEP_MS = 7 * 24 * 3600 * 1000;   // file gambar dari hotkey disimpan seminggu

// Simpan gambar di clipboard ke pixel-hq-gambar/: { path (absolut), file, w, h, bytes, type } atau { why }.
// Clipboard berisi file yang disalin (bukan gambar): { src } tanpa membuat salinan, Herdr bisa menempelnya sendiri.
export async function saveClip(now = Date.now()) {
  await fs.mkdir(abs(SAVE_DIR), { recursive: true }).catch(() => {});
  await prune(SAVE_DIR, SAVE_KEEP_MS, now);
  const r = await grab(`${SAVE_DIR}/gambar-${now}`);
  if (!r.file) return { why: r.why };
  if (r.src) { await fs.unlink(abs(r.file)).catch(() => {}); return { src: r.src }; }
  return { ...r, path: abs(r.file) };
}

// Jalur file siap ditempel: dikutip kalau ada spasi atau karakter khusus shell.
export function quotePath(path, platform) {
  if (platform === "windows") {
    const p = String(path).replace(/\//g, "\\");
    return /[\s&()^%!'";,=]/.test(p) ? `"${p}"` : p;
  }
  const p = String(path);
  return /^[\w@%+=:,./~-]+$/.test(p) ? p : `'${p.replace(/'/g, `'\\''`)}'`;
}

// Perintah yang (setelah jeda sebentar, biar Herdr sempat menempel jalurnya) mengembalikan gambar ke clipboard.
const RESTORE_LINUX = `sleep 0.6
f=$1; t=$2; S=
command -v setsid >/dev/null 2>&1 && S=setsid
if [ -n "$DISPLAY" ] && command -v xclip >/dev/null 2>&1; then $S xclip -selection clipboard -t "$t" -i "$f" </dev/null >/dev/null 2>&1 &
elif [ -n "$WAYLAND_DISPLAY" ] && command -v wl-copy >/dev/null 2>&1; then $S wl-copy --type "$t" <"$f" >/dev/null 2>&1 &
else exit 4; fi
exit 0`;

export function restoreCommand(platform, file, type = "image/png") {
  if (platform === "windows") {
    return ["powershell.exe", ["-NoProfile", "-STA", "-NonInteractive", "-Command", [
      "$ErrorActionPreference='Stop'",
      "Start-Sleep -Milliseconds 600",
      "Add-Type -AssemblyName System.Windows.Forms,System.Drawing",
      `$i=[Drawing.Image]::FromFile(${psq(file)})`,
      "[Windows.Forms.Clipboard]::SetImage($i)",
      "$i.Dispose()",
    ].join("; ")]];
  }
  if (platform === "macos") {
    const lines = ["on run argv", "delay 0.6", "set the clipboard to (read (POSIX file (item 1 of argv)) as «class PNGf»)", "end run"];
    return ["osascript", [...lines.flatMap((l) => ["-e", l]), file]];
  }
  return ["sh", ["-c", RESTORE_LINUX, "sh", file, type]];
}
