// Main game di panel kiri (blok "games" di layouts/pixel-hq.json, dibuka dari tombol MAIN di footer company-brand).
// Aturannya di bug.js, ular.js, dan uno.js; di sini cuma tampilan, jeda animasi, dan simpanan.
// Semua cukup pakai mouse, jadi keyboard tetap di terminal. Timer cuma jalan selama ada ronde atau giliran bot.
// Jangan pakai setShared di sini: itu menggambar ulang semua mod.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, run, theme, shared, layout, window } from "herdr";
import * as Bug from "./bug.js";
import * as Ular from "./ular.js";
import * as Uno from "./uno.js";

const MONO = "JetBrains Mono";
const LEBAR = 240; // semua game muat di panel 268 px
const ASET = (n) => `mods/company-game/${n}.svg`;
const KAMU = "#89b4fa", LAWAN = "#f5c2e7", EMAS = "#f9e2af", MERAH = "#f38ba8", HIJAU = "#a6e3a1", GELAP = "#11111b";
const KARTU = { m: "#d9415d", k: "#e0a920", h: "#3f9d55", b: "#3b74d6", w: "#313244" };
const ISI = { s: "⊘", r: "⇄", d: "+2", p: "◆", f: "+4" };
const DAFTAR = [
  { id: "bug", nama: "TANGKAP BUG", ket: "Klik sebelum kabur · 30 dtk", gambar: ASET("bug") },
  { id: "ular", nama: "ULAR TANGGA", ket: "Lawan satu staf · lempar dadu", dadu: 5 },
  { id: "uno", nama: "UNO", ket: "Lawan dua staf · 7 kartu", kartu: "mr" },
];

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) { const found = find(child, id); if (found) return found; }
  return null;
}
const baca = (kunci) => { try { return JSON.parse(localStorage.getItem(kunci) ?? "null"); } catch { return null; } };
const simpan = (kunci, v) => { try { localStorage.setItem(kunci, JSON.stringify(v)); } catch { /* penyimpanan penuh: tetap di memori */ } };

const namaStaf = (a) => (shared("pixel-hq.names") ?? {})[a.pane]?.name ?? a.space_name ?? "Staf";
// Lawan mainnya staf yang ada di kantor; kalau kurang, ditambah penghuni tetap.
function lawan(n) {
  const nama = [...new Set(agents().map(namaStaf))].sort(() => Math.random() - 0.5);
  for (const cadangan of ["Bebek", "Kucing"]) if (!nama.includes(cadangan)) nama.push(cadangan);
  return nama.slice(0, n);
}
const nunggu = () => agents().filter((a) => a.status === "blocked");

const teks = (isi, ukuran, warna) => div().font_family(MONO).font_bold().text_size(ukuran).text_color(warna).child(isi);
const tombol = (id, isi, warna, aksi, tinggi = 24) => h_flex().id(id).flex_none().h(tinggi).px(9).items_center().justify_center().cursor_pointer()
  .border_1().border_color(`${warna}aa`).bg(`${warna}26`).hover((s) => s.bg(`${warna}4d`)).on_click(aksi).child(teks(isi, 10, warna));

const MATA = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dadu = (n, sisi = 40) => {
  const m = Math.round(sisi / 5), sela = (sisi - 4 - m * 3) / 4;
  return div().relative().size(sisi).flex_none().bg("#eff1f5").border_2().border_color("#9ca0b0")
    .children((MATA[n] ?? []).map((i) => div().absolute().left(sela + (i % 3) * (m + sela)).top(sela + Math.floor(i / 3) * (m + sela)).size(m).bg(n === 1 ? "#d20f39" : "#1e1e2e")));
};
const kartu = (k, w = 30, h = 42) => {
  const bebas = k[0] === "w";
  return div().relative().w(w).h(h).flex_none().flex().items_center().justify_center().bg(KARTU[k[0]]).border_2().border_color("#eff1f5")
    .children(bebas ? Uno.WARNA.map((c, i) => div().absolute().left((i % 2) * ((w - 4) / 2)).top(i < 2 ? 0 : (h - 4) / 2).w((w - 4) / 2).h((h - 4) / 2).bg(KARTU[c])) : [])
    .child(div().relative().when(bebas, (el) => el.px(2).bg(GELAP)).child(teks(ISI[k[1]] ?? k[1], w >= 30 ? 15 : 11, "#ffffff")));
};
const punggung = (w, h) => div().relative().w(w).h(h).flex_none().bg("#1e1e2e").border_2().border_color("#eff1f5").flex().items_center().justify_center()
  .child(div().w(w - 14).h(h - 18).bg("#d9415d"));

export default class Game extends View {
  init(_props, cx) {
    const layar = baca("layar");
    this.layar = DAFTAR.some((d) => d.id === layar) ? layar : "menu";
    const r = baca("rekor");
    this.rekor = { bug: 0, ular: [0, 0], uno: [0, 0], ...(r && typeof r === "object" ? r : {}) };
    this.bug = null; this.jeda = null; this.detak = null; this.abaikan = new Set();
    const u = baca("ular"), n = baca("uno");
    this.ular = Ular.sah(u) ? u : null;
    this.uno = Uno.sah(n) && Array.isArray(n.nama) ? n : null;
    this.tampil = this.ular ? [...this.ular.posisi] : [0, 0]; // pion di layar; menyusul posisi asli selama animasi
    this.sibuk = false; this.ronde = 0; this.pilih = null; this.sudahUno = false; this.botJalan = false;
    cx.timer.after(800, (cx) => this.lanjutkan(cx));
  }

  buka(cx, layar) {
    if (this.layar === "bug" && layar !== "bug") this.jedakan("Dijeda");
    this.layar = layar; this.pilih = null;
    simpan("layar", layar);
    if (layar === "ular" && !this.ular) this.mulaiUlar();
    if (layar === "uno" && !this.uno) this.mulaiUno();
    this.lanjutkan(cx);
    cx.notify();
  }
  // Giliran lawan yang kepotong (Herdr ditutup, mod dimuat ulang) diteruskan.
  lanjutkan(cx) {
    if (this.layar === "ular" && this.ular?.giliran === 1 && this.ular.menang === null && !this.sibuk) this.kocok(cx);
    if (this.layar === "uno") this.giliranBot(cx);
  }
  menang(game, kamu) { this.rekor[game][kamu ? 0 : 1]++; simpan("rekor", this.rekor); }

  // ---- Tangkap Bug
  mulaiBug(cx) {
    this.bug = Bug.mulai(); this.jeda = null; this.baru = false;
    this.abaikan = new Set(nunggu().map((a) => a.address)); // yang sudah nunggu sebelum ronde mulai gak menjeda
    this.jalankan(cx);
  }
  jalankan(cx) {
    this.detak?.cancel();
    let akhir = Date.now(), n = 0;
    this.detak = cx.timer.every(80, (cx) => {
      const kini = Date.now(), ms = Math.min(250, kini - akhir);
      akhir = kini;
      if (n++ % 4 === 0) {
        const a = nunggu().find((x) => !this.abaikan.has(x.address));
        if (a) { this.abaikan.add(a.address); this.jedakan(`${namaStaf(a)} nunggu jawaban kamu`, a.address); cx.notify(); return; }
        if (window()?.visible === false || find(layout(), "games")?.hidden) { this.jedakan("Dijeda"); cx.notify(); return; }
      }
      const ubah = Bug.maju(this.bug, ms);
      if (Bug.selesai(this.bug)) {
        this.detak?.cancel(); this.detak = null;
        if (this.bug.skor > this.rekor.bug) { this.rekor.bug = this.bug.skor; this.baru = true; simpan("rekor", this.rekor); }
      }
      if (ubah) cx.notify();
    });
    cx.notify();
  }
  jedakan(kenapa, alamat = null) {
    this.detak?.cancel(); this.detak = null;
    if (this.bug && !Bug.selesai(this.bug) && !this.jeda) this.jeda = { kenapa, alamat };
  }
  layarBug(t) {
    const g = this.bug, usai = g && Bug.selesai(g), sisa = g ? Math.ceil((Bug.RONDE - g.lewat) / 1000) : 30;
    const petak = (i) => {
      const b = this.jeda ? null : g?.isi[i];
      return div().id(`petak-${i}`).size(57).flex_none().flex().items_center().justify_center().cursor_pointer()
        .bg(b?.kena ? (b.kena > 0 ? "#26402f" : "#4a2536") : (i + (i >> 2)) % 2 ? "#232438" : "#2b2d44")
        .on_mouse_down("left", (_e, cx) => { if (this.detak && g) { Bug.klik(g, i); cx.notify(); } })
        .children(!b ? [] : b.kena ? [teks(b.kena > 0 ? `+${b.kena}` : String(b.kena), 16, b.kena > 0 ? HIJAU : MERAH)] : [image(ASET(b.jenis)).size(42)]);
    };
    const tirai = (isi) => v_flex().absolute().left(0).top(0).size_full().bg("#11111bdd").items_center().justify_center().gap(8).px(12).children(isi);
    const depan = !g ? [
      h_flex().gap(14).items_end().children([["bug", "+1", HIJAU], ["emas", "+3", EMAS], ["fitur", "-2", MERAH]].map(([j, n, c]) => v_flex().items_center().gap(3).child(image(ASET(j)).size(34)).child(teks(n, 11, c)))),
      teks("Yang ungu itu fitur, jangan diklik!", 10, t.muted), tombol("bug-mulai", "MULAI", HIJAU, (_e, cx) => this.mulaiBug(cx))]
      : usai ? [teks(this.baru ? "REKOR BARU!" : "WAKTU HABIS", 14, this.baru ? EMAS : t.foreground), teks(`SKOR ${g.skor}`, 20, HIJAU),
        teks(`${g.kena} ketangkap · ${g.lolos} lolos`, 10, t.muted), tombol("bug-lagi", "MAIN LAGI", HIJAU, (_e, cx) => this.mulaiBug(cx))]
        : this.jeda ? [teks(this.jeda.kenapa, 11, this.jeda.alamat ? EMAS : t.foreground).text_center(),
          h_flex().gap(6).when(Boolean(this.jeda.alamat), (el) => el.child(tombol("bug-buka", "BUKA AGENT", EMAS, () => run("agent.focus", { terminal: this.jeda.alamat }))))
            .child(tombol("bug-lanjut", "LANJUT", HIJAU, (_e, cx) => { this.jeda = null; this.jalankan(cx); }))] : null;
    return v_flex().w(LEBAR).gap(5)
      .child(h_flex().h(20).justify_between().items_center()
        .child(teks(`SKOR ${g?.skor ?? 0}`, 12, HIJAU))
        .child(teks(g && Bug.bonus(g.deret) ? `BERUNTUN +${Bug.bonus(g.deret)}` : "", 10, EMAS))
        .child(teks(`${sisa} dtk`, 12, sisa <= 5 ? MERAH : t.foreground)))
      .child(div().w(LEBAR).h(4).bg(t.raised).child(div().h_full().w(Math.round(LEBAR * sisa / 30)).bg(sisa <= 5 ? MERAH : HIJAU)))
      .child(div().relative().w(LEBAR).h(LEBAR)
        .child(v_flex().gap(4).children([0, 1, 2, 3].map((y) => h_flex().gap(4).children([0, 1, 2, 3].map((x) => petak(y * 4 + x))))))
        .when(Boolean(depan), (el) => el.child(tirai(depan))));
  }

  // ---- Ular Tangga
  mulaiUlar() {
    this.ronde++; this.sibuk = false;
    this.ular = { ...Ular.mulai(), nama: lawan(1)[0], kabar: "Klik dadunya buat mulai" };
    this.tampil = [0, 0];
    simpan("ular", this.ular);
  }
  // Satu giliran penuh: dadu muter, hasilnya langsung disimpan, lalu pionnya menyusul petak demi petak.
  kocok(cx) {
    if (this.sibuk || !this.ular || this.ular.menang !== null) return;
    this.sibuk = true;
    const ronde = this.ronde, g = this.ular;
    cx.spawn(async (cx) => {
      const batal = () => ronde !== this.ronde;
      do {
        if (g.giliran === 1) { await cx.sleep(500); if (batal()) return; }
        for (let i = 0; i < 6; i++) { this.muka = Ular.lempar(); cx.notify(); await cx.sleep(70); if (batal()) return; }
        const n = Ular.lempar(), h = Ular.jalan(g, n), siapa = h.siapa ? g.nama : "Kamu";
        this.muka = null;
        g.kabar = `${siapa} dapat ${n}`;
        simpan("ular", g);
        if (g.menang !== null) this.menang("ular", g.menang === 0);
        cx.notify();
        for (let i = 0; i < h.langkah.length; i++) {
          const loncat = h.lompat && i === h.langkah.length - 1;
          if (loncat) { g.kabar = h.lompat === "ular" ? `${siapa} digigit ular!` : `${siapa} naik tangga!`; cx.notify(); }
          await cx.sleep(loncat ? 450 : 150);
          if (batal()) return;
          this.tampil[h.siapa] = h.langkah[i];
          cx.notify();
        }
        if (g.menang !== null) g.kabar = g.menang === 0 ? "Kamu menang!" : `${g.nama} menang`;
        else if (h.lagi) g.kabar += h.siapa ? " · jalan lagi" : " · lempar lagi!";
        else if (h.mundur) g.kabar = `${siapa} kelebihan, mundur ke ${g.posisi[h.siapa]}`;
        cx.notify();
      } while (g.menang === null && g.giliran === 1);
      this.sibuk = false;
      simpan("ular", g);
      cx.notify();
    });
  }
  layarUlar(t) {
    const g = this.ular, usai = g.menang !== null && !this.sibuk, giliranku = !this.sibuk && g.giliran === 0 && !usai;
    const [a, b] = this.tampil;
    const pion = (i, warna) => {
      const n = this.tampil[i];
      if (!n) return [];
      const p = Ular.posisi(n), geser = a === b ? (i ? 11 : 2) : 6;
      return [div().id(`pion-${i}`).absolute().left(p.kolom * 24 + geser).top(p.baris * 24 + 8).w(11).h(13).bg(warna).border_2().border_color("#ffffff")
        .transition("left", 120).transition("top", 120)];
    };
    const baris = (i, nama, warna) => h_flex().gap(5).items_center().child(div().w(8).h(10).flex_none().bg(warna).border_1().border_color("#ffffff"))
      .child(div().flex_1().min_w(0).truncate().child(teks(nama, 10, g.giliran === i && !usai ? t.foreground : t.muted)))
      .child(teks(this.tampil[i] ? String(this.tampil[i]) : "start", 10, warna));
    return v_flex().w(LEBAR).gap(6)
      .child(div().relative().size(LEBAR).child(image(ASET("papan")).size(LEBAR)).children([...pion(1, "#e64595"), ...pion(0, "#1e66f5")]))
      .child(h_flex().gap(8).items_center()
        .child(div().id("dadu").flex_none().border_2().border_color(giliranku ? HIJAU : "#00000000").opacity(giliranku || this.sibuk ? 1 : 0.5)
          .when(giliranku, (el) => el.cursor_pointer().tooltip("Lempar dadu").on_click((_e, cx) => this.kocok(cx))).child(dadu(this.muka ?? g.dadu ?? 6, 40)))
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().truncate().child(teks(g.kabar ?? "", 10, usai ? (g.menang === 0 ? HIJAU : MERAH) : EMAS)))
          .child(baris(0, "Kamu", KAMU)).child(baris(1, g.nama, LAWAN)))
        .when(usai, (el) => el.child(tombol("ular-lagi", "LAGI", HIJAU, (_e, cx) => { this.mulaiUlar(); cx.notify(); }))));
  }

  // ---- UNO
  nama = (n) => (n ? this.uno.nama[n - 1] : "Kamu");
  mulaiUno() {
    this.ronde++; this.botJalan = false; this.pilih = null; this.sudahUno = false;
    this.uno = { ...Uno.mulai(), nama: lawan(2) };
    simpan("uno", this.uno);
  }
  habisGerak(cx) {
    this.pilih = null; this.sudahUno = false;
    simpan("uno", this.uno);
    if (this.uno.menang !== null) this.menang("uno", this.uno.menang === 0);
    this.giliranBot(cx);
    cx.notify();
  }
  giliranBot(cx) {
    const g = this.uno;
    if (this.botJalan || !g || g.menang !== null || g.giliran === 0) return;
    this.botJalan = true;
    const ronde = this.ronde;
    cx.spawn(async (cx) => {
      while (g.menang === null && g.giliran !== 0) {
        await cx.sleep(g.lupa === 0 ? 1800 : 1100); // waktu buat pencet UNO!
        if (ronde !== this.ronde) return;
        if (Uno.tagih(g) === 0) { g.kabar = "Lupa bilang UNO! Kamu ambil 2"; simpan("uno", g); cx.notify(); await cx.sleep(1200); if (ronde !== this.ronde) return; }
        Uno.bot(g, { nama: this.nama });
        simpan("uno", g);
        cx.notify();
      }
      this.botJalan = false;
      if (g.menang !== null) this.menang("uno", false);
      cx.notify();
    });
  }
  turunkan(cx, i, warna = null) {
    if (this.uno.tangan[0][i]?.[0] === "w" && !warna) { this.pilih = this.pilih === i ? null : i; cx.notify(); return; }
    if (Uno.main(this.uno, 0, i, { warna, uno: this.sudahUno, nama: this.nama })) this.habisGerak(cx);
  }
  layarUno(t) {
    const g = this.uno, usai = g.menang !== null, aku = !usai && g.giliran === 0, tangan = g.tangan[0];
    const bisa = tangan.map((k, i) => aku && Uno.boleh(g, 0, k) && (!g.ambil || i === tangan.length - 1));
    const kotak = (n) => {
      const main = !usai && g.giliran === n, sisa = g.tangan[n].length;
      return h_flex().flex_1().min_w(0).h(30).px(6).gap(5).items_center().bg(main ? "#3a3420" : t.raised).border_1().border_color(main ? EMAS : t.raised)
        .child(punggung(16, 22)).child(teks(String(sisa), 12, sisa === 1 ? MERAH : t.foreground))
        .child(div().flex_1().min_w(0).truncate().child(teks(sisa === 1 ? "UNO!" : this.nama(n), 9.5, sisa === 1 ? MERAH : main ? EMAS : t.muted)));
    };
    const perluUno = g.lupa === 0 || (aku && tangan.length === 2 && bisa.some(Boolean) && !this.sudahUno);
    const kanan = usai ? [tombol("uno-lagi", "MAIN LAGI", HIJAU, (_e, cx) => { this.mulaiUno(); cx.notify(); })]
      : this.pilih !== null ? [teks("Warna?", 10, EMAS), ...Uno.WARNA.map((w) => div().id(`warna-${w}`).size(22).flex_none().bg(KARTU[w]).border_2().border_color("#eff1f5").cursor_pointer().tooltip(Uno.NAMA_WARNA[w])
        .on_click((_e, cx) => this.turunkan(cx, this.pilih, w)))]
        : [...(aku && g.ambil ? [tombol("uno-lewat", "LEWAT", KAMU, (_e, cx) => { Uno.lewat(g, 0); this.habisGerak(cx); })] : []),
          ...(perluUno ? [tombol("uno-uno", "UNO!", MERAH, (_e, cx) => { if (g.lupa === 0) Uno.bilangUno(g, 0); else this.sudahUno = true; simpan("uno", g); cx.notify(); })] : []),
          ...(this.sudahUno ? [teks("UNO!", 12, MERAH)] : [])];
    const urut = tangan.map((_k, i) => i).sort((a, b) => "mkhbw".indexOf(tangan[a][0]) - "mkhbw".indexOf(tangan[b][0]) || tangan[a].localeCompare(tangan[b])); // cuma urutan tampil
    const buntu = aku && !g.ambil && !bisa.some(Boolean);
    return v_flex().w(LEBAR).gap(7)
      .child(h_flex().gap(6).child(kotak(1)).child(teks(g.arah === 1 ? "→" : "←", 12, t.muted)).child(kotak(2)).items_center())
      .child(h_flex().h(56).gap(8).items_center()
        .child(div().id("uno-tumpuk").flex_none().border_2().border_color(buntu ? HIJAU : "#00000000").opacity(aku && !g.ambil ? 1 : 0.6)
          .tooltip(`Ambil kartu · sisa ${g.tumpuk.length}`).when(aku && !g.ambil, (el) => el.cursor_pointer().on_click((_e, cx) => { if (Uno.ambil(g, 0, { nama: this.nama })) this.habisGerak(cx); }))
          .child(punggung(34, 48)))
        .child(div().flex_none().p(4).bg(KARTU[g.warna]).child(kartu(Uno.atas(g), 34, 48)))
        .child(h_flex().flex_1().min_w(0).gap(4).justify_end().items_center().children(kanan)))
      .child(div().h(15).truncate().child(teks(usai ? (g.menang === 0 ? "Kamu menang!" : `${this.nama(g.menang)} menang`) : buntu ? "Gak ada yang cocok: ambil kartu" : aku ? [g.kabar, "giliranmu"].filter(Boolean).join(" · ") : g.kabar, 10,
        usai ? (g.menang === 0 ? HIJAU : MERAH) : aku ? HIJAU : t.muted)))
      .child(div().id("uno-tangan").w(LEBAR + 6).h(140).overflow_y_scrollbar()
        .child(h_flex().w(LEBAR).flex_wrap().gap(4).children(urut.map((i) => kartu(tangan[i]).id(`kartu-${i}`).opacity(bisa[i] ? 1 : 0.38)
          .when(this.pilih === i, (el) => el.border_color(EMAS))
          .when(bisa[i], (el) => el.cursor_pointer().tooltip(Uno.namaKartu(tangan[i])).hover((s) => s.border_color(EMAS)).on_click((_e, cx) => this.turunkan(cx, i)))))));
  }

  menu(t) {
    const r = this.rekor, catatan = { bug: r.bug ? `rekor ${r.bug}` : "belum ada rekor", ular: `${r.ular[0]} menang · ${r.ular[1]} kalah`, uno: `${r.uno[0]} menang · ${r.uno[1]} kalah` };
    return v_flex().w(LEBAR).gap(8).children(DAFTAR.map((d) => h_flex().id(`game-${d.id}`).h(66).px(10).gap(11).items_center().cursor_pointer().bg(t.raised).border_1().border_color(t.raised)
      .hover((s) => s.border_color(t.accent)).on_click((_e, cx) => this.buka(cx, d.id))
      .child(h_flex().w(42).flex_none().justify_center().child(d.gambar ? image(d.gambar).size(40) : d.dadu ? dadu(d.dadu, 38) : kartu(d.kartu)))
      .child(v_flex().flex_1().min_w(0).gap(3).child(teks(d.nama, 12, t.foreground)).child(div().truncate().text_size(9.5).text_color(t.muted).font_family(MONO).child(d.ket)).child(teks(catatan[d.id], 9.5, EMAS)))));
  }

  render() {
    const t = theme(), judul = DAFTAR.find((d) => d.id === this.layar)?.nama ?? "MAIN GAME", tunggu = nunggu()[0];
    const kecil = (id, isi, tip, aksi) => div().id(id).size(20).flex_none().flex().items_center().justify_center().cursor_pointer().hover((s) => s.bg(t.hover)).tooltip(tip).on_click(aksi).child(teks(isi, 13, t.muted));
    const isi = this.layar === "bug" ? this.layarBug(t) : this.layar === "ular" && this.ular ? this.layarUlar(t) : this.layar === "uno" && this.uno ? this.layarUno(t) : this.menu(t);
    return v_flex().size_full().overflow_hidden().bg(t.chrome).border_t(1).border_color(t.surface).items_center().pt(5).gap(6)
      // sidebar diciutkan jadi rel: gak muat, tutup sendiri
      .on_size_change((s) => { if (s.width > 0 && s.width < 160) run("layout.hide", { id: "games" }); })
      .child(h_flex().w(LEBAR + 8).h(22).gap(4).items_center()
        .when(this.layar !== "menu", (el) => el.child(kecil("game-kembali", "‹", "Pilih game lain", (_e, cx) => this.buka(cx, "menu"))))
        .child(tunggu ? h_flex().id("game-tunggu").flex_1().min_w(0).h(20).px(6).items_center().cursor_pointer().bg("#f9e2af22").tooltip("Buka agent-nya")
          .on_click(() => run("agent.focus", { terminal: tunggu.address })).child(div().truncate().child(teks(`${namaStaf(tunggu)} nunggu kamu`, 10.5, EMAS)))
          : h_flex().flex_1().min_w(0).px(4).gap(6).items_center().child(svg(ASET("main")).size(14).flex_none().text_color(t.accent)).child(teks(judul, 11, t.foreground)))
        .child(kecil("game-tutup", "×", "Tutup", () => run("layout.hide", { id: "games" }))))
      .child(isi);
  }
}
