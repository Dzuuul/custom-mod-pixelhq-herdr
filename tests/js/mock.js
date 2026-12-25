// Pengganti modul "herdr" buat tes JS mod di gjs: tests/run-js.sh menyalin mod ke folder sementara dengan import "herdr" diganti ke file ini.
import GLib from "gi://GLib";
export const M = {
  files: new Map(),
  agents: [],
  labels: {},
  calls: [],      // panggilan hc
  runs: [],       // panggilan run()
  notes: [],      // notify()
  onHc: null,     // (args) => void, dipanggil sebelum hc selesai (buat simulasi dialog nulis di sela-sela)
  hcCode: 0,
  hcOut: null,    // (args) => stdout buat hc (undefined = biasa)
  spaces: [{ id: "s1", name: "S1", active: true, tabs: [{ id: "tab1" }] }, { id: "s2", name: "Api", active: false, tabs: [{ id: "tab2" }] }],
  panes: [{ pane: "p9", terminal: "t9", tab: "tab2" }],
  screens: {},    // hc read <alamat> -> teks layar
  shared: {},     // shared()/setShared()
  onExec: null,   // (cmd, args, opts) => hasil exec selain wsl.exe (git, sh, curl, powershell)
  windowActive: false,
};
export const reset = () => {
  M.files.clear(); M.agents = []; M.labels = {}; M.calls = []; M.runs = []; M.notes = []; M.onHc = null; M.hcCode = 0;
  M.screens = {}; M.shared = {}; M.onExec = null; M.windowActive = false; M.execs = []; M.hcOut = null; M.known = [];
  M.spaces = [{ id: "s1", name: "S1", active: true, tabs: [{ id: "tab1" }] }, { id: "s2", name: "Api", active: false, tabs: [{ id: "tab2" }] }];
  M.panes = [{ pane: "p9", terminal: "t9", tab: "tab2" }];
};
export const spaces = () => M.spaces;
export const panes = () => M.panes;
export const agents = () => M.agents;
export const terminals = () => M.agents.map((a) => ({ address: a.address, labels: M.labels[a.address] ?? {} }));
export const shared = (k) => M.shared[k];
export const setShared = (k, v) => { M.shared[k] = v; return null; };
export const appHome = () => "/cfg";
export const home = () => "/home";
M.known = []; // knownAgents()
export const knownAgents = async () => M.known;
export async function hc(args) {
  M.calls.push(args); if (M.onHc) M.onHc(args);
  const out = M.hcOut?.(args);
  if (out !== undefined) return { code: 0, stdout: out, stderr: "" };
  if (args[0] === "read") return { code: 0, stdout: JSON.stringify({ text: M.screens[args[1]] ?? "" }), stderr: "" };
  return { code: M.hcCode, stdout: "", stderr: "" };
}
export const run = (name, args) => { M.runs.push([name, args]); return null; };
export const notify = (n) => { M.notes.push(n); return "n"; };
export async function readTextFile(p) { return M.files.has(p) ? M.files.get(p) : null; }
export async function writeTextFile(p, text, expected) {
  const cur = M.files.has(p) ? M.files.get(p) : null;
  if (cur !== expected) throw new Error("stale snapshot");
  M.files.set(p, text);
  return null;
}
// state.js (baca file state, di Windows juga dari WSL). wsl.exe tiruan:
//   --list --running --quiet -> M.wslRunning (UTF-16 kayak aslinya: NUL di sela huruf), atau gagal kalau M.noWsl
//   -d <distro> -e sh -c ... <rel> -> M.wsl["<distro>:<rel>"]
M.platform = "linux"; M.execs = []; M.wsl = {}; M.wslRunning = []; M.noWsl = false;
export const window = () => ({ platform: M.platform, active: M.windowActive, visible: true });
const utf16 = (t) => [...t].map((c) => c + "\u0000").join("");
export async function exec(cmd, args, opts) {
  M.execs.push([cmd, args, opts ?? {}]);
  if (cmd !== "wsl.exe" || (args[0] !== "--list" && args[0] !== "-d")) return M.onExec ? M.onExec(cmd, args, opts ?? {}) : { code: 1, stdout: "", stderr: "" };
  if (M.noWsl) throw new Error("wsl.exe gak ada");
  if (args[0] === "--list") return { code: 0, stdout: utf16("\uFEFF" + M.wslRunning.join("\r\n") + "\r\n") };
  const d = args[args.indexOf("-d") + 1], rel = args[args.length - 1], key = `${d}:${rel}`;
  return key in M.wsl ? { code: 0, stdout: M.wsl[key] } : { code: 1, stdout: "" };
}
// fs/promises tiruan buat company-pane/tempel.js (tests/run-js.sh mengganti importnya ke sini). File = Uint8Array.
export const fsMock = {
  files: new Map(),
  async readFile(p) { if (!fsMock.files.has(p)) throw new Error(`ENOENT ${p}`); return fsMock.files.get(p); },
  async writeFile(p, data) { fsMock.files.set(p, typeof data === "string" ? new TextEncoder().encode(data) : data); },
  async readdir(dir) {
    const pre = dir.replace(/\/$/, "") + "/";
    return [...fsMock.files.keys()].filter((k) => k.startsWith(pre) && !k.slice(pre.length).includes("/")).map((k) => k.slice(pre.length));
  },
  async unlink(p) { if (!fsMock.files.delete(p)) throw new Error(`ENOENT ${p}`); },
  async mkdir() {},
  async exists(p) { return fsMock.files.has(p); },
};

// crypto, websocket, fetch, dan Buffer tiruan buat company-status/hp.js. Server ntfy tiruannya: M.ntfy (daftar pesan per topik).
const bufEnc = { hex: (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""), base64: (b) => (b.length ? GLib.base64_encode(b) : ""), utf8: (b) => new TextDecoder().decode(b) };
const wrap = (u8) => { const b = new Uint8Array(u8); b.toString = (enc = "utf8") => bufEnc[enc](b); return b; };
globalThis.Buffer ??= { from: (x, enc) => wrap(typeof x !== "string" ? x : enc === "base64" ? (x ? GLib.base64_decode(x) : []) : new TextEncoder().encode(x)) };
export const createHash = () => {
  const h = GLib.Checksum.new(GLib.ChecksumType.SHA256);
  return { update(d) { const b = typeof d === "string" ? new TextEncoder().encode(d) : Uint8Array.from(d); if (b.length) h.update(b); return this; },
    digest() { const s = h.get_string(); return wrap(s.match(/../g).map((x) => parseInt(x, 16))); } };
};
export const randomBytes = (n) => wrap(Array.from({ length: n }, () => Math.floor(Math.random() * 256)));
M.ntfy = []; M.fetches = []; M.fetchStatus = 200; M.sockets = [];
export const ntfyPost = (topic, message) => { const m = { id: `m${M.ntfy.length + 1}`, event: "message", topic, message }; M.ntfy.push(m); for (const s of M.sockets) if (s.topic === topic) s.push(m); return m; };
globalThis.fetch = async (url, o) => {
  M.fetches.push([url, o]);
  if (M.fetchStatus === 200) ntfyPost(url.split("/").pop(), o.body);
  return { status: M.fetchStatus, ok: M.fetchStatus === 200, text: async () => "" };
};
export const WebSocket = {
  async connect(url) {
    if (M.wsFail) throw new Error("gak nyambung");
    const [, topic, since] = /\/(\w+)\/ws\?since=(\w+)$/.exec(url), q = [{ event: "open", topic }], wait = [];
    const l = M.ntfy.filter((m) => m.topic === topic), i = l.findIndex((m) => m.id === since);
    q.push(...l.slice(i + 1));
    const s = { url, topic, closed: false, push(m) { const w = wait.shift(); if (w) w(JSON.stringify(m)); else q.push(m); },
      read: () => (q.length ? Promise.resolve(JSON.stringify(q.shift())) : new Promise((r) => wait.push(r))), async close() { s.closed = true; M.sockets = M.sockets.filter((x) => x !== s); } };
    M.sockets.push(s);
    return s;
  },
};
