// Menggambar mods/company-agents/motivasi.svg dari daftar bawaan di motivasi.js.
//   node tools/gambar-motivasi.mjs
import { writeFileSync, readFileSync } from "node:fs";
const DIR = new URL("../mods/company-agents/", import.meta.url);
const { MOTIVASI, lembar } = await import("data:text/javascript," + encodeURIComponent(readFileSync(new URL("motivasi.js", DIR), "utf8")));
writeFileSync(new URL("motivasi.svg", DIR), lembar(MOTIVASI));
