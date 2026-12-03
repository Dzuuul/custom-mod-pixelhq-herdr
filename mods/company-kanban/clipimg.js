// Gambar dari clipboard atau file, disalin ke folder Herdr biar bisa ditampilkan dengan image().
// SALINAN SAMA PERSIS ada di company-pane/clipimg.js dan company-kanban/clipimg.js (mod gak bisa saling impor;
// tests/check_repo.py memastikan keduanya sama). Ubah yang satu, salin ke yang lain.
import { exec, appHome, window } from "herdr";
import * as fs from "fs/promises";

export const MAX_BYTES = 40 * 1024 * 1024;
export const IMG_EXT = /\.(png|jpe?g|gif|webp|bmp)$/i;
export const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/bmp": "bmp" };

export const GRAB_WHY = {
  empty: "clipboard gak berisi gambar (mungkin dari file yang di-drag)",
  tool: "butuh xclip atau wl-paste buat menyalin gambar dari clipboard",
  fail: "gagal menyalin gambar dari clipboard",
};

export const abs = (rel) => `${appHome()}/${rel}`;

// Ukuran gambar dari header-nya (PNG, GIF, JPEG, BMP). null kalau gak kenal.
export function imageSize(b) {
  if (!b || b.length < 26) return null;
  const be16 = (i) => (b[i] << 8) | b[i + 1];
  const be32 = (i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  const le32 = (i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24));
  const ok = (w, h) => (w > 0 && h > 0 ? { w, h } : null);
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return ok(be32(16), be32(20));
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return ok(b[6] | (b[7] << 8), b[8] | (b[9] << 8));
  if (b[0] === 0x42 && b[1] === 0x4d) return ok(le32(18), Math.abs(le32(22)));
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return ok(be16(i + 7), be16(i + 5));
      i += 2 + be16(i + 2);
    }
  }
  return null;
}

// Muat di maxW x maxH tanpa diperbesar. Ukuran gak diketahui: kotak maxH x maxH.
export function fit(w, h, maxW, maxH) {
  if (!(w > 0 && h > 0)) return { w: Math.min(maxW, maxH), h: Math.min(maxW, maxH) };
  const k = Math.min(maxW / w, maxH / h, 1);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

// Jalur file dari text/uri-list (file:///a%20b.png), atau dari "file:C:\x.png" (Windows/macOS).
export function filesFrom(text) {
  const out = [];
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l.startsWith("#")) continue;
    if (/^file:\/\//i.test(l)) {
      try { out.push(decodeURIComponent(l.replace(/^file:\/\/(localhost)?/i, ""))); } catch {}
    } else if (/^file:/i.test(l)) out.push(l.slice(5));
  }
  return out.filter((f) => IMG_EXT.test(f));
}

// Perintah yang menyalin gambar di clipboard ke `file`. Keluar 0 + jenis gambar di stdout = file ditulis;
// 3 + daftar file (text/uri-list atau file:<jalur>) = yang disalin file, bukan gambar; 2 = kosong; 4 = alat gak ada.
// Linux: xclip dulu kalau ada X/XWayland (wl-paste di GNOME butuh fokus jendela sebentar), lalu wl-paste.
const LINUX = `f=$1
if [ -n "$DISPLAY" ] && command -v xclip >/dev/null 2>&1; then
  types=$(xclip -selection clipboard -t TARGETS -o 2>/dev/null); get() { xclip -selection clipboard -t "$1" -o 2>/dev/null; }
elif [ -n "$WAYLAND_DISPLAY" ] && command -v wl-paste >/dev/null 2>&1; then
  types=$(wl-paste --list-types 2>/dev/null); get() { wl-paste --type "$1" 2>/dev/null; }
else exit 4; fi
for t in image/png image/jpeg image/jpg image/gif image/webp image/bmp; do
  if printf '%s\\n' "$types" | grep -qx "$t"; then get "$t" > "$f" && [ -s "$f" ] && { echo "$t"; exit 0; }; fi
done
if printf '%s\\n' "$types" | grep -qx 'text/uri-list'; then get text/uri-list | head -c 65536; exit 3; fi
exit 2`;

const MAC = [
  "on run argv",
  "try",
  "set d to (the clipboard as «class PNGf»)",
  "set fp to open for access (POSIX file (item 1 of argv)) with write permission",
  "set eof fp to 0",
  "write d to fp",
  "close access fp",
  "return \"image/png\"",
  "end try",
  "try",
  "return \"file:\" & POSIX path of (the clipboard as «class furl»)",
  "end try",
  "return \"\"",
  "end run",
];

export const psq = (s) => `'${String(s).replace(/'/g, "''")}'`;
const WIN = (file) => [
  "$ErrorActionPreference='Stop'",
  "Add-Type -AssemblyName System.Windows.Forms,System.Drawing",
  `$p=${psq(file)}`,
  "if ([Windows.Forms.Clipboard]::ContainsImage()) { [Windows.Forms.Clipboard]::GetImage().Save($p,[Drawing.Imaging.ImageFormat]::Png); 'image/png'; exit 0 }",
  "if ([Windows.Forms.Clipboard]::ContainsFileDropList()) { foreach ($x in [Windows.Forms.Clipboard]::GetFileDropList()) { 'file:' + $x }; exit 3 }",
  "exit 2",
].join("; ");

export function captureCommand(platform, file) {
  if (platform === "windows") return ["powershell.exe", ["-NoProfile", "-STA", "-NonInteractive", "-Command", WIN(file)]];
  if (platform === "macos") return ["osascript", [...MAC.flatMap((l) => ["-e", l]), file]];
  return ["sh", ["-c", LINUX, "sh", file]];
}

export async function measure(file) {
  const bytes = await fs.readFile(abs(file)).catch(() => null);
  if (!bytes || !bytes.length) return null;
  return { file, ...(imageSize(bytes) ?? {}), bytes: bytes.length };
}

// Salin gambar di clipboard ke `${base}.<ext>` (relatif ke folder Herdr). Selalu mengembalikan satu hasil:
// { file, w, h, bytes, type } kalau berhasil (src = jalur aslinya kalau clipboard berisi file, bukan gambar),
// { file: null, why } kalau gak.
export async function grab(base) {
  const platform = window()?.platform ?? "linux";
  const first = `${base}.png`;
  const fail = async (why, keep) => {
    if (keep !== first) await fs.unlink(abs(first)).catch(() => {});   // sisa percobaan yang gagal
    if (keep) await fs.unlink(abs(keep)).catch(() => {});
    return { file: null, why };
  };
  const done = async (file, type, src) => {
    const m = await measure(file);
    return m ? { ...m, type, ...(src ? { src } : {}) } : fail(GRAB_WHY.fail, file);
  };
  const [cmd, args] = captureCommand(platform, abs(first));
  const r = await exec(cmd, args, { timeout: 8000 }).catch(() => null);
  if (!r) return fail(platform === "linux" ? GRAB_WHY.tool : GRAB_WHY.fail);
  const out = String(r.stdout ?? "").trim();
  let code = r.code;
  if (code === 0 && EXT[out]) {
    if (EXT[out] === "png") return done(first, out);
    // jenis lain disimpan dengan ekstensinya sendiri, biar pemuat gambar Herdr gak salah tebak
    const bytes = await fs.readFile(abs(first)).catch(() => null);
    if (!bytes || !bytes.length) return fail(GRAB_WHY.fail);
    const file = `${base}.${EXT[out]}`;
    try { await fs.writeFile(abs(file), bytes); } catch { return fail(GRAB_WHY.fail, file); }
    await fs.unlink(abs(first)).catch(() => {});
    return done(file, out);
  }
  if (code === 0 && out.startsWith("file:")) code = 3;   // macOS: clipboard berisi file dari Finder
  if (code === 3) {
    for (const src of filesFrom(out)) {
      const bytes = await fs.readFile(src).catch(() => null);
      if (!bytes || !bytes.length || bytes.length > MAX_BYTES) continue;
      const ext = src.split(".").pop().toLowerCase();
      const file = `${base}.${ext}`;
      try { await fs.writeFile(abs(file), bytes); } catch { continue; }
      if (file !== first) await fs.unlink(abs(first)).catch(() => {});
      return done(file, `image/${ext === "jpg" ? "jpeg" : ext}`, src);
    }
    return fail(GRAB_WHY.empty);
  }
  return fail(code === 4 ? GRAB_WHY.tool : code === 2 || (platform === "macos" && !out) ? GRAB_WHY.empty : GRAB_WHY.fail);
}

// Salin file gambar (dari drag-drop atau pemilih file) ke `${base}.<ext>`: { file, w, h, bytes } atau { file: null, why }.
export async function copyImage(src, base) {
  const ext = /\.(\w+)$/.exec(String(src))?.[1]?.toLowerCase();
  if (!ext || !IMG_EXT.test(`.${ext}`)) return { file: null, why: "bukan file gambar (png, jpg, gif, webp, bmp)" };
  const bytes = await fs.readFile(src).catch(() => null);
  if (!bytes || !bytes.length) return { file: null, why: "file-nya gak kebaca" };
  if (bytes.length > MAX_BYTES) return { file: null, why: "file-nya kebesaran (lebih dari 40 MB)" };
  const file = `${base}.${ext === "jpeg" ? "jpg" : ext}`;
  try { await fs.writeFile(abs(file), bytes); } catch { return { file: null, why: "gagal menyalin file-nya" }; }
  return (await measure(file)) ?? { file: null, why: "gagal menyalin file-nya" };
}

// Buka gambar (jalur relatif ke folder Herdr) di penampil gambar bawaan sistem.
export function openImage(file) {
  if (!file) return;
  const platform = window()?.platform ?? "linux";
  const path = abs(file);
  const [cmd, args] = platform === "windows" ? ["explorer.exe", [path.replace(/\//g, "\\")]] : platform === "macos" ? ["open", [path]] : ["xdg-open", [path]];
  exec(cmd, args, { timeout: 10000 }).catch(() => {});
}
