// Tes fitur 3.13: set pahlawan super, tiga model kursi, dan Garuda Pancasila di tembok. Jalankan: sh tests/run-js.sh
import { GROUPS, castName, castOf } from "./cast.js";
import { NAMES } from "./names.js";
import { KURSI, CAMPUR, UKURAN, kursiMeja, berkasKursi } from "./kursi.js";
import { sceneLayout } from "./scene.js";

let failed = 0, passed = 0;
const ok = (v, n) => { if (v) passed++; else { failed++; print(`GAGAL: ${n}`); } };

// pahlawan
const p = GROUPS.find((g) => g.id === "pahlawan");
ok(p?.names.length === 20 && new Set(p.names).size === 20 && p.names.every((n) => NAMES.includes(n)), "20 pahlawan, semuanya bisa jadi nama staf");
ok(castName("teko blirik 2") === "Teko Blirik" && castName("METEOR") === "Meteor" && castName("Teko") === null, "nama pahlawan dikenali");
ok(p.names.every((n) => castOf(n).arm && castOf(n).leg), "pahlawan punya lengan dan kaki");

// kursi
ok(KURSI.length === 3 && new Set(KURSI.map(berkasKursi)).size === 3 && KURSI.every((k) => k.id !== CAMPUR), "tiga model kursi");
ok(KURSI.every((k) => [0, 1, 7].every((i) => kursiMeja(k.id, i, 3) === k)), "satu model buat semua meja");
for (let kolom = 1; kolom <= 9; kolom++) {
  const m = Array.from({ length: 27 }, (_, i) => kursiMeja(CAMPUR, i, kolom).id);
  ok(new Set(m.slice(0, 3)).size === 3 || kolom < 3, `campur, ${kolom} kolom: tiga meja pertama beda`);
  ok(new Set(m).size === 3 && m.every((v, i) => i % kolom === 0 || v !== m[i - 1]), `campur, ${kolom} kolom: sebelahnya selalu beda`);
  ok(kolom === 1 || m.every((v, i) => i < kolom || v !== m[i - kolom]), `campur, ${kolom} kolom: depannya selalu beda`);
}
ok(kursiMeja(undefined, 0) === KURSI[0] && kursiMeja("gak-ada", 1, 2) === KURSI[1], "pilihan rusak = campur");
ok(UKURAN.w % 2 === 1, "kursi punya kolom tengah");

// Garuda: di kiri foto, gak menimpa papan, jendela, foto, rak, atau dispenser, dan gak keluar dari tembok
let ada = 0, salah = [];
const kena = (a, b) => b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
for (let w = 160; w <= 1600; w += 12) for (let h = 300; h <= 1300; h += 20) for (const target of [false, true]) {
  const L = sceneLayout(w, h, target), g = L.garuda;
  if (Boolean(g) !== Boolean(L.foto)) salah.push(`${w}x${h} foto tanpa Garuda`);
  if (!g) continue;
  ada++;
  if (g.x + g.w > L.foto.x || g.y < 4 || g.y + g.h > L.rackTop - 14 || [L.foto, L.motto, L.goal, L.board, L.sign, L.cooler, ...L.wins].some((b) => kena(g, b))) salah.push(`${w}x${h}`);
}
ok(ada > 500 && !salah.length, `Garuda menimpa sesuatu di ${salah.length} dari ${ada} ukuran: ${salah.slice(0, 8)}`);

print(`${passed} lolos, ${failed} gagal`);
if (failed) imports.system.exit(1);
