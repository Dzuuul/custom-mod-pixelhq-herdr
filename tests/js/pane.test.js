// Tes nama folder di header panel (company-pane/main.js), diambil dari sumbernya. Jalankan: sh tests/run-js.sh
import GLib from "gi://GLib";

const src = new TextDecoder().decode(GLib.file_get_contents(ARGV[1])[1]);
const at = src.indexOf("function folderInfo(");
const folderInfo = new Function(`${src.slice(at, src.indexOf("\n}", at) + 2)}\nreturn folderInfo;`)();

let failed = 0, passed = 0;
const same = (cwd, home, want) => {
  const got = JSON.stringify(folderInfo(cwd, home));
  if (got === JSON.stringify(want)) passed++; else { failed++; print(`GAGAL: ${cwd} -> ${got}`); }
};
same("/home/u/proyek/api", "/home/u", { name: "api", path: "~/proyek/api" });
same("/home/u/proyek/api/", "/home/u", { name: "api", path: "~/proyek/api" });
same("/home/u", "/home/u", { name: "~", path: "~" });
same("/home/udin/x", "/Users/u", { name: "x", path: "~/x" });
same("/home/u2/x", "/home/u", { name: "x", path: "~/x" });
same("/srv/web", "/home/u", { name: "web", path: "/srv/web" });
same("/", "/home/u", { name: "/", path: "/" });
same("C:\\Users\\u\\api", "C:\\Users\\u", { name: "api", path: "~\\api" });
same("D:\\kerja\\api", "C:\\Users\\u", { name: "api", path: "D:\\kerja\\api" });
same("/home/wsl/api", "C:\\Users\\u", { name: "api", path: "~/api" });
same("C:\\Users\\u2", "C:\\Users\\u", { name: "u2", path: "C:\\Users\\u2" });
same("", "/home/u", null);
same(undefined, "/home/u", null);

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
