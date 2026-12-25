// PETA KODE kanban: graphify (https://github.com/Graphify-Labs/graphify) memetakan siapa memanggil siapa di repo space.
// Cuma kode, dibaca lokal, tanpa LLM dan tanpa token. Petanya di ~/.cache/pixel-hq/peta/<repo>-<nomor>, jadi repo, CLAUDE.md,
// dan git hook kamu gak disentuh. Satu peta per repo: worktree memakai peta repo utamanya. Dipakai buat:
// - DAMPAK: fungsi yang diubah task ini dan tempat lain yang memakainya, di kartu dan buat reviewer
// - petunjuk singkat di prompt agent
// graphify gak terpasang (atau repo-nya di Windows, bukan WSL) = semuanya diam, kanban jalan seperti biasa.

const KEY = `PATH="$PATH:$HOME/.local/bin"; main=$(git worktree list --porcelain 2>/dev/null | sed -n '1s/^worktree //p'); [ -n "$main" ] || exit 4
d="\${XDG_CACHE_HOME:-$HOME/.cache}/pixel-hq/peta/$(basename "$main" | tr -c 'A-Za-z0-9._\\n-' _)-$(printf %s "$main" | cksum | cut -d' ' -f1)"; g="$d/graphify-out/graph.json"
`;
// keluar 3 = graphify gak ada, 4 = bukan repo git, 5 = graphify gagal
const BUILD = `${KEY}command -v graphify >/dev/null 2>&1 || exit 3
mkdir -p "$d" && cd "$main" || exit 5
GRAPHIFY_BACKEND=none nice -n 15 graphify extract . --code-only --no-cluster --max-workers 2 --out "$d" >"$d/log.txt" 2>&1 && [ -f "$g" ] || { tail -n 1 "$d/log.txt" >&2; exit 5; }
printf 'PETA\\t%s\\t%s\\n' "$g" "$main"`;
const IMPACT = `${KEY}[ -f "$g" ] || exit 3
exec python3 -I -c "$1" "$g" "$2" "$3"`;

// Baris yang diubah dicocokkan ke fungsi/kelas terdalam yang memuatnya (posisinya dicek ke isi file di titik awal, jadi
// peta yang agak basi tetap benar), lalu dicari pemakainya di file yang GAK ikut diubah.
const PY = String.raw`
import json, re, subprocess, sys
graph, base, tip = sys.argv[1:4]
def git(*a):
    return subprocess.run(["git", "--no-pager", "-c", "core.quotePath=false", *a], capture_output=True, encoding="utf-8", errors="replace").stdout
diff = git("diff", "--no-ext-diff", "--no-textconv", "--no-color", "--src-prefix=a/", "--dst-prefix=b/", "-U0", base, *([tip] if tip else []))
hunks, changed, old, skip = {}, set(), None, 0
for l in diff.split("\n"):
    if skip and l[:1] in "+-":
        skip -= 1; continue
    m = re.match(r"@@ -(\d+)(?:,(\d+))? \+\d+(?:,(\d+))? @@", l)
    if m:
        n = int(m[2] or 1); skip = n + int(m[3] or 1)
        if old: hunks.setdefault(old, []).append((int(m[1]), n))
    elif l.startswith("--- "):
        old = l[6:].rstrip("\t") if l.startswith("--- a/") else None
        if old: changed.add(old)
    elif l.startswith("+++ b/"): changed.add(l[6:].rstrip("\t"))
g = json.load(open(graph, encoding="utf-8")); nodes = {n["id"]: n for n in g["nodes"]}; per = {}
line = lambda x: int((re.match(r"L(\d+)", x.get("source_location") or "") or [0, 0])[1])
for n in g["nodes"]:
    f = n.get("source_file")
    if f in hunks and line(n) and n.get("file_type") == "code" and not f.endswith(n["label"].split("/")[-1]): per.setdefault(f, []).append(n)
touched = {}
for f, syms in per.items():
    text = git("show", base + ":" + f).split("\n"); ind = [len(t) - len(t.lstrip()) if t.strip() else None for t in text]; spans = []
    for n in syms:
        word = re.escape(re.sub(r"\(.*$", "", n["label"]).split(".")[-1].strip()); at = line(n) - 1
        if not word: continue
        hit = [i for i, t in enumerate(text) if re.search(r"(?<![\w$])" + word + r"(?![\w$])", t)]
        if not hit: continue
        a = min(hit, key=lambda i: abs(i - at)); z = a + 1
        while z < len(text) and (ind[z] is None or ind[z] > ind[a] or text[z].lstrip()[0] in ")}]"): z += 1
        while z > a + 1 and ind[z - 1] is None: z -= 1
        spans.append((a + 1, z, n["id"]))
    for a, n in hunks[f]:
        # n = 0: sisipan sesudah baris a, cuma dihitung kalau baris sesudahnya masih di dalam fungsi yang sama
        for i in range(a, a + n) if n else [a]:
            inside = sorted((s for s in spans if s[0] <= i and s[1] >= (i if n else i + 1)), key=lambda s: (-s[0], s[1]))
            if inside: touched.setdefault(tuple(s[2] for s in inside), 1)
uses = {}
for e in g.get("edges") or g.get("links") or []:
    if e.get("relation") not in ("contains", "method", "declares", "defines") and e.get("source_file") and e["source_file"] not in changed:
        uses.setdefault(e["target"], []).append(e)
out, seen = [], set()
for chain in touched:
    # fungsi terdalam yang ada pemakainya di luar; kalau gak ada, yang membungkusnya
    s = next((x for x in chain if x in uses), None)
    if not s or s in seen: continue
    seen.add(s); l = {}
    for e in sorted(uses[s], key=lambda e: e["relation"].startswith("import")):
        k = (e["source_file"], line(e))
        if e["relation"].startswith("import") and any(f == k[0] for f, _ in l): continue
        l.setdefault(k, nodes.get(e["source"], {}).get("label", ""))
    out.append({"name": nodes[s]["label"], "file": nodes[s]["source_file"], "n": len(l), "uses": [{"at": "%s:%d" % k, "by": v} for k, v in list(l.items())[:8]]})
out.sort(key=lambda x: -x["n"])
print(json.dumps({"dampak": out[:12]}))
`;

function sh(script, args, dir, platform, machine) {
  const a = ["-c", script, "sh", ...args];
  if (machine || platform !== "windows") return { cmd: "sh", args: a, cwd: dir };
  return String(dir ?? "").startsWith("/") ? { cmd: "wsl.exe", args: ["--cd", dir, "-e", "sh", ...a], cwd: null } : null; // graphify-nya di WSL
}
// Bangun atau perbarui peta repo di folder `dir`. null = gak didukung di folder itu.
export const mapCommand = (dir, platform, machine) => (dir ? sh(BUILD, [], dir, platform, machine) : null);
export function parseMap(r) {
  const m = /^PETA\t(\/[^\t\n]+)\t(\/[^\n]+)$/m.exec(String(r?.stdout ?? ""));
  if (r?.code === 0 && m) return { graph: m[1], main: m[2], why: "" };
  return { graph: null, why: { 3: "graphify gak terpasang", 4: "bukan repo git" }[r?.code] ?? (String(r?.stderr ?? "").trim().split("\n").pop().slice(0, 120) || "graphify gagal") };
}
// g: titik awal diff task ({ top, base, tip }).
export function impactCommand(g, platform, machine) {
  if (![g?.base, g?.tip ?? "0000000"].every((x) => /^[0-9a-f]{7,64}$/.test(x ?? ""))) return null;
  return sh(IMPACT, [PY, g.base, g.tip ?? ""], g.top, platform, machine);
}
// { n: yang diubah dan dipakai di luar diff, uses: banyaknya tempat, text }. n = 0: gak ada, atau petanya belum ada.
export function parseImpact(r) {
  const l = String(r?.stdout ?? "").split("\n").find((x) => x.startsWith('{"dampak"'));
  let d = [];
  try { if (r.code === 0) d = JSON.parse(l).dampak; } catch {}
  return { n: d.length, uses: d.reduce((n, x) => n + x.n, 0), text: textOf(d).slice(0, 4000) };
}
const textOf = (l) => l.map((x) => `${x.name} (${x.file}) dipakai di ${x.n} tempat lain:\n${x.uses.map((u) => `  ${u.at}${u.by ? `  ${u.by}` : ""}`).join("\n")}${x.n > x.uses.length ? `\n  +${x.n - x.uses.length} lagi` : ""}`).join("\n");

// Ditempel di bawah prompt agent yang kerja di mesin yang sama dengan petanya.
export const mapHint = (graph) => {
  const g = `--graph '${graph.replace(/'/g, "'\\''")}'`;
  return `\n\n(Peta kode repo ini udah ada, dibuat graphify. Kalau butuh tahu siapa yang memakai sesuatu, misalnya sebelum mengubah fungsi yang dipakai di banyak tempat: \`graphify callers NAMA ${g}\`, atau \`affected NAMA_ATAU_FILE\` dan \`importers FILE\` dengan --graph yang sama. Hasilnya file:baris. Petanya bisa sedikit ketinggalan, jadi buka filenya sebelum mengubah.)`;
};
