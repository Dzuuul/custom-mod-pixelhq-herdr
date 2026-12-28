// Papan LED jadwal sholat di atas dinding kantor (isi dan gambarnya: sholat.js). View sendiri di dalam kantor: tiap putaran teks
// cuma papan kecil ini yang dirender ulang, bukan seluruh kantor (render yang lewat dari sekitar 50 ms diputus Herdr).
import { View, div, image } from "gpui-kit";
import * as fs from "fs/promises";
import { shared, settings, window, appHome, readTextFile, openOverlay, checking } from "herdr";
import { keadaan, isi, pita, lembarAngka, potong, kotaBernama, kotaBawaan, jam, LATAR, LEMBAR, TINGGI_LED, HIJAU, KUNING } from "./sholat.js";

// Gambar buatan sendiri disimpan dengan nama dari isinya, karena image() mengingat gambar per nama file.
export async function saveSvg(dir, svg) {
  let h = 5381; for (let i = 0; i < svg.length; i++) h = ((h * 33) ^ svg.charCodeAt(i)) >>> 0;
  const file = `${dir}/${h.toString(16)}.svg`;
  await fs.mkdir(`${appHome()}/${dir}`, { recursive: true }).catch(() => {});
  if ((await readTextFile(`${appHome()}/${file}`).catch(() => null)) !== svg) await fs.writeFile(`${appHome()}/${file}`, svg);
  return file;
}
// Pilihan di dialognya (shared "pixel-hq.sholat" = { kota }), atau ibu kota zona waktu komputer ini.
export const kotaSholat = () => kotaBernama(shared("pixel-hq.sholat")?.kota) ?? kotaBawaan(-new Date().getTimezoneOffset() / 60);
const LAJU = 40, DIR = "pixel-hq-sholat"; // piksel per detik; folder gambarnya

export class Led extends View {
  init(_props, cx) {
    this.width = 256;
    if (!checking()) { cx.timer.every(1000, (cx) => this.tick(cx)); cx.timer.after(50, (cx) => this.tick(cx)); }
  }

  // Jamnya ganti pas menitnya, dan teksnya mulai lagi dari depan tiap satu putaran selesai. Gesernya dikerjakan Herdr
  // (transition), jadi satu putaran cuma dua render: balik ke awal, lalu jalan.
  tick(cx) {
    if (window()?.visible === false) return;
    const now = Date.now(), minute = Math.floor(now / 60000), k = keadaan(now, kotaSholat());
    if (minute !== this.minute) { this.minute = minute; cx.notify(); }
    if (k.kunci !== this.kunci) {
      this.kunci = k.kunci;
      cx.spawn(async (cx) => {
        try {
          const p = pita(isi(k)), angka = this.angka ?? await saveSvg(DIR, lembarAngka()), file = await saveSvg(DIR, p.svg);
          if (this.kunci !== k.kunci) return;
          const old = this.file;
          Object.assign(this, { angka, file, w: p.w });
          this.putar(cx);
          // sisa hari atau kota yang lalu
          for (const n of await fs.readdir(`${appHome()}/${DIR}`)) if (![angka, file, old].includes(`${DIR}/${n}`)) await fs.unlink(`${appHome()}/${DIR}/${n}`).catch(() => {});
        } catch { this.kunci = null; } // mis. disk penuh: dicoba lagi sedetik kemudian
      });
    } else if (this.file && now >= this.end) this.putar(cx);
  }
  putar(cx) {
    const run = this.run = (this.run ?? 0) + 1;
    this.ms = Math.round((this.w / LAJU) * 1000);
    this.go = false;
    this.end = Date.now() + this.ms + 200;
    cx.notify();
    cx.timer.after(80, (cx) => { if (this.run === run) { this.go = true; cx.notify(); } });
  }

  render() {
    const k = keadaan(Date.now(), kotaSholat()), W = Math.floor(this.width), H = LATAR.h;
    const at = (x, y, w, h) => div().absolute().left(x).top(y).w(w).h(h);
    const cut = (x, y, w, h, from) => at(x, y, w, h).overflow_hidden().child(image(this.angka).absolute().left(-from.x).top(-from.y).w(LEMBAR.w).h(LEMBAR.h));
    const digits = (text, color, x) => [...text].map((ch) => { const from = potong(ch, color), el = cut(x, 4, from.w, TINGGI_LED, from); x += from.w; return el; });
    const wide = (text) => [...text].reduce((n, ch) => n + potong(ch, HIJAU).w, 0);
    const clock = jam(k.kini), left = k.masuk ? "" : `-${jam(k.sisa)}`, x0 = 8 + wide(clock), x1 = W - (left ? wide(left) + 6 : 2);
    const bar = (x) => at(x, 0, 2, H).bg("#1f2b3a");
    const all = Object.entries(k.hari).map(([n, m]) => `${n[0]}${n.slice(1).toLowerCase()} ${jam(m)}`).join(" · ");
    return div().id("led-sholat").mx(6).mb(4).p(1).h(H + 4).flex_none().cursor_pointer().bg("#0a0c14").border_1().border_color("#454b66")
      .tooltip(`${k.kota.nama}: ${all} · klik buat ganti kota`)
      .on_click(() => openOverlay({ mod: "company-agents", kind: "dialog", frame: "none", width: 380, height: 452, props: { sholat: true } }))
      .child(div().relative().w_full().h(H).bg("#050807").overflow_hidden()
        .on_size_change((s, cx) => { const w = s.width / (Number(settings()?.zoom) || 1); if (Math.abs(w - this.width) > 1) { this.width = w; cx.notify(); } })
        .when(Boolean(this.file), (el) => el
          .child(cut(0, 0, W, H, { x: 0, y: 0 }))
          .children(digits(clock, HIJAU, 4))
          // transition harus ikut di render pertama putaran ini juga, biar Herdr tahu berangkatnya dari 0
          .child(at(x0 + 2, 4, Math.max(0, x1 - x0 - 4), TINGGI_LED).overflow_hidden()
            .child(div().id(`led-teks-${this.run}`).absolute().left(this.go ? -this.w : 0).top(0).w(this.w * 2).h(TINGGI_LED).transition("left", { duration: this.ms, easing: "linear" })
              .child(image(this.file).w(this.w * 2).h(TINGGI_LED))))
          .child(bar(x0 - 2)).when(Boolean(left), (e2) => e2.child(bar(x1)).children(digits(left, KUNING, x1 + 4)))));
  }
}
