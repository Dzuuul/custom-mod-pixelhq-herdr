// Tiga model kursi kantor. Gambarnya satu SVG per model (tools/gambar-kursi.mjs), 77 x 82 satuan di skala 1: tengahnya sejajar
// badan staf, dan 17 satuan teratas menonjol di atas kepalanya. Pilihannya di dialog Figur kolam, tab Kursi.
export const KURSI = [
  { id: "jaring", label: "Jaring ergonomis", ket: "Rangka putih, sandaran jaring, sandaran kepala terpisah" },
  { id: "gaming", label: "Gaming", ket: "Jok balap hitam dengan garis merah" },
  { id: "direktur", label: "Direktur", ket: "Kulit coklat berkancing dengan paku emas" },
];
export const CAMPUR = "campur"; // tiap meja beda
export const UKURAN = { w: 77, h: 82, atas: 17 };
export const berkasKursi = (k) => `mods/company-agents/kursi-${k.id}.svg`;

// Kursi meja ke-i: model pilihan, atau bergiliran. Kalau kolomnya kelipatan tiga, tiap baris digeser satu biar gak sama terus ke bawah.
export function kursiMeja(pilihan, i, kolom = 1) {
  const n = KURSI.length;
  return KURSI.find((k) => k.id === pilihan) ?? KURSI[(i + (kolom % n ? 0 : Math.floor(i / kolom))) % n];
}
