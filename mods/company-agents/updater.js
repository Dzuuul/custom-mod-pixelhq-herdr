import { appHome, readTextFile, writeTextFile, shared, setShared, notify } from "herdr";

// Versi custom: update diambil dari repo ini sendiri, bukan dari Pixel HQ asli (bnhan2710/pixel-hq),
// supaya tombol "Update" gak menimpa perubahan lokal (bahasa Indonesia, kanban, usage Claude).
const REPO = "Dzuuul/custom-mod-pixelhq-herdr";
// File yang gak perlu diunduh: tipe editor (besar), konfigurasi editor, dan MusicBox yang sengaja dihapus.
const SKIP = (p) => p.endsWith(".d.ts") || p.endsWith("jsconfig.json") || p.includes("company-music/") || p.endsWith(".png") || p.endsWith("README.md");

// Cadangan kalau API GitHub (git/trees) gak bisa dipakai, mis. kena batas 60 request/jam tanpa login.
// Harus sama dengan isi layouts/, mods/, themes/ di repo (selain yang dilewati SKIP): tambahkan file baru di sini juga.
const PIXEL_HQ_FILES = [
  "layouts/pixel-hq.json",
  "mods/company-agents/agy-quota.py",
  "mods/company-agents/animate.js",
  "mods/company-agents/chevron-down.svg",
  "mods/company-agents/chevron-right.svg",
  "mods/company-agents/claude-activity.ps1",
  "mods/company-agents/pixel-hq-notify.ps1",
  "mods/company-agents/state.js",
  "mods/company-status/power.js",
  "mods/company-agents/fokus.js",
  "mods/company-agents/motivasi.js",
  "mods/company-agents/motivasi.svg",
  "mods/company-agents/sholat.js",
  "mods/company-agents/kota.js",
  "mods/company-agents/led.js",
  "mods/company-agents/foto.svg",
  "mods/company-agents/garuda.svg",
  "mods/company-agents/kursi.js",
  "mods/company-agents/kursi-jaring.svg",
  "mods/company-agents/kursi-gaming.svg",
  "mods/company-agents/kursi-direktur.svg",
  "mods/company-agents/team.js",
  "mods/company-agents/tools.js",
  "mods/company-agents/panels.js",
  "mods/company-agents/desks.js",
  "mods/company-agents/claude-activity.py",
  "mods/company-agents/claude-statusline.ps1",
  "mods/company-agents/claude-statusline.sh",
  "mods/company-agents/clock.svg",
  "mods/company-agents/codex-vitals.py",
  "mods/company-agents/crew.js",
  "mods/company-agents/duck-icon.svg",
  "mods/company-agents/cast.js",
  "mods/company-agents/duck.js",
  "mods/company-agents/editor.js",
  "mods/company-agents/figures.js",
  "mods/company-agents/hermes-announce.sh",
  "mods/company-agents/hermes-setup.sh",
  "mods/company-agents/hermes-status/__init__.py",
  "mods/company-agents/hermes-status/plugin.yaml",
  "mods/company-agents/layers.svg",
  "mods/company-agents/main.js",
  "mods/company-agents/mod.json",
  "mods/company-agents/names.js",
  "mods/company-agents/pixel-hq-doctor.ps1",
  "mods/company-agents/pixel-hq-doctor.py",
  "mods/company-agents/opencode-hp/server.ts",
  "mods/company-agents/opencode-hp/tui.tsx",
  "mods/company-agents/opencode-status.js",
  "mods/company-agents/pin-off.svg",
  "mods/company-agents/pin.svg",
  "mods/company-agents/pixel-spinner.svg",
  "mods/company-agents/scene.js",
  "mods/company-agents/sparkles.svg",
  "mods/company-agents/updater.js",
  "mods/company-agents/version.json",
  "mods/company-agents/x.svg",
  "mods/company-brand/keyboard.svg",
  "mods/company-brand/main.js",
  "mods/company-brand/mod.json",
  "mods/company-brand/plus.svg",
  "mods/company-brand/search.svg",
  "mods/company-brand/settings.svg",
  "mods/company-brand/sidebar.svg",
  "mods/company-game/bug.js", "mods/company-game/bug.svg", "mods/company-game/emas.svg", "mods/company-game/fitur.svg",
  "mods/company-game/main.js", "mods/company-game/main.svg", "mods/company-game/mod.json", "mods/company-game/papan.svg",
  "mods/company-game/ular.js", "mods/company-game/uno.js",
  "mods/company-hotkeys/main.js",
  "mods/company-hotkeys/mod.json",
  "mods/company-kanban/clipimg.js",
  "mods/company-kanban/main.js",
  "mods/company-kanban/mod.json",
  "mods/company-kanban/pixel-hq-task.cmd",
  "mods/company-kanban/pixel-hq-task.ps1",
  "mods/company-kanban/pixel-hq-task.py",
  "mods/company-pane/clipimg.js",
  "mods/company-pane/close.svg",
  "mods/company-pane/copy.svg",
  "mods/company-pane/cast.js",
  "mods/company-pane/duck.js",
  "mods/company-pane/folder.js", "mods/company-pane/main.js",
  "mods/company-pane/mod.json",
  "mods/company-pane/names.js",
  "mods/company-pane/split-down.svg",
  "mods/company-pane/split-right.svg",
  "mods/company-pane/tempel.js",
  "mods/company-pane/unzoom.svg",
  "mods/company-pane/zoom.svg",
  "mods/company-spaces/chevron-down.svg",
  "mods/company-spaces/chevron-right.svg",
  "mods/company-spaces/main.js",
  "mods/company-spaces/mod.json",
  "mods/company-spaces/monitor.svg",
  "mods/company-spaces/plus.svg",
  "mods/company-spaces/server.svg",
  "mods/company-status/branch.svg",
  "mods/company-status/budget.js",
  "mods/company-status/hp-staf.js", "mods/company-status/hp.js",
  "mods/company-status/kanban-git.js", "mods/company-status/kanban-map.js", "mods/company-status/kanban-plan.js", "mods/company-status/kanban-review.js", "mods/company-status/kanban.js",
  "mods/company-status/level.js",
  "mods/company-status/main.js",
  "mods/company-status/state.js",
  "mods/company-status/mod.json",
  "mods/company-status/monitor.svg",
  "mods/company-status/server.svg",
  "mods/company-switcher/main.js",
  "mods/company-switcher/mod.json",
  "mods/company-tabs/main.js",
  "mods/company-tabs/mod.json",
  "mods/company-tabs/win-close.svg",
  "mods/company-tabs/win-max.svg",
  "mods/company-tabs/win-min.svg",
  "mods/company-tabs/win-restore.svg",
  "mods/company-toast/main.js",
  "mods/company-toast/mod.json",
  "mods/company-usage/budget.js",
  "mods/company-usage/main.js",
  "mods/company-usage/mod.json",
  "mods/company-usage/state.js",
  "themes/pixel-hq.json",
];

export function isUrgentUpdate(type) {
  const t = String(type ?? "").toLowerCase().trim();
  return t === "critical" || t === "urgent" || t === "important" || t === "hotfix" || t === "1" || t === "major";
}

export async function checkPixelHqUpdate(notifyUser = true) {
  try {
    let mine = null;
    try {
      mine = JSON.parse(await readTextFile(`${appHome()}/mods/company-agents/version.json`));
    } catch {
      mine = { version: "1.0.0" };
    }

    let latest = null;
    try {
      const commitRes = await fetch(`https://api.github.com/repos/${REPO}/commits/main`, {
        headers: { "User-Agent": "Pixel-HQ-Updater" },
      }).catch(() => null);
      if (commitRes && commitRes.ok) {
        const commitData = await commitRes.json().catch(() => null);
        const sha = commitData?.sha;
        if (sha) {
          const rawShaRes = await fetch(`https://raw.githubusercontent.com/${REPO}/${sha}/mods/company-agents/version.json`);
          if (rawShaRes.ok) latest = await rawShaRes.json().catch(() => null);
        }
      }
    } catch {}

    if (!latest?.version) {
      const res = await fetch(`https://raw.githubusercontent.com/${REPO}/main/mods/company-agents/version.json?t=${Date.now()}`);
      if (!res.ok) return null;
      latest = await res.json().catch(() => null);
    }
    if (!latest?.version) return null;

    const num = (v) => String(v).split(".").map((n) => parseInt(n, 10) || 0);
    const [a, b] = [num(latest.version), num(mine?.version)];
    const newer = [0, 1, 2].map((i) => (a[i] ?? 0) - (b[i] ?? 0)).find((d) => d !== 0) > 0;
    if (!newer) {
      setShared("pixel-hq.new-version", null);
      return null;
    }

    const curVer = mine?.version ? String(mine.version) : "";
    const newVer = String(latest.version);
    const versionLabel = curVer && curVer !== newVer ? `v${curVer} → v${newVer}` : `v${newVer}`;
    const urgent = isUrgentUpdate(latest.type);
    const upd = {
      version: newVer,
      currentVersion: curVer,
      versionLabel,
      type: latest.type ? String(latest.type) : (urgent ? "urgent" : "normal"),
      isUrgent: urgent,
      notes: latest.notes ? String(latest.notes) : "",
    };
    setShared("pixel-hq.new-version", upd);

    const dismissed = shared("pixel-hq.dismissed-version");
    if (notifyUser && dismissed !== upd.version) {
      if (urgent) {
        notify({
          title: `⚠️ Update penting Pixel HQ: ${versionLabel}`,
          body: upd.notes ? `${upd.notes} · Klik buat update sekarang` : `Update penting ${versionLabel} udah rilis · Klik buat update sekarang`,
          level: "warning",
          timeout: 30000,
          action: { name: "company-agents.update" },
        });
      } else {
        notify({
          title: "Ada update Pixel HQ",
          body: `Versi ${versionLabel} udah rilis · Klik buat update`,
          level: "info",
          timeout: 10000,
          action: { name: "company-agents.update" },
        });
      }
    }
    return upd;
  } catch {
    return null;
  }
}

let updating = false;

export async function executePixelHqUpdate() {
  if (updating) return;
  updating = true;
  setShared("pixel-hq.updating", true);
  notify({
    title: "Lagi update Pixel HQ...",
    body: "Lagi download file dari GitHub...",
    level: "info",
    timeout: 5000,
  });

  try {
    let targetSha = "main";
    const treeRes = await fetch(`https://api.github.com/repos/${REPO}/git/trees/main?recursive=1`, {
      headers: { "User-Agent": "Pixel-HQ-Updater" },
    }).catch(() => null);
    let fileList = [];
    if (treeRes && treeRes.ok) {
      const treeData = await treeRes.json().catch(() => null);
      if (treeData?.sha) targetSha = treeData.sha;
      if (Array.isArray(treeData?.tree)) {
        fileList = treeData.tree
          .filter((f) => f.type === "blob" && (f.path.startsWith("layouts/") || f.path.startsWith("mods/") || f.path.startsWith("themes/")) && !SKIP(f.path))
          .map((f) => f.path);
      }
    }
    if (!fileList.length) {
      fileList = PIXEL_HQ_FILES.filter((f) => !SKIP(f));
    }

    fileList.sort((a, b) => {
      const order = (f) => {
        if (f.includes("company-brand/main.js")) return 5;
        if (f.includes("company-agents/main.js")) return 4;
        if (f.includes("company-agents/updater.js")) return 3;
        if (f.includes("company-agents/version.json")) return 2;
        if (f.includes("layouts/pixel-hq.json")) return 1;
        return 0;
      };
      return order(a) - order(b) || a.localeCompare(b);
    });

    const changed = [];
    let newVersion = "latest";

    for (const p of fileList) {
      const url = `https://raw.githubusercontent.com/${REPO}/${targetSha}/${p}?t=${Date.now()}`;
      const res = await fetch(url);
      if (res.status === 404) continue;
      if (!res.ok) throw new Error(`HTTP ${res.status} waktu ngambil ${p}`);
      const content = await res.text();
      if (p === "mods/company-agents/version.json") {
        try { newVersion = JSON.parse(content).version; } catch {}
      }
      const targetPath = `${appHome()}/${p}`;
      const current = await readTextFile(targetPath).catch(() => null);
      if (current !== content) changed.push({ targetPath, content, current });
    }

    for (const f of changed) await writeTextFile(f.targetPath, f.content, f.current);

    setShared("pixel-hq.updated", { version: newVersion, at: Date.now() });
    setShared("pixel-hq.new-version", null);
    setShared("pixel-hq.dismissed-version", String(newVersion));
    setShared("pixel-hq.updating", null);

    notify({
      title: "Pixel HQ ke-update!",
      body: changed.length > 0 ? `Berhasil update ke v${newVersion}. Restart Herdr biar kepake.` : `Pixel HQ udah versi terbaru (v${newVersion}).`,
      level: "success",
      timeout: 8000,
    });
  } catch (err) {
    setShared("pixel-hq.updating", null);
    notify({
      title: "Update gagal",
      body: String(err?.message ?? err),
      level: "error",
      timeout: 8000,
    });
  } finally {
    updating = false;
  }
}
