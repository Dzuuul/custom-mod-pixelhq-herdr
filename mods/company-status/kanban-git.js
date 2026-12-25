// Bagian git mesin kanban: titik awal diff, worktree per task, dan GABUNG (hasil worktree masuk ke branch asalnya).
import { exec, window } from "herdr";

// Pilihan exec tanpa kunci kosong (on: null = komputer ini, cwd: null = folder home).
export const opts = (o) => { const x = {}; for (const [k, v] of Object.entries(o)) if (v != null && v !== "") x[k] = v; return x; };

// Git: posisi repo waktu task dikirim (buat diff di kartu), dan worktree sendiri buat task yang memintanya.
// Folder agent di WSL (Herdr-nya di Windows): git-nya juga yang di WSL.
const runGit = (cwd, args, on, timeout = 15000) => {
  const wsl = !on && String(cwd ?? "").startsWith("/") && window()?.platform === "windows";
  return (wsl ? exec("wsl.exe", ["--cd", cwd, "-e", "git", ...args], { timeout }) : exec("git", args, opts({ cwd, on, timeout })))
    .catch((e) => ({ code: -1, stdout: "", stderr: String(e?.message ?? e) }));
};
const git = (cwd, args, on, timeout) => runGit(cwd, args, on, timeout).then((r) => (r.code === 0 ? r.stdout : null));
const countLines = (s) => String(s ?? "").split("\n").filter(Boolean).length;
export const slugOf = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 32).replace(/-+$/, "") || "task";
// Worktree buat task: <repo>/../.worktrees/<repo>-kanban-<judul>-<id>, branch kanban/<judul>-<id> dari HEAD repo
// (sama dengan worktree crew di company-agents/crew.js). Diulang = worktree yang sama dipakai lagi.
export async function makeWorktree(repoCwd, t, on) {
  const top = (await git(repoCwd, ["rev-parse", "--show-toplevel"], on))?.trim();
  if (!top) throw new Error("folder space ini bukan repo git");
  // adu-<grup>: dikenali company-agents/crew.js, biar dua peserta adu gak dilaporkan "nabrak"
  const branch = t.wtBranch ?? `kanban/${t.duel?.g ? `adu-${t.duel.g}-` : ""}${slugOf(t.title)}-${String(t.id).slice(-4)}`;
  const cut = top.lastIndexOf("/");
  const path = t.wtPath ?? `${top.slice(0, cut)}/.worktrees/${top.slice(cut + 1)}-${branch.replace(/\//g, "-")}`;
  const listed = (await git(top, ["worktree", "list", "--porcelain"], on)) ?? "";
  if (listed.split("\n").includes(`worktree ${path}`)) return { path, branch, reused: true };
  const base = (await git(top, ["symbolic-ref", "--short", "-q", "HEAD"], on))?.trim() || null; // tujuan GABUNG nanti
  const exists = (await git(top, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], on)) !== null;
  const r = await runGit(top, exists ? ["worktree", "add", path, branch] : ["worktree", "add", "-b", branch, path], on, 60000);
  if (r.code !== 0) throw new Error((r.stderr || "git worktree add gagal").trim().split("\n").pop());
  return { path, branch, repo: top, base, reused: false };
}
// Folder pertama di `dirs` yang isinya repo git. Di Windows dengan Claude Code di WSL, folder space-nya cuma folder
// PowerShell; repo yang sebenarnya ketahuan dari folder kerja agent-nya. null = gak ada.
export async function firstRepo(dirs, on) {
  for (const d of new Set(dirs.filter(Boolean))) if ((await git(d, ["rev-parse", "--show-toplevel"], on))?.trim()) return d;
  return null;
}
// Titik awal diff: `git stash create` memotret perubahan yang belum di-commit jadi commit tanpa menyentuh apa pun
// (gak ada ref, working tree, atau index yang berubah), jadi diff nanti cuma berisi kerjaan task ini.
export async function gitStart(cwd, on) {
  if (!cwd) return null;
  const top = (await git(cwd, ["rev-parse", "--show-toplevel"], on))?.trim();
  if (!top) return null;
  const head = (await git(top, ["rev-parse", "HEAD"], on))?.trim();
  if (!head) return null; // repo tanpa commit
  const snap = (await git(top, ["stash", "create"], on))?.trim();
  return { top, base: snap || head, untracked: countLines(await git(top, ["ls-files", "--others", "--exclude-standard"], on)) };
}
export async function gitDiff(g, on) {
  if (!g?.top || !g.base) return null;
  const stat = await git(g.top, ["diff", "--shortstat", g.base, ...(g.tip ? [g.tip] : [])], on);
  if (stat == null) return null;
  const n = (re) => Number((re.exec(stat) ?? [])[1] ?? 0);
  const fresh = g.tip ? 0 : Math.max(0, countLines(await git(g.top, ["ls-files", "--others", "--exclude-standard"], on)) - (g.untracked ?? 0));
  return { files: n(/(\d+) files? changed/), add: n(/(\d+) insertions?/), del: n(/(\d+) deletions?/), fresh };
}

// Nama file per baris dari git. Yang berisi kutip atau garis miring terbalik ditulis git di dalam kutip.
const nameOf = (s) => { if (!s.startsWith('"')) return s; try { return JSON.parse(s); } catch { return null; } };
const PLAIN = ["-c", "core.quotePath=false"];
// Isi diff yang sama, dibaca dari HP: daftar filenya, lalu diff satu file. null = repo-nya gak kebaca.
export async function diffFiles(g, on) {
  if (!g?.top || !g.base) return null;
  const s = await git(g.top, [...PLAIN, "diff", "--no-ext-diff", "--no-renames", "--numstat", g.base, ...(g.tip ? [g.tip] : [])], on);
  if (s == null) return null;
  const list = s.split(/\r?\n/).map((l) => /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(l)).filter(Boolean).map(([, add, del, path]) => ({ path: nameOf(path), add: Number(add) || 0, del: Number(del) || 0 })).filter((x) => x.path);
  const loose = g.tip ? [] : String(await git(g.top, [...PLAIN, "ls-files", "--others", "--exclude-standard"], on) ?? "").split(/\r?\n/).filter(Boolean).map(nameOf).filter(Boolean);
  // belum masuk git: yang udah ada sebelum task-nya dikirim cuma ketahuan jumlahnya
  if (loose.length > (g.untracked ?? 0)) for (const path of loose) list.push({ path, fresh: true });
  return list;
}
// path harus salah satu dari diffFiles, jadi yang kebaca cuma file yang berubah.
export async function diffOf(g, path, on) {
  const f = (await diffFiles(g, on))?.find((x) => x.path === path);
  if (!f) return null;
  const how = ["--literal-pathspecs", "diff", "--no-color", "--no-ext-diff", "--no-textconv", "--no-renames"];
  const r = f.fresh ? await runGit(g.top, [...how, "--no-index", "--", "/dev/null", path], on) : await runGit(g.top, [...how, g.base, ...(g.tip ? [g.tip] : []), "--", path], on);
  if (r.code !== 0 && !(f.fresh && r.code === 1)) return null; // --no-index: 1 = ada bedanya
  const l = r.stdout.split(/\r?\n/), at = l.findIndex((x) => x.startsWith("@@"));
  return (at >= 0 ? l.slice(at) : l.filter((x) => x && !/^(diff|index|---|\+\+\+) /.test(x))).join("\n").trimEnd();
}

// GABUNG: hasil worktree task masuk ke branch asalnya di repo utama. Repo utama cuma disentuh kalau pasti gak bentrok:
// digabung percobaan dulu di worktree (lalu dibatalin). Yang dikembalikan salah satu dari:
//   { ok, repo, into, before, after }   kegabung (before = after: memang gak ada perubahan)
//   { conflict: [file], into }          bentrok, gak ada yang berubah
//   { error }                           gak bisa digabung, dengan alasannya
const why = (r, bawaan) => {
  const lines = String(r.stderr || r.stdout || "").split("\n").map((l) => l.trim()).filter(Boolean);
  return (lines.find((l) => /^(error|fatal):/i.test(l)) ?? lines.pop() ?? bawaan).slice(0, 160);
};
// Agent gak selalu commit sendiri: sisa perubahannya di-commit di branch task itu. "" = beres, selain itu alasannya.
async function commitRest(t, on) {
  const path = t.wtPath, dirty = await git(path, ["status", "--porcelain"], on);
  if (dirty == null) return "status git worktree gak kebaca";
  if (!dirty.trim()) return "";
  const add = await runGit(path, ["add", "-A"], on, 60000);
  if (add.code !== 0) return `git add gagal: ${why(add, "")}`;
  const c = await runGit(path, ["commit", "-m", String(t.title).split("\n")[0].slice(0, 200)], on, 300000);
  return c.code === 0 ? "" : `commit di worktree gagal: ${why(c, "")}`;
}
export async function mergeWorktree(t, on) {
  const path = t.wtPath, branch = t.wtBranch;
  const merging = async (dir) => (await git(dir, ["rev-parse", "-q", "--verify", "MERGE_HEAD"], on)) !== null;
  const listed = await git(path, ["worktree", "list", "--porcelain"], on);
  if (!listed) return { error: "folder worktree-nya udah gak ada" };
  const repo = t.wtRepo ?? /^worktree (.+)$/m.exec(listed)?.[1]?.trim();
  const here = (await git(path, ["symbolic-ref", "--short", "-q", "HEAD"], on))?.trim();
  if (here !== branch) return { error: `worktree-nya lagi di ${here ? `branch ${here}` : "luar branch"}, bukan ${branch}` };
  const into = (await git(repo, ["symbolic-ref", "--short", "-q", "HEAD"], on))?.trim();
  if (!into) return { error: "repo utamanya lagi gak di branch mana pun" };
  if (t.wtBase && into !== t.wtBase) return { error: `repo utamanya lagi di branch ${into}, padahal task ini dari ${t.wtBase}. Pindah ke ${t.wtBase} dulu` };
  if (await merging(repo)) return { error: "ada merge yang belum selesai di repo utama" };
  if (await merging(path)) return { error: "ada merge yang belum selesai di worktree" };

  const left = await commitRest(t, on);
  if (left) return { error: left };

  const before = (await git(repo, ["rev-parse", "HEAD"], on))?.trim();
  if (!before) return { error: "repo utamanya belum punya commit" };
  if ((await git(repo, ["merge-base", "--is-ancestor", before, branch], on)) === null) {
    const trial = await runGit(path, ["merge", "--no-commit", "--no-ff", before], on, 60000);
    const files = trial.code === 0 ? [] : ((await git(path, ["diff", "--name-only", "--diff-filter=U"], on)) ?? "").split("\n").filter(Boolean);
    if (await merging(path)) {
      const abort = await runGit(path, ["merge", "--abort"], on, 60000);
      if (abort.code !== 0) return { error: `gabungan percobaan di worktree gak bisa dibatalin: ${why(abort, "")}` };
    }
    if (files.length) return { conflict: files, into };
    if (trial.code !== 0) return { error: why(trial, "git merge gagal") };
  }

  const m = await runGit(repo, ["merge", "--no-edit", branch], on, 300000);
  if (m.code !== 0) {
    if (await merging(repo)) await runGit(repo, ["merge", "--abort"], on, 60000);
    // git nolak karena ada perubahan yang belum di-commit di repo utama: nama file-nya ditulis menjorok
    const files = String(m.stderr ?? "").split("\n").filter((l) => /^\t\S/.test(l)).map((l) => l.trim());
    return { error: files.length ? `perubahan kamu yang belum di-commit di repo utama kena juga: ${files.slice(0, 4).join(", ")}. Commit atau stash dulu` : why(m, "git merge gagal") };
  }
  return { ok: true, repo, into, before, after: (await git(repo, ["rev-parse", "HEAD"], on))?.trim() ?? before };
}
// Sesudah kegabung: folder worktree dan branch-nya dihapus. Tanpa --force dan dengan -d, jadi git menolak kalau masih ada
// perubahan yang belum kegabung. "" = beres, selain itu alasannya.
export async function dropWorktree(repo, path, branch, on) {
  const r = await runGit(repo, ["worktree", "remove", path], on, 60000);
  if (r.code !== 0) return why(r, "git worktree remove gagal");
  const b = await runGit(repo, ["branch", "-d", branch], on);
  return b.code === 0 ? "" : why(b, "git branch -d gagal");
}
// BUANG: hasilnya gak dipakai. Folder worktree dan branch-nya dihapus walau belum digabung (dialog minta konfirmasi dulu).
// Cuma worktree buatan kanban: foldernya harus terdaftar di repo itu dengan branch task-nya. "" = beres.
export async function discardWorktree(repo, path, branch, on) {
  const listed = (await git(repo, ["worktree", "list", "--porcelain"], on)) ?? "";
  const mine = listed.split("\n\n").some((w) => w.split("\n").includes(`worktree ${path}`) && w.includes(`branch refs/heads/${branch}`));
  if (!/^kanban\//.test(branch) || (listed.includes(`worktree ${path}\n`) && !mine)) return "worktree-nya lagi dipakai branch lain";
  if (mine) { const r = await runGit(repo, ["worktree", "remove", "--force", path], on, 60000); if (r.code !== 0) return why(r, "git worktree remove gagal"); }
  if ((await git(repo, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], on)) === null) return "";
  const b = await runGit(repo, ["branch", "-D", branch], on);
  return b.code === 0 ? "" : why(b, "git branch -D gagal");
}

// BUAT PR: branch task di-push ke origin, lalu PR dibuka lewat `gh`. Tanpa gh, yang dikembalikan alamat halaman
// "buat PR" di GitHub/GitLab (draft: true), tinggal diklik.
export function remoteWeb(url) {
  const m = /^(?:https?:\/\/(?:[^@/]+@)?|ssh:\/\/(?:[^@/]+@)?|[\w.-]+@)([\w.-]+)(?::\d+(?=\/))?[:/](.+?)(?:\.git)?\/?$/.exec(String(url ?? "").trim());
  return m && /^[\w./~-]+$/.test(m[2]) ? `https://${m[1]}/${m[2]}` : null;
}
export function newPrUrl(web, base, branch) {
  const q = encodeURIComponent;
  if (/^https:\/\/[^/]*gitlab/.test(web)) return `${web}/-/merge_requests/new?merge_request%5Bsource_branch%5D=${q(branch)}&merge_request%5Btarget_branch%5D=${q(base)}`;
  if (/^https:\/\/[^/]*bitbucket/.test(web)) return `${web}/pull-requests/new?source=${q(branch)}&dest=${q(base)}`;
  return `${web}/compare/${base.split("/").map(q).join("/")}...${branch.split("/").map(q).join("/")}?expand=1`;
}
// gh lewat shell login (PATH-nya sama dengan terminal). Argumen dikirim terpisah, gak pernah disisipkan ke teks perintah.
const gh = (cwd, args, on, timeout = 60000) => {
  const sh = ["-lc", 'exec gh "$@"', "sh", ...args], win = !on && window()?.platform === "windows";
  const p = win && !cwd.startsWith("/") ? exec("gh", args, { cwd, timeout })
    : win ? exec("wsl.exe", ["--cd", cwd, "-e", "bash", ...sh], { timeout }) : exec("sh", sh, opts({ cwd, on, timeout }));
  return p.catch((e) => ({ code: -1, stdout: "", stderr: String(e?.message ?? e) }));
};
export async function openPr(t, on) {
  const path = t.wtPath, branch = t.wtBranch, base = t.wtBase;
  if (!base) return { error: "branch asalnya gak ketahuan" };
  const web = remoteWeb(await git(path, ["remote", "get-url", "origin"], on));
  if (!web) return { error: "repo ini gak punya remote origin (GitHub, GitLab, dll.)" };
  const left = await commitRest(t, on);
  if (left) return { error: left };
  if ((await git(path, ["rev-list", "--count", `${base}..${branch}`], on))?.trim() === "0") return { error: `gak ada perubahan dibanding ${base}` };
  // jangan nunggu orang ngetik password: gak ada terminalnya
  const push = await runGit(path, ["-c", "credential.interactive=false", "-c", "core.askPass=true", "push", "-u", "origin", branch], on, 120000);
  if (push.code !== 0) return { error: `push gagal: ${why(push, "git push gagal")}` };
  const body = [t.detail, t.result && `**Hasil dari agent**\n\n${t.result}`].filter(Boolean).join("\n\n").slice(0, 8000) || "Dari kanban Pixel HQ.";
  const r = await gh(path, ["pr", "create", "--base", base, "--head", branch, "--title", String(t.title).split("\n")[0].slice(0, 200), "--body", body], on);
  const url = /https:\/\/\S+\/pull\/\d+/.exec(`${r.stdout}\n${r.stderr}`)?.[0]; // juga kalau PR-nya udah ada
  if (url) return { url };
  return { url: newPrUrl(web, base, branch), draft: true, why: /not found|ENOENT|No such file|127/i.test(`${r.stderr} ${r.code}`) ? "" : why(r, "") };
}
// Keadaan PR: { state: "OPEN"|"MERGED"|"CLOSED", ci: "lolos"|"gagal"|"jalan"|"" }, atau null kalau gak kebaca.
export async function prState(url, cwd, on) {
  if (!/^https:\/\/[\w./-]+\/pull\/\d+$/.test(url)) return null;
  const r = await gh(cwd, ["pr", "view", url, "--json", "state,statusCheckRollup"], on, 30000);
  let j; try { j = r.code === 0 ? JSON.parse(r.stdout) : null; } catch {}
  if (typeof j?.state !== "string") return null;
  const l = (Array.isArray(j.statusCheckRollup) ? j.statusCheckRollup : []).map((c) => String(c?.conclusion || c?.state || c?.status || "").toUpperCase());
  const bad = l.some((c) => ["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE"].includes(c));
  const wait = l.some((c) => !["SUCCESS", "NEUTRAL", "SKIPPED"].includes(c));
  return { state: j.state, ci: bad ? "gagal" : wait ? "jalan" : l.length ? "lolos" : "" };
}
