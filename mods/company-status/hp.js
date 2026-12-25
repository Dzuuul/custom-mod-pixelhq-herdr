// Penghubung ke aplikasi HP (folder android/ di repo): papan kanban dikirim ke HP, dan jawaban/STOP/KELAR dari HP
// masuk ke mesin kanban. Jalurnya server ntfy (bawaan https://ntfy.sh), jadi gak perlu buka port atau satu jaringan.
//
// Semua isinya dienkripsi dari ujung ke ujung: server ntfy cuma melihat teks acak. Kuncinya kode hubung (128 bit) yang
// dibuat di sini dan diketik sekali di HP. Topik dan kunci tiap arah diturunkan dari kode itu, jadi siapa pun yang gak
// punya kodenya gak bisa membaca papan atau menyuruh agent.
//   segel = nonce(16) || isi XOR HMAC-SHA256(kunciIsi, nonce || nomor blok) || HMAC-SHA256(kunciTanda, nonce || isi)[0..16]
// Sama dengan android/src/id/pixelhq/hp/Crypt.java (tests/js/v30.test.js dan android/tes.sh memakai contoh yang sama).
// JANGAN pakai webcrypto.subtle: di Herdr 0.1.18 satu panggilan importKey bikin seluruh aplikasinya crash.
//
// Pesan lama yang dikirim ulang (oleh server atau orang lain) gak berbahaya: tiap perintah terikat ke satu pertanyaan
// (resultAt) atau satu kali jalan (sentAt), jadi yang udah lewat ditolak mesin kanban.
import { createHash, randomBytes } from "crypto";
import { WebSocket } from "websocket";

export const HP_SERVER = "https://ntfy.sh";
const MAX_BODY = 4096;                 // batas satu pesan ntfy
const MAX_PLAIN = Math.floor(MAX_BODY / 4) * 3 - 32; // setelah base64, nonce, dan tanda
const SILENT_MS = 150000;              // ntfy kirim keepalive tiap 45 detik; diam selama ini = sambungannya putus
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // base32 Crockford: tanpa I, L, O, U

const utf8 = (s) => Buffer.from(String(s), "utf8");
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
const sha256 = (...parts) => { const h = createHash("sha256"); for (const p of parts) h.update(p); return h.digest(); };
export function hmac(key, ...parts) {
  const k = new Uint8Array(64);
  k.set(key.length > 64 ? sha256(key) : key);
  return sha256(k.map((b) => b ^ 0x5c), sha256(k.map((b) => b ^ 0x36), ...parts));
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

// Kunci dan topik satu arah. dir: "pc" (dari komputer ke HP) atau "hp" (dari HP ke komputer).
export function channel(master, dir) {
  return { topic: `phq${hex(hmac(master, utf8(`topik ${dir}`))).slice(0, 32)}`, enc: hmac(master, utf8(`isi ${dir}`)), mac: hmac(master, utf8(`tanda ${dir}`)) };
}
function xor(key, nonce, data) {
  const out = new Uint8Array(data.length), n = new Uint8Array(4);
  for (let at = 0, i = 0; at < data.length; at += 32, i++) {
    n[0] = i >>> 24; n[1] = i >>> 16; n[2] = i >>> 8; n[3] = i;
    const block = hmac(key, nonce, n);
    for (let j = 0; j < 32 && at + j < data.length; j++) out[at + j] = data[at + j] ^ block[j];
  }
  return out;
}
export function seal(ch, text, nonce = randomBytes(16)) {
  const body = xor(ch.enc, nonce, utf8(text));
  return Buffer.from(join(nonce, body, hmac(ch.mac, nonce, body).slice(0, 16))).toString("base64");
}
// Isi pesan, atau null kalau bukan dari pemegang kode yang sama (atau rusak di jalan).
export function open(ch, b64) {
  const s = String(b64 ?? "").trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(s) || s.length > 8192) return null;
  const all = Buffer.from(s, "base64");
  if (all.length < 32) return null;
  const nonce = all.slice(0, 16), body = all.slice(16, all.length - 16), tag = all.slice(all.length - 16), want = hmac(ch.mac, nonce, body);
  let bad = 0;
  for (let i = 0; i < 16; i++) bad |= tag[i] ^ want[i];
  return bad ? null : Buffer.from(xor(ch.enc, nonce, body)).toString("utf8");
}

// ---- Papan buat HP: cuma yang perlu dilihat, dipangkas sampai muat di satu pesan ntfy.
const cut = (s, n) => { const c = [...String(s ?? "").trim()]; return c.length > n ? `${c.slice(0, n - 1).join("")}…` : c.join(""); };
const tail = (s, n) => { const c = [...String(s ?? "").trim()]; return c.length > n ? `…${c.slice(-(n - 1)).join("")}` : c.join(""); };
export function stateOf(t) {
  if (t.column === "todo") return "antre";
  if (t.column === "done") return "kelar";
  if (t.failed) return t.stopped ? "stop" : "gagal";
  if (t.asking) return t.answered !== undefined && t.answered === (t.resultAt ?? 0) ? "jalan" : "nanya"; // udah dijawab dari HP, stafnya baru mau mulai
  if (t.held) return "tahan";
  if (t.checking || t.checkWanted || t.reviewing) return "cek";
  return t.sentAt ? "jalan" : "tunggu";
}
const RANK = { nanya: 0, gagal: 1, stop: 2, jalan: 3, cek: 4, tahan: 5, tunggu: 6, antre: 7, kelar: 8 };
export function cardOf(t, loud) {
  const s = stateOf(t), c = { i: t.id, s, t: cut(t.title, 90), p: cut(t.spaceName, 24) };
  if (t.agentName) c.a = cut(t.agentName, 24);
  if (s === "nanya") {
    c.k = t.resultAt ?? 0; c.q = tail(t.result, 900);
    const ch = (Array.isArray(t.choices) ? t.choices : []).filter((x) => typeof x === "string" && x.trim()).slice(0, 5);
    if (ch.length) c.c = ch.map((x) => cut(x, 300));
    if (loud) c.l = 1;
  } else if (t.sentAt && t.column === "doing" && !t.failed) c.k = t.sentAt;
  if (t.failed) c.e = cut(t.failed, 160);
  if (s === "kelar" && t.result) c.r = cut(t.result.replace(/\s+/g, " "), 160);
  if (t.stopWanted) c.w = 1;
  return c;
}
// tasks: isi papan. loud: Set "id:pertanyaan" yang boleh membunyikan HP. extra: { n: kabar, r: jawaban atas perintah }.
export function snapshot(tasks, { now, loud = new Set(), extra = {}, max = MAX_PLAIN } = {}) {
  const shown = tasks.filter((t) => t && !t.repeat && (t.column !== "done" || now - (t.finishedAt ?? 0) < 86400000));
  const cards = shown.map((t) => ({ at: t.finishedAt ?? t.failedAt ?? t.order ?? t.created ?? 0, card: cardOf(t, loud.has(`${t.id}:${t.resultAt ?? 0}`)) }))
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

// Perintah dari HP yang bentuknya benar, atau null. Dicek lagi terhadap isi papan di kanban.js.
export function parseCommand(text) {
  let x; try { x = JSON.parse(text); } catch { return null; }
  if (!x || x.v !== 1 || typeof x.id !== "string" || !/^[\w-]{1,40}$/.test(x.id)) return null;
  if (x.c === "sync") return { id: x.id, c: "sync" };
  if (!["jawab", "kelar", "stop"].includes(x.c) || typeof x.i !== "string" || typeof x.k !== "number") return null;
  const text2 = x.c === "jawab" && typeof x.x === "string" ? x.x.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, "").trim().slice(0, 2000) : "";
  if (x.c === "jawab" && !text2) return null;
  return { id: x.id, c: x.c, i: x.i, k: x.k, x: text2 };
}

// ---- Sambungannya. Dipakai mesin kanban: sync() tiap putaran, take() ambil perintah, publish() kirim papan.
// store: { get(), set(id) } = id pesan ntfy terakhir yang udah diambil, bertahan waktu Herdr ditutup.
export class HpLink {
  constructor(store) { this.store = store; this.code = null; this.reset(); }
  reset() { this.gen = (this.gen ?? 0) + 1; const s = this.sock; this.sock = null; this.opening = false; this.inbox = []; this.lastAt = 0; this.retryAt = 0; this.fails = 0; this.blockedUntil = 0; this.err = ""; this.online = false; s?.close?.().catch?.(() => {}); }

  // Nyalakan, matikan, atau ganti sambungan sesuai kode di pengaturan. true = ada HP yang dihubungkan.
  sync(code, now) {
    if (code !== this.code) {
      this.reset(); this.code = code;
      const p = code ? parseCode(code) : null;
      this.cfg = p && { server: p.server, out: channel(p.master, "pc"), in: channel(p.master, "hp") };
      if (code && !p) this.err = "kodenya gak valid";
    }
    if (!this.cfg) return false;
    if (this.sock && now - this.lastAt > SILENT_MS) this.lost("sambungan diam", now);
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
  // true = terkirim. Kena batas ntfy (429) = berhenti dulu 10 menit.
  async publish(obj, now) {
    if (!this.cfg || now < this.blockedUntil) return false;
    try {
      const r = await fetch(`${this.cfg.server}/${this.cfg.out.topic}`, { method: "POST", body: seal(this.cfg.out, JSON.stringify(obj)) });
      if (r.ok) { this.sendErr = ""; return true; }
      this.sendErr = r.status === 429 ? "kena batas ntfy, dicoba lagi 10 menit lagi" : `server ntfy membalas ${r.status}`;
      this.blockedUntil = now + (r.status === 429 ? 600000 : 60000);
    } catch (e) { this.sendErr = String(e?.message ?? e).slice(0, 120); this.blockedUntil = now + 30000; }
    return false;
  }
}
