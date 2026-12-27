// Penghubung ke aplikasi HP (folder android/ di repo): papan kanban dikirim ke HP, dan jawaban/STOP/KELAR dari HP
// masuk ke mesin kanban. Jalurnya server ntfy (bawaan https://ntfy.sh), jadi gak perlu buka port atau satu jaringan.
//
// Semua isinya dienkripsi dari ujung ke ujung: server ntfy cuma melihat teks acak. Kuncinya kode hubung (128 bit) yang
// dibuat di sini dan diketik sekali di HP. Topik dan kunci tiap arah diturunkan dari kode itu, jadi siapa pun yang gak
// punya kodenya gak bisa membaca papan atau menyuruh agent.
//   segel = nonce(16) || isi XOR HMAC-SHA256(kunciIsi, nonce || nomor blok) || HMAC-SHA256(kunciTanda, nonce || isi)[0..16]
// Sama dengan android/src/id/pixelhq/hp/Crypt.java (tests/js/v30.test.js dan android/tes.sh memakai contoh yang sama).
// SHA-256 dan base64-nya dihitung sendiri di sini, JANGAN diganti bawaan Herdr:
// - webcrypto.subtle: di Herdr 0.1.18 satu panggilan importKey bikin seluruh aplikasinya crash.
// - createHash().update(byte) dan Buffer.toString(): di Herdr 0.1.21 Windows byte-nya dianggap kosong, tanpa error.
//
// Pesan lama yang dikirim ulang (oleh server atau orang lain) gak berbahaya: tiap perintah terikat ke satu keadaan kartu
// (stampOf), dan yang bisa menyalakan agent atau mengubah repo (FRESH) juga cuma berlaku sekali dan sehari.
import { randomBytes } from "crypto";
import { WebSocket } from "websocket";

export const HP_SERVER = "https://ntfy.sh";
const MAX_BODY = 4096;                 // batas satu pesan ntfy
export const MAX_PLAIN = Math.floor(MAX_BODY / 4) * 3 - 32; // setelah base64, nonce, dan tanda
const SILENT_MS = 150000;              // ntfy.sh cuma kirim ping (gak kelihatan dari sini), jadi yang diam selama ini disambung ulang
const OPEN_MS = 30000;                 // nyambung lebih lama dari ini = gagal
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // base32 Crockford: tanpa I, L, O, U

const utf8 = (s) => Buffer.from(String(s), "utf8");
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
// 32 bit pertama pecahan akar pangkat `p` dari 64 bilangan prima pertama: tetapan SHA-256 (FIPS 180-4)
const PRIMES = [];
for (let n = 2; PRIMES.length < 64; n++) if (PRIMES.every((p) => n % p)) PRIMES.push(n);
const frac = (x) => ((x - Math.floor(x)) * 4294967296) | 0;
const K256 = Int32Array.from(PRIMES, (p) => frac(Math.cbrt(p))), H256 = Int32Array.from(PRIMES.slice(0, 8), (p) => frac(Math.sqrt(p)));
// Lanjutkan hash dari keadaan `from` atas blok-blok 64 byte di `m`
function blocks(from, m) {
  const h = Int32Array.from(from), w = new Int32Array(64);
  for (let at = 0; at < m.length; at += 64) {
    for (let i = 0; i < 16; i++) { const j = at + i * 4; w[i] = (m[j] << 24) | (m[j + 1] << 16) | (m[j + 2] << 8) | m[j + 3]; }
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15], y = w[i - 2];
      w[i] = w[i - 16] + w[i - 7] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10));
    }
    let [a, b, c, d, e, f, g, z] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (z + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0;
      const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      z = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += z;
  }
  return h;
}
// Blok penutup SHA-256. done: byte yang udah masuk ke keadaan `from` sebelumnya.
function finish(from, done, msg) {
  const n = msg.length, m = new Uint8Array(((n + 72) >> 6) << 6), out = new Uint8Array(32);
  m.set(msg); m[n] = 0x80;
  for (let i = 0, bits = (done + n) * 8; i < 4; i++) m[m.length - 1 - i] = bits >>> (8 * i);
  const h = blocks(from, m);
  for (let i = 0; i < 32; i++) out[i] = h[i >> 2] >>> (24 - 8 * (i & 3));
  return out;
}
export const sha256 = (...parts) => finish(H256, 0, join(...parts));
// HMAC dengan satu kunci: blok kuncinya dihitung sekali, penting buat xor() yang memanggilnya tiap 32 byte
function hmacWith(key) {
  const k = new Uint8Array(64);
  k.set(key.length > 64 ? sha256(key) : key);
  const inner = blocks(H256, k.map((b) => b ^ 0x36)), outer = blocks(H256, k.map((b) => b ^ 0x5c));
  return (...parts) => finish(outer, 64, finish(inner, 64, join(...parts)));
}
export const hmac = (key, ...parts) => hmacWith(key)(...parts);
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function base64(b) {
  let s = "";
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < b.length ? B64[n & 63] : "=");
  }
  return s;
}
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

// Kode hubung: 16 byte jadi 26 huruf base32 + 2 huruf pemeriksa (salah ketik ketahuan di HP), dibagi per 4 huruf.
export function codeOf(master) {
  let bits = "";
  for (const b of master) bits += b.toString(2).padStart(8, "0");
  bits = bits.padEnd(130, "0");
  let s = "";
  for (let i = 0; i < 130; i += 5) s += ALPHABET[parseInt(bits.slice(i, i + 5), 2)];
  const c = sha256(master);
  return (s + ALPHABET[c[0] & 31] + ALPHABET[c[1] & 31]).replace(/(.{4})(?=.)/g, "$1-");
}
export const newCode = () => codeOf(randomBytes(16));
// "XXXX-…" atau "XXXX-…@https://ntfy.punyaku.com" jadi { master, server }. null = kodenya salah.
export function parseCode(text) {
  const [code, server] = String(text ?? "").trim().split("@");
  const s = code.toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-Z]/g, "");
  if (s.length !== 28 || [...s].some((ch) => !ALPHABET.includes(ch))) return null;
  const bits = [...s.slice(0, 26)].map((ch) => ALPHABET.indexOf(ch).toString(2).padStart(5, "0")).join("");
  const master = new Uint8Array(16);
  for (let i = 0; i < 16; i++) master[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  if (codeOf(master).replace(/-/g, "") !== s) return null;
  if (server !== undefined && !/^https?:\/\/[\w.:-]+$/.test(server)) return null;
  return { master, server: server ?? HP_SERVER };
}

// Kunci dan topik satu arah. dir: "pc" (dari komputer ke HP), "hp" (dari HP ke komputer), atau "foto" (lampiran dari HP).
export function channel(master, dir) {
  return { topic: `phq${hex(hmac(master, utf8(`topik ${dir}`))).slice(0, 32)}`, enc: hmac(master, utf8(`isi ${dir}`)), mac: hmac(master, utf8(`tanda ${dir}`)) };
}
function xor(key, nonce, data) {
  const out = new Uint8Array(data.length), n = new Uint8Array(4), mac = hmacWith(key);
  for (let at = 0, i = 0; at < data.length; at += 32, i++) {
    n[0] = i >>> 24; n[1] = i >>> 16; n[2] = i >>> 8; n[3] = i;
    const block = mac(nonce, n);
    for (let j = 0; j < 32 && at + j < data.length; j++) out[at + j] = data[at + j] ^ block[j];
  }
  return out;
}
// Sidik pendek dari teks, tanpa memedulikan spasi dan pemotongan baris (lebar panel bisa berubah)
export const digest = (s) => hex(sha256(utf8(String(s ?? "").replace(/\s+/g, "").slice(-8000)))).slice(0, 16);
export function seal(ch, text, nonce = randomBytes(16)) {
  const body = xor(ch.enc, nonce, utf8(text));
  return base64(join(nonce, body, hmac(ch.mac, nonce, body).slice(0, 16)));
}
// Isi pesan, atau null kalau bukan dari pemegang kode yang sama (atau rusak di jalan).
export function open(ch, b64) {
  const b = openBytes(ch, b64);
  return b && decodeURIComponent(hex(b).replace(/../g, "%$&"));
}
// Sama, tapi isinya byte. expect: nonce yang diharapkan (potongan foto harus urut dan lengkap).
function openBytes(ch, b64, expect = null) {
  const s = String(b64 ?? "").trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(s) || s.length > 8192) return null;
  let all;
  try { all = Buffer.from(s, "base64"); } catch { return null; } // Herdr 0.1.21 melempar error kalau base64-nya gak pas
  if (all.length < 32) return null;
  const nonce = all.slice(0, 16), body = all.slice(16, all.length - 16), tag = all.slice(all.length - 16), want = hmac(ch.mac, nonce, body);
  let bad = expect && nonce.some((x, i) => x !== expect[i]) ? 1 : 0;
  for (let i = 0; i < 16; i++) bad |= tag[i] ^ want[i];
  return bad ? null : xor(ch.enc, nonce, body);
}

// ---- Papan buat HP: cuma yang perlu dilihat, dipangkas sampai muat di satu pesan ntfy.
export const sizeOf = (o) => utf8(JSON.stringify(o)).length;
export const cut = (s, n) => { const c = [...String(s ?? "").trim()]; return c.length > n ? `${c.slice(0, n - 1).join("")}…` : c.join(""); };
export const tail = (s, n) => { const c = [...String(s ?? "").trim()]; return c.length > n ? `…${c.slice(-(n - 1)).join("")}` : c.join(""); };
export function stateOf(t) {
  if (t.column === "todo") return "antre";
  if (t.column === "done") return "kelar";
  if (t.failed) return t.stopped ? "stop" : "gagal";
  if (t.asking) return t.answered !== undefined && t.answered === (t.resultAt ?? 0) ? "jalan" : "nanya"; // udah dijawab dari HP, stafnya baru mau mulai
  if (t.held) return "tahan";
  if (t.checking || t.checkWanted || t.reviewing) return "cek";
  return t.sentAt ? "jalan" : "tunggu";
}
// Penanda keadaan kartu yang dilihat di HP; perintahnya ditolak kalau kartunya udah berubah sejak itu.
export function stampOf(t) {
  if (t.column === "todo") return t.created ?? 0;
  if (t.column === "done") return t.finishedAt ?? 0;
  if (t.failed) return t.failedAt ?? 0;
  return stateOf(t) === "nanya" ? t.resultAt ?? 0 : t.sentAt ?? 0;
}
// Tombol yang boleh muncul di HP, dan sekaligus izinnya: mesin kanban memeriksa daftar yang sama waktu perintahnya datang.
// Syaratnya sama dengan tombol di dialog kanban. PILIH INI (adu) sengaja gak ada: hasilnya perlu dibandingkan di komputer.
const busy = (t) => t.mergeWanted || t.merging || t.dropWanted != null || t.prWanted || t.prBusy || t.trashWanted;
export function actionsOf(t) {
  if (t.column === "todo") return t.repeat || t.splitWanted || t.plan?.length ? ["hapus"] : ["kerjakan", "hapus"];
  if (t.column === "doing") return t.failed ? ["ulang"] : [];
  const fix = t.sentAt && !t.merged && !t.duelLost && !t.trashed && !t.prUrl && !t.resultWanted && !busy(t) ? ["koreksi"] : [];
  if (!t.wtPath || !t.wtBranch || t.merged || t.duelLost || (t.duel && !t.duelWon) || busy(t)) return fix;
  return [...(t.wtBase && !t.prUrl ? ["gabung", "pr"] : ["gabung"]), ...fix];
}
const LETTER = { kerjakan: "k", hapus: "h", ulang: "u", gabung: "g", pr: "p", koreksi: "c" };
const RANK = { nanya: 0, gagal: 1, stop: 2, jalan: 3, cek: 4, tahan: 5, tunggu: 6, antre: 7, kelar: 8 };
// Nama folder terakhir dari sebuah path; folder home jadi "~".
export const leafOf = (path) => {
  const p = String(path ?? "").replace(/[\\/]+$/, "");
  return /^(\/(home\/[^/]+|root|Users\/[^/]+)|[A-Za-z]:[\\/]Users[\\/][^\\/]+)$/.test(p) ? "~" : cut(p.split(/[\\/]/).pop(), 28);
};
export function cardOf(t, loud, folder) {
  const s = stateOf(t), c = { i: t.id, s, t: cut(t.title, 90), p: cut(t.spaceName, 24), k: stampOf(t) };
  const may = actionsOf(t).map((a) => LETTER[a]).join("");
  if (may) c.o = may;
  if (t.agentName) c.a = cut(t.agentName, 24);
  if (folder && ["jalan", "cek", "nanya"].includes(s)) c.d = leafOf(folder);
  if (s === "nanya") {
    c.q = tail(t.question || t.result, 900);
    const ch = (Array.isArray(t.choices) ? t.choices : []).filter((x) => typeof x === "string" && x.trim()).slice(0, 5);
    if (ch.length) c.c = ch.map((x) => cut(x, 300));
    if (loud) c.l = 1;
  }
  if (t.failed) c.e = cut(t.failed, 160);
  if (s === "kelar" && t.result) c.r = cut(t.result.replace(/\s+/g, " "), 160);
  if (s === "kelar" && t.mergeErr) c.e = cut(t.note, 160);
  if (s === "kelar" && busy(t)) c.r = cut(t.note, 160); // "Menggabungkan…"
  if (s === "antre" && typeof t.startAt === "number") c.j = t.startAt;
  if (t.stopWanted) c.w = 1;
  return c;
}
// Isi lengkap satu kartu, dikirim cuma kalau diminta HP. Versi pesannya 2, jadi aplikasi 3.0 gak mengiranya papan.
export function detailOf(t, reply, now, max = MAX_PLAIN) {
  const d = { i: t.id, k: stampOf(t), t: cut(t.title, 200) };
  const text = { x: [t.detail, 500], r: [t.result, 1300], v: [t.reviewLog, 600], n: [t.impact?.n ? t.impact.text : "", 500], e: [t.failed || (t.mergeErr && t.note), 400] };
  if (t.impact?.n) d.u = [t.impact.n, t.impact.uses];
  if (t.reviewOk) d.o = 1;
  if (t.diff) d.g = [t.diff.files, t.diff.add, t.diff.del];
  if (t.git?.base) d.y = 1; // perubahannya bisa dilihat (perintah diff)
  if (t.cost > 0) d.c = Math.round(t.cost * 100) / 100;
  if (t.tokens > 0) d.l = t.tokens;
  if (t.ranModel || t.model) d.m = cut(t.ranModel ?? t.model, 24);
  if (t.sentAt && (t.finishedAt || t.failedAt)) d.s = (t.finishedAt ?? t.failedAt) - t.sentAt;
  if (t.wtBranch) d.b = [cut(t.wtBranch, 60), cut(t.merged || t.wtBase, 60), t.merged ? 1 : 0];
  if (/^https:\/\//.test(t.prUrl ?? "") && t.prUrl.length < 300) d.w = t.prUrl;
  const out = { v: 2, at: now, id: reply, d };
  for (let f = 1; ; f *= 0.7) {
    for (const [key, [s, n]] of Object.entries(text)) if (s) d[key] = cut(s, Math.max(20, Math.round(n * f)));
    if (f < 0.05 || utf8(JSON.stringify(out)).length <= max) return out;
  }
}
// tasks: isi papan. loud: Set "id:pertanyaan" yang boleh membunyikan HP. extra: { n: kabar, r: jawaban atas perintah }. folderOf: folder kerja sebuah terminal.
export function snapshot(tasks, { now, loud = new Set(), extra = {}, max = MAX_PLAIN, folderOf = () => null } = {}) {
  const shown = tasks.filter((t) => t && !t.repeat && (t.column !== "done" || now - (t.finishedAt ?? 0) < 86400000));
  const cards = shown.map((t) => ({ at: t.finishedAt ?? t.failedAt ?? t.order ?? t.created ?? 0, card: cardOf(t, loud.has(`${t.id}:${t.resultAt ?? 0}`), folderOf(t.agent)) }))
    .sort((a, b) => RANK[a.card.s] - RANK[b.card.s] || (a.card.s === "antre" ? a.at - b.at : b.at - a.at)).map((x) => x.card);
  const out = { v: 1, at: now, ...extra, b: cards.slice(0, 30) };
  const size = () => utf8(JSON.stringify({ ...out, m: 999 })).length;
  // kepanjangan: kartu yang paling gak penting dibuang dulu, lalu pertanyaannya dipendekkan
  while (out.b.length > 1 && !["nanya", "gagal"].includes(out.b[out.b.length - 1].s) && size() > max) out.b.pop();
  for (const n of [400, 160, 60]) { if (size() <= max) break; for (const c of out.b) { if (c.q) c.q = tail(c.q, n); if (c.c) c.c = c.c.map((x) => cut(x, n)); } }
  while (out.b.length > 1 && size() > max) out.b.pop();
  if (cards.length > out.b.length) out.m = cards.length - out.b.length;
  return out;
}

// Space, kuota, dan staf buat layar HP. Nama space dipakai lagi waktu HP bikin task (spaceNamed).
const SPACE_LEN = 40; // nama template juga
export const spaceNamed = (sps, name) => sps.find((s) => cut(s.name, SPACE_LEN) === name) ?? null;
export const spaceNames = (sps) => [...new Set(sps.map((s) => cut(s.name, SPACE_LEN)).filter(Boolean))].slice(0, 12);
export function usageOf(u, now) {
  const one = (w) => (typeof w?.used === "number" && typeof w.resets === "number" && w.resets * 1000 > now ? [Math.round(w.used), w.resets] : 0);
  const s = one(u?.session), w = one(u?.week);
  return s || w ? [s, w] : null;
}
const BUSY = { blocked: 0, working: 1, done: 2 };
// staff: [{ name, program, status, since (ms), addr, space, folder }] -> [nama, program, keadaan, sejak (detik), alamat, space, nama folder (kalau ketahuan)], yang sibuk duluan
export const crewOf = (staff) => [...staff].sort((a, b) => (BUSY[a.status] ?? 3) - (BUSY[b.status] ?? 3)).slice(0, 8)
  .map((a) => [cut(a.name, 20), cut(a.program, 16).toLowerCase(), a.status, Math.floor(a.since / 1000), a.addr, cut(a.space, SPACE_LEN), ...(a.folder ? [leafOf(a.folder)] : [])]);
// Template kanban buat form task baru di HP, dikirim kalau dipilih. Detail yang gak muat gak dikirim (l), komputer memakai yang aslinya.
export function templateOf(tp, reply, now) {
  const f = tp.f, d = { n: cut(tp.name, SPACE_LEN), x: cut(f.title, 200), p: cut(f.spaceName, SPACE_LEN), m: typeof f.model === "string" ? f.model : "", e: typeof f.app === "string" ? f.app : "", f: (f.review ? "r" : "") + (f.worktree ? "w" : "") };
  const out = { v: 3, at: now, id: reply, d }, detail = typeof f.detail === "string" ? f.detail : "";
  d.d = detail;
  if (sizeOf(out) > MAX_PLAIN) { delete d.d; d.l = 1; }
  return out;
}

// Perubahan kode satu task (kanban-git.js): daftar file [path, +, −, 1 = belum masuk git], yang gak muat cuma dihitung (m).
export function filesOf(id, files, reply, now) {
  const out = { v: 3, at: now, id: reply, d: { i: id, l: [], m: 0 } };
  for (const f of files) {
    out.d.l.push([f.path, f.add ?? 0, f.del ?? 0, ...(f.fresh ? [1] : [])]);
    if (sizeOf(out) > MAX_PLAIN - 8) { out.d.l.pop(); break; }
  }
  out.d.m = files.length - out.d.l.length;
  return out;
}
// Proyek yang pernah dikerjakan (daftar TIM di kantor): [nama folder, path, distro WSL atau null, judul sesi terakhir, 1 = lagi kebuka].
export function projectsOf(team, live, reply, now) {
  const out = { v: 3, at: now, id: reply, d: { l: [] } };
  for (const e of team) {
    out.d.l.push([cut(e.folder, 40), e.cwd, e.distro ?? null, cut(e.title, 60), live(e) ? 1 : 0]);
    if (sizeOf(out) > MAX_PLAIN) { out.d.l.pop(); break; }
  }
  return out;
}
// Potongan diff satu file mulai baris ke-from. n = baris berikutnya, 0 = habis.
export function pieceOf(id, path, text, from, reply, now) {
  const lines = text.split("\n").map((l) => cut(l.replace(/\t/g, "  "), 400)), out = { v: 3, at: now, id: reply, d: { i: id, f: path, o: from, t: "", n: 99999 } };
  let i = from, t = "";
  for (; i < lines.length; i++) { out.d.t = t + (i > from ? "\n" : "") + lines[i]; if (sizeOf(out) > MAX_PLAIN) break; t = out.d.t; }
  out.d.t = t; out.d.n = i < lines.length && i > from ? i : 0;
  return out;
}

// Perintah yang menyalakan agent, menghapus, atau mengubah repo: cuma berlaku sekali (id-nya diingat) dan selama FRESH_MS.
export const FRESH = ["baru", "kerjakan", "hapus", "ulang", "gabung", "pr", "koreksi"];
export const FRESH_MS = 86400000;
// Perintah ke terminal staf: juga cuma sekali, dan cuma selama ini (izin yang telat bisa kena dialog lain yang isinya sama).
export const STAFF_MS = 600000;
const PHOTOS = 3, PIECE = 3000, MAX_PIECES = 400; // foto: paling banyak 3, dipotong per 3000 byte (Crypt.java)
const photosOf = (l) => (Array.isArray(l) ? l.slice(0, PHOTOS) : []).filter((g) => Array.isArray(g) && /^\w{6,40}$/.test(g[0]) && /^[0-9a-f]{24}$/.test(g[1])
  && [g[2], g[3], g[4]].every((n) => Number.isInteger(n) && n > 0 && n < 20000) && g[2] <= MAX_PIECES).map((g) => g.slice(0, 5));
// Perintah dari HP yang bentuknya benar, atau null. Dicek lagi terhadap isi papan di kanban.js.
export function parseCommand(text) {
  let x; try { x = JSON.parse(text); } catch { return null; }
  if (!x || x.v !== 1 || typeof x.id !== "string" || !/^[\w-]{1,40}$/.test(x.id)) return null;
  if (x.c === "sync") return { id: x.id, c: "sync", w: x.w === 1, q: x.q === 1 };
  const clean = (s, n) => (typeof s === "string" ? s.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, "").trim().slice(0, n) : "");
  if (FRESH.includes(x.c) && typeof x.a !== "number") return null;
  if (x.c === "baru") {
    const title = clean(x.x, 200).replace(/\n+/g, " "), f = typeof x.f === "string" ? x.f : "";
    if (!title || typeof x.p !== "string") return null;
    return { id: x.id, c: "baru", a: x.a, x: title, d: clean(x.d, 4000), p: x.p, m: typeof x.m === "string" ? x.m : "", run: f.includes("k"), review: f.includes("r"), worktree: f.includes("w"),
      ...(typeof x.y === "string" && x.y ? { y: x.y, l: x.l === 1 } : {}), ...(x.g !== undefined ? { g: photosOf(x.g) } : {}),
      ...(typeof x.t === "string" && x.t ? { t: x.t } : {}), ...(typeof x.e === "string" && /^[a-z0-9_-]{1,40}$/.test(x.e) ? { e: x.e } : {}) };
  }
  if (x.c === "templat" && typeof x.x === "string") return { id: x.id, c: "templat", x: x.x };
  if (x.c === "staf" && typeof x.i === "string") return { id: x.id, c: "staf", i: x.i };
  if (x.c === "proyek") return { id: x.id, c: "proyek" };
  if (x.c === "buka") return typeof x.x === "string" && typeof x.a === "number" ? { id: x.id, c: "buka", x: x.x, g: typeof x.g === "string" ? x.g : null, r: x.r === 1, a: x.a } : null;
  if (x.c === "henti") return typeof x.i === "string" && typeof x.a === "number" ? { id: x.id, c: "henti", i: x.i, a: x.a } : null;
  if (x.c === "diff") return typeof x.i === "string" ? { id: x.id, c: "diff", i: x.i, ...(typeof x.x === "string" && x.x ? { x: x.x, n: Number.isInteger(x.n) && x.n > 0 ? x.n : 0 } : {}) } : null;
  if (x.c === "pesan" || x.c === "pilih") {
    const say = clean(x.x, 2000);
    if (typeof x.i !== "string" || !/^[0-9a-f]{16}$/.test(x.k) || typeof x.a !== "number" || (x.c === "pesan" ? !say : !(Number.isInteger(x.n) && x.n > 0 && x.n < 10))) return null;
    return { id: x.id, c: x.c, i: x.i, k: x.k, a: x.a, x: say, ...(x.c === "pilih" ? { n: x.n } : {}), ...(x.r === 1 ? { r: 1 } : {}) };
  }
  if (x.c === "lihat" && typeof x.i === "string") return { id: x.id, c: "lihat", i: x.i };
  if (!["jawab", "kelar", "stop", ...FRESH].includes(x.c) || typeof x.i !== "string" || typeof x.k !== "number") return null;
  const says = x.c === "jawab" || x.c === "koreksi", text2 = says ? clean(x.x, 2000) : "";
  if (says && !text2) return null;
  return { id: x.id, c: x.c, i: x.i, k: x.k, x: text2, ...(FRESH.includes(x.c) ? { a: x.a } : {}), ...(x.c === "koreksi" ? { f: clean(x.f, 300) } : {}) };
}

// ---- Sambungannya. Dipakai mesin kanban: sync() tiap putaran, take() ambil perintah, publish() kirim papan.
// store: { get(), set(id) } = id pesan ntfy terakhir yang udah diambil, dan count() = pesan yang dikirim hari ini { d, n }.
// Dua-duanya bertahan waktu Herdr ditutup.
export class HpLink {
  constructor(store) { this.store = store; this.code = null; this.reset(); }
  reset() { this.gen = (this.gen ?? 0) + 1; const s = this.sock; this.sock = null; this.opening = false; this.inbox = []; this.lastAt = 0; this.retryAt = 0; this.fails = 0; this.blockedUntil = 0; this.err = ""; this.online = false; s?.close?.().catch?.(() => {}); }

  // Nyalakan, matikan, atau ganti sambungan sesuai kode di pengaturan. true = ada HP yang dihubungkan.
  sync(code, now) {
    if (code !== this.code) {
      this.reset(); this.code = code;
      const p = code ? parseCode(code) : null;
      this.cfg = p && { server: p.server, out: channel(p.master, "pc"), in: channel(p.master, "hp"), photo: channel(p.master, "foto") };
      if (code && !p) this.err = "kodenya gak valid";
    }
    if (!this.cfg) return false;
    if (this.opening && now - this.lastAt > OPEN_MS) this.lost("server gak menjawab", now);
    else if (this.sock && now - this.lastAt > SILENT_MS) { const s = this.sock; this.sock = null; s.close?.().catch?.(() => {}); this.listen(now); }
    if (!this.sock && !this.opening && now >= this.retryAt) this.listen(now);
    return true;
  }
  lost(why, now) {
    const s = this.sock;
    this.gen++; this.sock = null; this.opening = false; this.online = false; this.err = why;
    this.retryAt = now + Math.min(300000, 5000 * 2 ** this.fails++);
    s?.close?.().catch?.(() => {});
  }
  async listen(now) {
    const gen = ++this.gen, mine = () => gen === this.gen, { server, in: ch } = this.cfg;
    this.opening = true; this.lastAt = now;
    try {
      const sock = await WebSocket.connect(`${server.replace(/^http/, "ws")}/${ch.topic}/ws?since=${this.store.get(ch.topic) || "all"}`);
      if (!mine()) { sock.close().catch(() => {}); return; }
      this.sock = sock; this.opening = false; this.lastAt = Date.now();
      while (mine()) {
        const raw = await sock.read();
        if (!mine()) return;
        this.lastAt = Date.now(); this.online = true; this.fails = 0; this.err = "";
        let m; try { m = JSON.parse(raw); } catch { continue; }
        if (m?.event !== "message" || typeof m.id !== "string") continue;
        const cmd = parseCommand(open(ch, m.message) ?? "");
        if (this.inbox.length < 100) this.inbox.push({ mid: m.id, topic: ch.topic, cmd });
      }
    } catch (e) { if (mine()) this.lost(String(e?.message ?? e).slice(0, 120), Date.now()); }
  }
  take() {
    const l = this.inbox;
    this.inbox = [];
    if (l.length) this.store.set(l[l.length - 1].topic, l[l.length - 1].mid);
    return l.map((x) => x.cmd).filter(Boolean);
  }
  sentToday(now) { const x = this.store.count(); return x?.d === Math.floor(now / 86400000) ? x.n : 0; }
  // Satu foto dari HP: [id berkas ntfy, awal nonce, jumlah potongan, lebar, tinggi] -> byte JPEG-nya. Melempar error kalau gagal.
  // Tiap potongan disegel sendiri dan dibuka pelan-pelan: Herdr menghentikan perhitungan yang kelamaan, dan jendelanya tersendat.
  async photo([file, head, count], sleep) {
    const ch = this.cfg.photo, r = await fetch(`${this.cfg.server}/file/${file}.txt`);
    if (!r.ok) throw new Error(r.status === 404 ? "udah kedaluwarsa di server ntfy" : `server ntfy membalas ${r.status}`);
    const lines = (await r.text()).trim().split("\n"), parts = [], nonce = new Uint8Array(16);
    if (lines.length !== count) throw new Error("berkasnya gak lengkap");
    for (let i = 0; i < 12; i++) nonce[i] = parseInt(head.slice(i * 2, i * 2 + 2), 16);
    for (let i = 0; i < count; i++) {
      nonce[14] = i >>> 8; nonce[15] = i;
      const b = lines[i].length <= PIECE * 2 ? openBytes(ch, lines[i], nonce) : null;
      if (!b) throw new Error("berkasnya rusak");
      parts.push(b);
      await sleep(8);
    }
    const all = join(...parts);
    if (all[0] !== 0xff || all[1] !== 0xd8 || all[2] !== 0xff) throw new Error("bukan foto JPEG");
    return all;
  }
  // true = terkirim. Kena batas ntfy (429) = berhenti dulu 10 menit.
  async publish(obj, now) {
    if (!this.cfg || now < this.blockedUntil) return false;
    const day = Math.floor(now / 86400000); // jatah ntfy.sh dihitung per hari UTC
    this.store.count({ d: day, n: this.sentToday(now) + 1 });
    try {
      const r = await fetch(`${this.cfg.server}/${this.cfg.out.topic}`, { method: "POST", body: seal(this.cfg.out, JSON.stringify(obj)) });
      if (r.ok) { this.sendErr = ""; return true; }
      this.sendErr = r.status === 429 ? "kena batas ntfy, dicoba lagi 10 menit lagi" : `server ntfy membalas ${r.status}`;
      this.blockedUntil = now + (r.status === 429 ? 600000 : 60000);
    } catch (e) { this.sendErr = String(e?.message ?? e).slice(0, 120); this.blockedUntil = now + 30000; }
    return false;
  }
}
