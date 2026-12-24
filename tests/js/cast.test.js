// Karakter per staf (cast.js): tiap nama di names.js punya karakter sendiri, tetap, dan gak keluar dari kanvas badan.
import { castOf, castSoon, castQueue, castName, GROUPS } from "./cast.js";
import { NAMES } from "./names.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; print("GAGAL", m); } };

// kantor dan galeri memesan dulu, timer yang membuat (di luar waktu gambar)
ok(castSoon("Rusa") === null && castSoon("rusa 2") === null && castSoon("") === null, "yang belum dibuat dipesan dulu");
ok(castQueue(1000) && castSoon("Rusa") && castSoon("Rusa") === castSoon("rusa 2"), "pesanan dibuat, nama yang sama satu karakter");
ok(!castQueue(1000), "gak ada pesanan = gak usah gambar ulang");
castSoon("Gajah"); castSoon("Budi");
ok(castQueue(0) && castSoon("Budi") === null && castQueue(0) && castSoon("Budi") !== null, "waktunya habis = sisanya di giliran berikutnya");

const drawn = GROUPS.flatMap((g) => g.names);
ok(NAMES.every((n) => castName(n) === n), `semua nama staf punya karakter: ${NAMES.filter((n) => castName(n) !== n)}`);
ok(drawn.every((n) => NAMES.includes(n)), `gak ada karakter tanpa nama: ${drawn.filter((n) => !NAMES.includes(n))}`);
ok(new Set(drawn).size === drawn.length, "gak ada nama yang digambar dua kali");

const seen = new Map();
for (const n of NAMES) {
  const { art, ...rest } = castOf(n), key = JSON.stringify([art, rest]);
  ok(!seen.has(key), `${n} kembar dengan ${seen.get(key)}`);
  seen.set(key, n);
  ok(art.every(([x, y, w, h]) => x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 250 && y + h <= 200), `${n} di dalam kanvas`);
  ok([...art.map((a) => a[4]), rest.eye, rest.arm, rest.hand, rest.leg, rest.white, rest.mouth, rest.glint].every((c) => c === undefined || /^#[0-9a-f]{6}$/i.test(c)), `${n} warnanya sah`);
  ok(rest.desk.length <= 45 && art.length <= 65, `${n} kebanyakan kotak: ${art.length}, ngetik ${rest.desk.length}`); // satu kotak = satu elemen Herdr
}

ok(castName("Mochi 2") === "Mochi" && castName("  rusa ") === "Rusa" && castName("si pus") === "Si Pus" && castName("Ikan Koi 3") === "Ikan Koi", "angka, spasi, dan huruf besar gak ngaruh");
ok(castName("Kucing Oren") === "Si Pus" && castName("Pak Singa") === "Simba", "kata umum dikenali");
ok(castName("Backend") === null && castName("Rusak") === null, "nama lain, atau yang cuma mirip, bukan binatang");
ok(castOf("Daus").skirt && !castOf("Budi").skirt && ["Backend", "Zaki", "Laras"].every((n) => !castOf(n).skirt), "sarung cuma punya Daus");
ok(castOf("") === null && castOf(null) === null && castOf(undefined) === null, "tanpa nama = karakter program");
ok(castOf("Backend") === castOf("backend "), "nama lain dapat orang yang tetap");
const made = ["Backend", "Frontend", "Zaki", "Laras", "DevOps", "Pak Bos", "QA", "Rahmat", "小明", "🦆"].map((n) => JSON.stringify(castOf(n).art));
ok(new Set(made).size >= 9, `orang rakitan beda-beda: ${new Set(made).size}/10`);

const avg = (k) => Math.round(NAMES.reduce((s, n) => s + castOf(n)[k].length, 0) / NAMES.length);
ok(avg("art") <= 45 && avg("desk") <= 25, `rata-rata kotak: ${avg("art")}, ngetik ${avg("desk")}`);
print(`${pass} lolos, ${fail} gagal`);
if (fail) imports.system.exit(1);
