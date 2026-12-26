// Tes aturan game di company-game (bug.js, ular.js, uno.js). Jalankan: sh tests/run-js.sh
import GLib from "gi://GLib";
import * as Bug from "./bug.js";
import * as Ular from "./ular.js";
import * as Uno from "./uno.js";
let n = 0, gagal = 0;
const ok = (c, m) => { n++; if (!c) { gagal++; print(`GAGAL ${m}`); } };
// acak berulang yang sama tiap kali, biar kegagalan bisa diulang
const benih = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };

// ---- Tangkap Bug
{
  const g = Bug.mulai(), acak = benih(1);
  let muncul = 0;
  for (let t = 0; t < 40000; t += 80) { const s = g.isi.filter(Boolean).length; Bug.maju(g, 80, acak); if (g.isi.filter(Boolean).length > s) muncul++; }
  ok(Bug.selesai(g) && g.lewat === Bug.RONDE, "ronde berhenti pas 30 detik");
  ok(muncul > 30 && g.isi.every((b) => !b), `bug bermunculan (${muncul}), papan bersih di akhir`);
  ok(g.skor === 0 && g.lolos > 15, "gak diklik: skor 0, semuanya lolos");
  ok(Bug.klik(g, 0) === 0, "habis waktu: klik gak dihitung");
  const h = Bug.mulai();
  const taruh = (jenis) => { h.isi[3] = { jenis, sampai: 9999 }; };
  taruh("bug"); ok(Bug.klik(h, 3) === 1 && h.skor === 1, "bug = 1");
  ok(Bug.klik(h, 3) === 0 && h.skor === 1 && h.deret === 1, "klik dobel di petak yang sama gak dihitung dan gak memutus deret");
  taruh("emas"); Bug.klik(h, 3); ok(h.skor === 4, "emas = 3");
  taruh("fitur"); Bug.klik(h, 3); ok(h.skor === 2 && h.deret === 0, "fitur = -2, deret putus");
  for (let i = 0; i < 5; i++) { taruh("bug"); Bug.klik(h, 3); }
  ok(h.skor === 2 + 4 + 2, "tangkapan ke-5 berturut-turut dapat bonus");
  Bug.klik(h, 9); ok(h.deret === 0, "meleset: deret putus");
  h.skor = 1; taruh("fitur"); Bug.klik(h, 3); ok(h.skor === 0, "skor gak pernah minus");
}

// ---- Ular Tangga
{
  const kunci = Object.keys(Ular.LOMPAT).map(Number), tujuan = Object.values(Ular.LOMPAT);
  ok(tujuan.every((x) => !kunci.includes(x)) && new Set(tujuan).size === tujuan.length && !kunci.includes(100) && !kunci.includes(1), "gak ada lompatan beruntun");
  const [, isi] = GLib.file_get_contents(`${ARGV[0].replace(/company-kanban\/main\.js$/, "company-game/papan.svg")}`);
  ok(new TextDecoder().decode(isi).includes(`LOMPAT: ${Ular.TANDA} `), "papan.svg cocok sama LOMPAT (kalau gagal: node tools/gambar-game.mjs)");
  const p = (x) => { const q = Ular.posisi(x); return `${q.kolom},${q.baris}`; };
  ok(p(1) === "0,9" && p(10) === "9,9" && p(11) === "9,8" && p(20) === "0,8" && p(100) === "0,0", "jalur zigzag");
  let g = Ular.mulai(), h = Ular.jalan(g, 2);
  ok(g.posisi[0] === 21 && h.lompat === "tangga" && h.langkah.join() === "1,2,21" && g.giliran === 1, "naik tangga, giliran pindah");
  h = Ular.jalan(g, 6); ok(g.posisi[1] === 6 && h.lagi && g.giliran === 1, "angka 6: jalan lagi");
  g.posisi = [98 - 1, 50]; g.giliran = 0;
  h = Ular.jalan(g, 4); ok(h.langkah.join() === "98,99,100,99,80" && h.mundur && g.posisi[0] === 80 && g.menang === null, "kelebihan: mundur, lalu kena ular");
  g.posisi = [94, 50]; g.giliran = 0; h = Ular.jalan(g, 6);
  ok(g.menang === 0 && !h.lagi && h.langkah.length === 6, "pas 100: menang");
  ok(Ular.sah(g) && !Ular.sah(null) && !Ular.sah({ ...g, posisi: [1, 101] }), "simpanan rusak ditolak");
  let paling = 0;
  for (let s = 1; s <= 300; s++) { const a = benih(s), x = Ular.mulai(); let i = 0; while (x.menang === null && i < 3000) { Ular.jalan(x, Ular.lempar(a)); i++; } paling = Math.max(paling, i); }
  ok(paling < 3000, `300 permainan selesai (paling lama ${paling} lemparan)`);
}

// ---- UNO
{
  ok(Uno.dek().length === 108 && Uno.dek().filter((k) => k[0] === "w").length === 8, "108 kartu");
  const meja = (tangan, atas, lain = {}) => {
    const sisa = Uno.dek();
    for (const k of [...tangan.flat(), atas]) sisa.splice(sisa.indexOf(k), 1);
    return { tumpuk: sisa, buang: [atas], tangan: tangan.map((x) => [...x]), warna: atas[0], giliran: 0, arah: 1, ambil: false, lupa: null, menang: null, kabar: "", ...lain };
  };
  let g = meja([["m5", "b7", "h9", "wp", "wf"], ["k1", "k2"], ["k3", "k4"]], "m7");
  ok(["m5", "b7", "wp"].every((k) => Uno.boleh(g, 0, k)) && !Uno.boleh(g, 0, "h9"), "warna sama, angka sama, atau bebas");
  ok(!Uno.boleh(g, 0, "wf"), "+4 ditolak selama masih punya warnanya");
  ok(!Uno.boleh(g, 1, "k1"), "bukan giliran: ditolak");
  ok(!Uno.main(g, 0, 3) && g.tangan[0].length === 5, "kartu bebas wajib pilih warna");
  ok(Uno.main(g, 0, 3, { warna: "h" }) && g.warna === "h" && g.giliran === 1, "pilih warna");
  g = meja([["ms", "k1", "k2"], ["b1", "b2"], ["b3", "b4"]], "m7"); Uno.main(g, 0, 0); ok(g.giliran === 2, "lewati");
  g = meja([["mr", "k1", "k2"], ["b1", "b2"], ["b3", "b4"]], "m7"); Uno.main(g, 0, 0); ok(g.giliran === 2 && g.arah === -1, "balik arah");
  g = meja([["md", "k1", "k2"], ["b1", "b2"], ["b3", "b4"]], "m7"); Uno.main(g, 0, 0); ok(g.giliran === 2 && g.tangan[1].length === 4, "+2: ambil dan dilewati");
  g = meja([["wf", "k1", "k2"], ["b1", "b2"], ["b3", "b4"]], "m7"); Uno.main(g, 0, 0, { warna: "k" }); ok(g.giliran === 2 && g.tangan[1].length === 6 && g.warna === "k", "+4");
  g = meja([["m1", "m2"], ["b1", "b2"], ["b3", "b4"]], "m7"); Uno.main(g, 0, 0); ok(g.lupa === 0, "lupa bilang UNO");
  ok(Uno.tagih(g) === 0 && g.tangan[0].length === 3 && g.lupa === null, "ditagih 2 kartu");
  g = meja([["m1", "m2"], ["b1", "b2"], ["b3", "b4"]], "m7"); Uno.main(g, 0, 0); Uno.bilangUno(g, 0); ok(Uno.tagih(g) === null && g.tangan[0].length === 1, "telat bilang UNO tapi masih sempat");
  g = meja([["m1", "m2"], ["b1", "b2"], ["b3", "b4"]], "m7"); Uno.main(g, 0, 0, { uno: true }); ok(g.lupa === null, "bilang UNO duluan");
  g = meja([["m1"], ["b1"], ["b3"]], "m7"); Uno.main(g, 0, 0); ok(g.menang === 0 && g.lupa === null, "kartu habis: menang");
  g = meja([["m1", "k5"], ["b1"], ["b3"]], "h7"); g.tumpuk.push("h2"); g.tumpuk.splice(g.tumpuk.indexOf("h2"), 1);
  Uno.ambil(g, 0); ok(g.giliran === 0 && g.ambil && !Uno.boleh(g, 0, "m1") && Uno.boleh(g, 0, "h2") && !Uno.ambil(g, 0), "habis ambil: cuma kartu itu yang boleh, gak bisa ambil lagi");
  ok(Uno.lewat(g, 0) && g.giliran === 1, "lewat");
  g = meja([["m1", "k5"], ["b1"], ["b3"]], "h7"); g.tumpuk.push(...g.tumpuk.splice(g.tumpuk.indexOf("b9"), 1));
  Uno.ambil(g, 0); ok(g.giliran === 1, "ambil kartu yang gak cocok: giliran langsung pindah");
  const s = Uno.mulai(benih(5)); s.nama = ["A", "B"];
  ok(Uno.sah(JSON.parse(JSON.stringify(s))) && !Uno.sah({ ...s, tumpuk: s.tumpuk.slice(1) }) && !Uno.sah(null) && !Uno.sah({}), "simpanan rusak ditolak");

  // 400 permainan penuh; pemain 0 asal main (kadang lupa UNO). Jumlah kartu selalu 108 dan selalu ada pemenang.
  let utuh = true, macet = 0; const juara = [0, 0, 0];
  for (let b = 1; b <= 400; b++) {
    const a = benih(b), x = Uno.mulai(a); let i = 0;
    for (; x.menang === null && i < 4000; i++) {
      Uno.tagih(x, a);
      if (x.giliran) Uno.bot(x, { acak: a });
      else {
        const j = x.tangan[0].findIndex((k, q) => Uno.boleh(x, 0, k) && (!x.ambil || q === x.tangan[0].length - 1));
        if (j >= 0) Uno.main(x, 0, j, { warna: "mkhb"[Math.floor(a() * 4)], uno: a() < 0.5, acak: a });
        else if (!Uno.ambil(x, 0, { acak: a })) Uno.lewat(x, 0);
      }
      if (i % 25 === 0 && !Uno.sah(x)) utuh = false;
    }
    if (x.menang === null) macet++; else juara[x.menang]++;
    if (!Uno.sah(x)) utuh = false;
  }
  ok(utuh, "kartunya selalu utuh 108");
  ok(macet === 0, `gak ada permainan yang macet (${macet})`);
  ok(juara.every((x) => x > 40), `semua bisa menang (${juara})`);
}
print(`${n - gagal} lolos, ${gagal} gagal`);
if (gagal) imports.system.exit(1);
