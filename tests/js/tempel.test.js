// Tes pratinjau gambar yang ditempel ke Claude Code (company-pane/tempel.js). Jalankan: sh tests/run-js.sh
import { M, reset, fsMock } from "./mock.js";
const T = await import("./tempel.js");

let failed = 0, passed = 0;
const ok = (c, m) => { if (c) passed++; else { failed++; print(`GAGAL: ${m}`); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const RULE = "─".repeat(100);
// layar Claude Code: balasan, lalu kotak input di antara dua garis, lalu baris status
const screen = (input, extra = "") => [
  "● Catatannya sudah saya simpan.",
  "  ─────────────── (garis di tengah balasan) ───────────────",
  "",
  "✻ Churned for 15s · done Rabu 14.44",
  RULE,
  ...(Array.isArray(input) ? input : [input]),
  RULE,
  "  Sonnet 5.5 · 16% context",
  "  ⏵⏵ auto mode on (shift+tab to cycle)",
  extra,
].join("\n");

// --- kotak input dan [Image #N]
ok(eq(T.imageIds(screen("❯ cek ini [Image #1] kenapa")), [1]), "satu gambar");
ok(eq(T.imageIds(screen("❯ [Image #2] dan [Image #1] lalu [Image #2]")), [1, 2]), "urut, tanpa kembar");
ok(eq(T.imageIds(screen("❯ ")), []), "kotak kosong = gak ada gambar");
ok(eq(T.imageIds(screen(["❯ teks panjang yang terlipat [Image", "  #12] lanjut"])), [12]), "tanda gambar terlipat di dua baris");
ok(eq(T.imageIds(screen(["❯ satu [Image #1]", "  dua [Image #3]"])), [1, 3]), "prompt beberapa baris");
ok(eq(T.imageIds(screen("❯ [Pasted text #1 +20 lines] [Image #1]")), [1]), "teks tempelan gak dihitung");
ok(eq(T.imageIds(screen("! ls [Image #1]")), [1]), "mode bash (!) tetap dibaca");
ok(T.imageIds(screen("  Do you want to proceed? [Image #1]")) === null, "bukan kotak input (dialog izin): null");
ok(T.imageIds("cuma output biasa\n[Image #1]\n") === null, "tanpa garis: null");
ok(T.imageIds(null) === null && T.imageIds("") === null, "layar kosong: null");
ok(eq(T.imageIds(screen("❯ halo", "[Image #4] di bawah kotak")), []), "di luar kotak input gak dihitung");
ok(eq(T.imageIds(`${RULE}\n❯ lama [Image #9]\n${RULE}\nlog\n${RULE}\n❯ baru [Image #1]\n${RULE}\n`), [1]), "yang dipakai kotak paling bawah");

// --- isClaude
ok(T.isClaude({ app: "claude-code" }) && T.isClaude({ program: { key: "claude", name: "Claude Code" } }), "Claude Code dikenali");
ok(!T.isClaude({ program: { key: "shell", name: "bash" } }) && !T.isClaude(null), "shell bukan Claude");

// --- ukuran gambar
const png = (w, h) => { const b = new Uint8Array(40); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  b.set([w >>> 24, (w >> 16) & 255, (w >> 8) & 255, w & 255, h >>> 24, (h >> 16) & 255, (h >> 8) & 255, h & 255], 16); return b; };
ok(eq(T.imageSize(png(1600, 317)), { w: 1600, h: 317 }), "PNG");
const gif = new Uint8Array(30); gif.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x40, 0x01, 0xf0, 0x00]);
ok(eq(T.imageSize(gif), { w: 320, h: 240 }), "GIF");
const jpg = new Uint8Array(60);
jpg.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);                      // APP0 panjang 16
jpg.set([0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0x20], 20); // SOF0: tinggi 600, lebar 800
ok(eq(T.imageSize(jpg), { w: 800, h: 600 }), "JPEG");
const bmp = new Uint8Array(30); bmp.set([0x42, 0x4d]); bmp.set([100, 0, 0, 0, 0x38, 0xff, 0xff, 0xff], 18);
ok(eq(T.imageSize(bmp), { w: 100, h: 200 }), "BMP (tinggi negatif = dari atas)");
ok(T.imageSize(new Uint8Array(40)) === null && T.imageSize(null) === null, "bukan gambar: null");

// --- fit
ok(eq(T.fit(1600, 317, 64, 24), { w: 64, h: 13 }), "gambar lebar dimuat di thumbnail");
ok(eq(T.fit(400, 1200, 64, 24), { w: 8, h: 24 }), "gambar tinggi dimuat di thumbnail");
ok(eq(T.fit(20, 10, 560, 380), { w: 20, h: 10 }), "gambar kecil gak diperbesar");
ok(eq(T.fit(0, 0, 64, 24), { w: 24, h: 24 }), "ukuran gak diketahui: kotak");

// --- text/uri-list
ok(eq(T.filesFrom("# komentar\r\nfile:///home/a/Foto%20Saya.png\r\nfile:///home/a/catatan.txt\n"), ["/home/a/Foto Saya.png"]), "uri-list: cuma gambar, %20 dibaca");
ok(eq(T.filesFrom("file:C:\\Users\\a\\x.JPG\nfile:/Users/a/y.webp"), ["C:\\Users\\a\\x.JPG", "/Users/a/y.webp"]), "file:<jalur> dari Windows/macOS");

// --- perintah salin clipboard per platform
const [lc, la] = T.captureCommand("linux", "/cfg/pixel-hq-tempel/a.png");
ok(lc === "sh" && la[0] === "-c" && la[3] === "/cfg/pixel-hq-tempel/a.png" && la[1].includes("xclip") && la[1].includes("wl-paste"), "Linux: sh dengan jalur sebagai argumen");
const [wc, wa] = T.captureCommand("windows", "C:/Users/o'neil/.config/herdr-app/pixel-hq-tempel/a.png");
ok(wc === "powershell.exe" && wa.includes("-STA") && wa[wa.length - 1].includes("$p='C:/Users/o''neil/"), "Windows: PowerShell STA, kutip tunggal di-escape");
const [mc, ma] = T.captureCommand("macos", "/x/a.png");
ok(mc === "osascript" && ma[ma.length - 1] === "/x/a.png" && ma.includes("on run argv"), "macOS: osascript dengan jalur sebagai argumen");

// --- alur: baca layar, salin dari clipboard, buang setelah dikirim
const DIR = "/cfg/pixel-hq-tempel";
const files = () => [...fsMock.files.keys()].filter((k) => k.startsWith(DIR + "/")).sort();
let clip = null;   // isi clipboard tiruan: { type, bytes } | { uris } | null
const exec0 = (cmd, args) => {
  if (cmd !== "sh") return { code: 1, stdout: "", stderr: "" };
  const f = args[3];
  if (clip?.bytes) { fsMock.files.set(f, clip.bytes); return { code: 0, stdout: `${clip.type}\n`, stderr: "" }; }
  if (clip?.uris) return { code: 3, stdout: clip.uris, stderr: "" };
  return { code: 2, stdout: "", stderr: "" };
};
reset(); fsMock.files.clear();
M.onExec = exec0;
const st = T.createTempel();

// pembacaan pertama: [Image #1] yang sudah ada cuma dicatat, clipboard gak dibaca
clip = { type: "image/png", bytes: png(9, 9) };
M.screens.t9 = screen("❯ lama [Image #1]");
ok(await T.scan(st, "t9", true, 1000) === true, "pembacaan pertama mencatat yang sudah ada");
let s = T.shotsOf(st, "t9");
ok(s.length === 1 && s[0].id === 1 && s[0].file === null && s[0].why === T.WHY.before, "yang sudah ada: tanpa pratinjau");
ok(M.execs.length === 0, "clipboard gak dibaca di pembacaan pertama");
ok(await T.scan(st, "t9", true, 1100) === false, "gak berubah: false");

// tempel gambar baru waktu panel fokus
clip = { type: "image/png", bytes: png(1600, 317) };
M.screens.t9 = screen("❯ lama [Image #1] baru [Image #2]");
ok(await T.scan(st, "t9", true, 1795659070180) === true, "gambar baru terdeteksi");
s = T.shotsOf(st, "t9");
ok(s.length === 2 && s[1].id === 2 && s[1].file === "pixel-hq-tempel/t9-2-1795659070180.png" && s[1].w === 1600 && s[1].h === 317, "gambar #2 disalin dari clipboard, ukurannya dibaca");
ok(eq(files(), [`${DIR}/t9-2-1795659070180.png`]), "satu file salinan");

// JPEG dari clipboard disimpan dengan ekstensinya
clip = { type: "image/jpeg", bytes: jpg };
M.screens.t9 = screen("❯ lama [Image #1] baru [Image #2] [Image #3]");
await T.scan(st, "t9", true, 1795659071000);
s = T.shotsOf(st, "t9");
ok(s[2].file === "pixel-hq-tempel/t9-3-1795659071000.jpg" && s[2].w === 800, "JPEG disimpan sebagai .jpg");
ok(!fsMock.files.has(`${DIR}/t9-3-1795659071000.png`), "file .png sementara dibuang");

// file yang disalin (uri-list) dipakai langsung
fsMock.files.set("/home/a/Foto Saya.png", png(50, 40));
clip = { uris: "file:///home/a/Foto%20Saya.png\n" };
M.screens.t9 = screen("❯ [Image #1] [Image #2] [Image #3] [Image #4]");
await T.scan(st, "t9", true, 1795659072000);
s = T.shotsOf(st, "t9");
ok(s[3].file === "pixel-hq-tempel/t9-4-1795659072000.png" && s[3].w === 50, "file gambar dari uri-list disalin");

// clipboard tanpa gambar: entri tanpa pratinjau, gak ada file sisa
clip = null;
M.screens.t9 = screen("❯ [Image #1] [Image #2] [Image #3] [Image #4] [Image #5]");
await T.scan(st, "t9", true, 1795659073000);
s = T.shotsOf(st, "t9");
ok(s[4].file === null && s[4].why === T.WHY.empty, "clipboard kosong: tanpa pratinjau");
ok(!files().some((f) => f.includes("-5-")), "gak ada file kosong yang tertinggal");

// panel gak fokus: [Image #N] baru gak menyalin clipboard
const before = M.execs.length;
clip = { type: "image/png", bytes: png(10, 10) };
M.screens.t9 = screen("❯ [Image #1] [Image #2] [Image #3] [Image #4] [Image #5] [Image #6]");
await T.scan(st, "t9", false, 1795659074000);
ok(M.execs.length === before && T.shotsOf(st, "t9")[5].why === T.WHY.away, "gak fokus: clipboard gak dibaca");

// dialog izin menutupi kotak input: gak ada yang dibuang
M.screens.t9 = "Do you want to proceed?\n❯ 1. Yes\n  2. No\n";
ok(await T.scan(st, "t9", true, 1795659075000) === false && T.shotsOf(st, "t9").length === 6, "kotak input gak kelihatan: pratinjau tetap");

// layar kosong (terminal baru mulai) atau hc read gagal: gak ada yang berubah
const saved = M.screens.t9; M.screens.t9 = "";
ok(await T.scan(st, "t9", true, 1795659075500) === false && T.shotsOf(st, "t9").length === 6, "layar kosong gak membuang pratinjau");
M.screens.t9 = saved;
const hc0 = M.onHc; M.onHc = () => { throw new Error("hc mati"); };
ok(await T.scan(st, "t9", true, 1795659075600) === false && T.shotsOf(st, "t9").length === 6, "hc gagal gak membuang pratinjau");
M.onHc = hc0;

// prompt dikirim: semua pratinjau dan filenya dibuang
M.screens.t9 = screen("❯ ");
ok(await T.scan(st, "t9", true, 1795659076000) === true, "prompt dikirim terdeteksi");
ok(T.shotsOf(st, "t9").length === 0 && files().length === 0, "pratinjau dan salinan dibuang");

// tanda gambar dihapus satu: cuma yang itu yang dibuang
clip = { type: "image/png", bytes: png(30, 30) };
M.screens.t9 = screen("❯ [Image #1] [Image #2]");
await T.scan(st, "t9", true, 1795659077000);
M.screens.t9 = screen("❯ [Image #2]");
await T.scan(st, "t9", true, 1795659078000);
ok(eq(T.shotsOf(st, "t9").map((x) => x.id), [2]) && eq(files(), [`${DIR}/t9-2-1795659077000.png`]), "hapus [Image #1] saja");

// salinan yatim lebih dari 12 jam dibuang waktu menyalin yang baru
fsMock.files.set(`${DIR}/t3-1-1795600000000.png`, png(1, 1));
fsMock.files.set(`${DIR}/t3-2-1795659000000.png`, png(1, 1));
M.screens.t9 = screen("❯ [Image #2] [Image #3]");
await T.scan(st, "t9", true, 1795659079000);
ok(!fsMock.files.has(`${DIR}/t3-1-1795600000000.png`) && fsMock.files.has(`${DIR}/t3-2-1795659000000.png`), "cuma salinan lebih dari 12 jam yang dibuang");

// xclip/wl-paste gak ada
M.onExec = () => ({ code: 4, stdout: "", stderr: "" });
M.screens.t9 = screen("❯ [Image #2] [Image #3] [Image #4]");
await T.scan(st, "t9", true, 1795659080000);
ok(T.shotsOf(st, "t9")[2].why === T.WHY.tool, "alat clipboard gak ada: pesannya jelas");

// forget: terminal ganti / Claude keluar
await T.forget(st, "t9");
ok(T.shotsOf(st, "t9").length === 0 && !st.seen.has("t9") && !files().some((f) => f.includes("/t9-")), "forget membuang pratinjau dan file");

// alamat mesin lain jadi nama file yang aman
M.onExec = exec0; clip = { type: "image/png", bytes: png(5, 5) };
M.screens["vps/t7"] = screen("❯ ");
await T.scan(st, "vps/t7", true, 1795659081000);
M.screens["vps/t7"] = screen("❯ [Image #1]");
await T.scan(st, "vps/t7", true, 1795659082000);
ok(T.shotsOf(st, "vps/t7")[0].file === "pixel-hq-tempel/vps_t7-1-1795659082000.png", "vps/t7 -> vps_t7");
await T.forget(st);
ok(st.shots.size === 0 && st.seen.size === 0, "forget() tanpa terminal membuang semuanya");

// --- [Pasted text #N +X lines]
ok(eq(T.textMarks(screen("❯ cek [Pasted text #1 +20 lines] dan [Image #2]")), [{ id: 1, lines: 20 }]), "teks tempelan dikenali");
ok(eq(T.textMarks(screen(["❯ [Pasted", "  text #3 +1", "  line] [Pasted text #2]"])), [{ id: 2, lines: null }, { id: 3, lines: 1 }]), "terlipat dan tanpa jumlah baris");
ok(T.textMarks(screen("  Do you want to proceed? [Pasted text #1 +2 lines]")) === null, "bukan kotak input: null");
ok(T.textMatches("a\nb\nc", 2) && T.textMatches("a\r\nb\r\nc\n", 2) && T.textMatches("satu baris panjang", null), "jumlah baris cocok (±1)");
ok(!T.textMatches("a\nb", 20) && !T.textMatches("", 0) && !T.textMatches(undefined, 0) && !T.textMatches("a\nb\nc", null), "jumlah baris beda: ditolak");

// --- biaya token gambar (contoh dari dokumentasi Vision)
const H = T.TIERS.high, S = T.TIERS.standard;
// 2000x1500: tabel dokumentasi menulis 1269x952, implementasi referensinya (Python resmi) memberi 1270x952; token sama, 1.564
ok(eq(T.visionSize(1920, 1080, S), { w: 1456, h: 819 }) && eq(T.visionSize(2000, 1500, S), { w: 1270, h: 952 }), "tier standar: 1920x1080 -> 1456x819, 2000x1500 -> 1270x952");
ok(T.visionCost(2000, 1500, 1, S).tokens === 1564, "2000x1500 tier standar: 1.564 token");
ok(eq(T.visionSize(1075, 1520, S), { w: 924, h: 1307 }), "tier standar: A4 tegak 1075x1520 -> 924x1307");
ok(eq(T.visionSize(3840, 2160, H), { w: 2576, h: 1449 }) && eq(T.visionSize(1920, 1080, H), { w: 1920, h: 1080 }), "tier tinggi: 4K -> 2576x1449, 1080p utuh");
let c = T.visionCost(3840, 2160, 500000, H);
ok(c.tokens === 4784 && c.resized && !c.tooWide && !c.tooHeavy, "4K: 4.784 token, diperkecil");
c = T.visionCost(1920, 1080, 1, H);
ok(c.tokens === 2691 && !c.resized, "1080p tier tinggi: 2.691 token");
ok(T.visionCost(200, 200, 1, S).tokens === 64 && T.visionCost(1000, 1000, 1, S).tokens === 1296 && T.visionCost(1920, 1080, 1, S).tokens === 1560, "tabel dokumentasi: 64, 1.296, 1.560");
ok(T.visionCost(9000, 100, 1, H).tooWide && T.visionCost(100, 100, 8 * 1024 * 1024, H).tooHeavy && !T.visionCost(100, 100, 7 * 1024 * 1024, H).tooHeavy, "lebih dari 8000 px / 10 MB base64 ditandai");
ok(T.visionCost(0, 0, 1, H) === null, "ukuran gak diketahui: null");
ok(T.tierOf("Opus 5.5") === H && T.tierOf("Opus 4.7") === H && T.tierOf("claude-haiku-5-5") === H && T.tierOf("") === H, "4.7 ke atas / gak diketahui: tier tinggi");
ok(T.tierOf("Sonnet 4.6") === S && T.tierOf("claude-haiku-4-5") === S && T.tierOf("Opus 4.6 (1M context)") === S && T.tierOf("claude-3-5-sonnet") === S, "model lama: tier standar");
ok(T.num(4784) === "4.784" && T.num(64) === "64" && T.num(1234567) === "1.234.567", "angka pakai titik ribuan");
ok(T.sizeText(512) === "512 B" && T.sizeText(420 * 1024) === "420 KB" && T.sizeText(1.5 * 1024 * 1024) === "1,5 MB", "ukuran file");

// --- alur teks tempelan: dibaca dari clipboard, dicek jumlah barisnya
reset(); fsMock.files.clear(); M.onExec = exec0;
const st2 = T.createTempel();
let clipText = "baris 1\nbaris 2\nbaris 3";
const readText = () => clipText;
M.screens.t5 = screen("❯ [Pasted text #1 +4 lines]");
await T.scan(st2, "t5", true, 2000, readText);
ok(T.shotsOf(st2, "t5")[0].kind === "text" && T.shotsOf(st2, "t5")[0].why === T.WHY.before, "teks yang sudah ada: tanpa pratinjau");
M.screens.t5 = screen("❯ [Pasted text #1 +4 lines] lalu [Pasted text #2 +2 lines] [Image #3]");
clip = { type: "image/png", bytes: png(40, 30) };
ok(await T.scan(st2, "t5", true, 1795659090000, readText) === true, "teks dan gambar baru terdeteksi");
let t5 = T.shotsOf(st2, "t5");
ok(eq(t5.map((x) => `${x.kind}${x.id}`), ["text1", "text2", "image3"]), "urut menurut nomor");
ok(t5[1].text === "baris 1\nbaris 2\nbaris 3" && t5[1].lines === 2 && t5[1].chars === 23 && !t5[1].cut, "isi teks #2 disimpan");
ok(t5[2].file === "pixel-hq-tempel/t5-3-1795659090000.png" && t5[2].bytes === 40, "gambar #3 tetap disalin, ukurannya dicatat");
clipText = "isi lain";
M.screens.t5 = screen("❯ [Pasted text #1 +4 lines] [Pasted text #2 +2 lines] [Image #3] [Pasted text #4 +9 lines]");
await T.scan(st2, "t5", true, 1795659091000, readText);
ok(T.shotsOf(st2, "t5")[3].text === null && T.shotsOf(st2, "t5")[3].why === T.WHY.changed, "jumlah baris gak cocok: gak ditampilkan");
clipText = undefined;
M.screens.t5 = screen("❯ [Pasted text #2 +2 lines] [Pasted text #5]");
await T.scan(st2, "t5", true, 1795659092000, readText);
t5 = T.shotsOf(st2, "t5");
ok(eq(t5.map((x) => `${x.kind}${x.id}`), ["text2", "text5"]) && t5[1].why === T.WHY.text, "yang dihapus dibuang; clipboard tanpa teks: alasannya jelas");
ok(!files().some((f) => f.includes("/t5-3-")), "file gambar #3 ikut dibuang");
await T.forget(st2);

// --- hotkey: simpan gambar clipboard ke pixel-hq-gambar/
const GDIR = "/cfg/pixel-hq-gambar";
fsMock.files.set(`${GDIR}/gambar-1795000000000.png`, png(1, 1));   // lebih dari seminggu
fsMock.files.set(`${GDIR}/gambar-1795600000000.png`, png(1, 1));
clip = { type: "image/png", bytes: png(300, 200) };
let sv = await T.saveClip(1795659100000);
ok(sv.path === `${GDIR}/gambar-1795659100000.png` && sv.w === 300 && sv.type === "image/png" && fsMock.files.has(sv.path), "gambar disimpan, jalurnya absolut");
ok(!fsMock.files.has(`${GDIR}/gambar-1795000000000.png`) && fsMock.files.has(`${GDIR}/gambar-1795600000000.png`), "file hotkey lebih dari seminggu dibuang");
fsMock.files.set("/home/a/Foto Saya.png", png(50, 40));
clip = { uris: "file:///home/a/Foto%20Saya.png\n" };
sv = await T.saveClip(1795659101000);
ok(sv.src === "/home/a/Foto Saya.png" && !fsMock.files.has(`${GDIR}/gambar-1795659101000.png`), "clipboard berisi file: pakai file aslinya, tanpa salinan");
clip = null;
ok((await T.saveClip(1795659102000)).why === T.WHY.empty, "clipboard tanpa gambar: alasannya jelas");

ok(T.quotePath("/home/a/.config/herdr-app/pixel-hq-gambar/gambar-1.png", "linux") === "/home/a/.config/herdr-app/pixel-hq-gambar/gambar-1.png", "jalur biasa gak dikutip");
ok(T.quotePath("/home/o'neil/x y.png", "macos") === "'/home/o'\\''neil/x y.png'", "spasi/kutip: dikutip ala shell");
ok(T.quotePath("C:/Users/Budi Santoso/x.png", "windows") === "\"C:\\Users\\Budi Santoso\\x.png\"" && T.quotePath("C:/u/x.png", "windows") === "C:\\u\\x.png", "Windows: garis miring balik, dikutip kalau ada spasi");
const [rc, ra] = T.restoreCommand("linux", "/cfg/pixel-hq-gambar/g.png", "image/png");
ok(rc === "sh" && ra[3] === "/cfg/pixel-hq-gambar/g.png" && ra[4] === "image/png" && ra[1].includes("sleep") && ra[1].includes("xclip") && ra[1].includes("wl-copy") && ra[1].includes(">/dev/null 2>&1 &"), "Linux: gambar dikembalikan ke clipboard di latar belakang");
const [wrc, wra] = T.restoreCommand("windows", "C:/x/o'k.png");
ok(wrc === "powershell.exe" && wra.includes("-STA") && wra[wra.length - 1].includes("FromFile('C:/x/o''k.png')"), "Windows: SetImage, kutip di-escape");
const [mrc, mra] = T.restoreCommand("macos", "/x/g.png");
ok(mrc === "osascript" && mra[mra.length - 1] === "/x/g.png", "macOS: osascript");

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
