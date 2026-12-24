// Menu nama folder di header panel: apa yang bisa dibuka dan dengan perintah apa. Tanpa impor "herdr", jadi bisa dites langsung.

// Nama distro dari terminal yang menjalankan wsl.exe; "" = distro bawaan atau bukan WSL (sama dengan company-agents/team.js).
export function wslDistro(terminal) {
  const argv = terminal?.foreground?.argv;
  if (!/(^|[\\/])wsl(\.exe)?$/i.test(String(argv?.[0] ?? ""))) return "";
  const i = argv.findIndex((x) => x === "-d" || x === "--distribution");
  return i >= 0 ? String(argv[i + 1] ?? "") : "";
}

// Tiap pilihan: { id, label } plus salah satu dari copy (teks), tab (argumen tab.new), atau cmd + args.
// Jalurnya selalu argumen sendiri, gak pernah disisipkan ke teks perintah shell.
export function folderActions(path, platform, { remote = false, distro = "" } = {}) {
  const wsl = !remote && platform === "windows" && path.startsWith("/");
  const inWsl = ["wsl.exe", ...(distro ? ["-d", distro] : []), "--cd", path];
  const out = [{ id: "salin", label: "Salin jalurnya", copy: path },
    { id: "terminal", label: "Terminal baru di sini", tab: wsl ? { argv: inWsl } : { folder: path } }];
  if (remote) return out; // folder di mesin lain gak bisa dibuka program di komputer ini
  if (wsl) {
    out.push({ id: "code", label: "Buka di VS Code", cmd: inWsl[0], args: [...inWsl.slice(1), "-e", "bash", "-lic", "code ."] },
      { id: "file", label: "Buka di Explorer", cmd: inWsl[0], args: [...inWsl.slice(1), "-e", "bash", "-lic", "explorer.exe ."], anyCode: true });
  } else if (platform === "windows") {
    const p = path.replace(/\//g, "\\");
    out.push({ id: "code", label: "Buka di VS Code", cmd: "code.cmd", args: [p] }, { id: "file", label: "Buka di Explorer", cmd: "explorer.exe", args: [p], anyCode: true }); // explorer selalu keluar 1
  } else if (platform === "macos") {
    out.push({ id: "code", label: "Buka di VS Code", cmd: "open", args: ["-a", "Visual Studio Code", path] }, { id: "file", label: "Buka di Finder", cmd: "open", args: [path] });
  } else out.push({ id: "code", label: "Buka di VS Code", cmd: "code", args: [path] }, { id: "file", label: "Buka di pengelola file", cmd: "xdg-open", args: [path] });
  return out;
}
