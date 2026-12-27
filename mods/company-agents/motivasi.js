// Kalimat di papan motivasi pada dinding kantor. Gambarnya (motivasi.svg) dibuat dari daftar ini: satu lembar, satu petak
// per kalimat dari atas ke bawah. Habis mengubah daftarnya: node tools/gambar-motivasi.mjs
export const PETAK = { w: 128, h: 104 };
export const MOTIVASI = [
  "Satu langkah kecil tetap maju",
  "Capek? Istirahat, bukan berhenti",
  "Urus yang bisa kamu kendalikan",
  "Satu halaman hari ini sudah cukup",
  "Masa depan dibangun dari hari ini",
  "Selesai lebih baik dari sempurna",
  "Mulai dulu, semangat menyusul",
  "Kamu sudah sejauh ini. Lanjut!",
  "Fokus satu hal, yang lain nanti",
  "Tidak semua pikiran harus dipercaya",
  "Hari berat juga akan lewat",
  "1% lebih baik setiap hari",
  "Baca sedikit, langsung praktik",
  "Saingi dirimu yang kemarin",
  "Gagal itu data, bukan akhir",
  "Tarik napas. Kamu bisa!",
];
// Ganti tiap 10 menit; `geser` = berapa kali papannya diklik.
export const urutan = (ms, geser = 0) => (Math.floor(ms / 600000) + geser) % MOTIVASI.length;
