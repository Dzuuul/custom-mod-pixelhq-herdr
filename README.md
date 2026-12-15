# custom-mod-pixelhq-herdr

[![Tes](https://github.com/Dzuuul/custom-mod-pixelhq-herdr/actions/workflows/tes.yml/badge.svg)](https://github.com/Dzuuul/custom-mod-pixelhq-herdr/actions/workflows/tes.yml)

Versi custom dari layout **[Pixel HQ](https://github.com/bnhan2710/pixel-hq)** untuk **Herdr**:
antarmuka berbahasa Indonesia santai, papan kanban yang bisa menyuruh agent kerja, dan pemantau usage Claude Code.

> Dasarnya Pixel HQ commit `1e09cc1` (MIT). Lihat [NOTICE.md](NOTICE.md).

![Papan kanban](docs/kanban.png)

## Apa yang beda dari Pixel HQ asli

| Perubahan | Di mana |
| --- | --- |
| **Bahasa Indonesia santai/gaul** di semua tampilan: status bar, sidebar, panel, form rekrut, editor figur, lembar hotkey, notifikasi updater, nama jabatan | semua mod `company-*` |
| **Nama staf acak dan unik**: tiap terminal baru (staf baru / sesi baru) dapat nama orang, binatang, atau peliharaan yang belum dipakai staf lain | `company-agents/names.js`, `company-pane` |
| **Pencarian staf dua bahasa**: `ngetik`, `santai`, `kelar`, `nunggu` dan padanan Inggrisnya sama-sama jalan | `company-agents` |
| **Papan Kanban** (dialog 3 kolom + panel kanan) dan mesin yang mengirim task ke staf, dengan **EDIT**, **STOP**, dan **LIHAT** di kartu | `company-kanban`, `company-status/kanban.js`, `layouts/pixel-hq.json` |
| Kanban yang **tahu kapan berhenti**: task ditahan kalau usage Claude hampir habis, kartu **PERLU JAWABAN** kalau staf nanya balik, batas waktu yang bisa menghentikan agent, dan biaya/token per task | `company-status/kanban.js`, `company-kanban` |
| **`pixel-hq-task`**: tambah task ke kanban dari terminal, skrip, atau agent | `company-kanban/pixel-hq-task.*`, `install.sh`/`install.ps1` |
| **Hotkey** `Ctrl+Shift+J` (Kanban), `Ctrl+Shift+M` (Usage), dan `Ctrl+Shift+I` ([gambar jadi jalur file](#hotkey-gambar-jadi-jalur-file)), tampil juga di lembar HOTKEY | `install.sh`/`install.ps1` (`keys.json`), `company-hotkeys` |
| Tombol **KANBAN** di bar atas dan status bar (dengan jumlah task jalan, nanya balik, ditahan, dan gagal) | `company-tabs`, `company-status` |
| **Usage Claude Code**: chip `SESI`/`MINGGU` di status bar, notifikasi (bawaan 80% dan 95%, bisa diganti), dialog riwayat dan pemakaian per staf | `company-status`, `company-usage`, `company-agents/claude-statusline.sh` |
| **[Pratinjau tempelan](#pratinjau-tempelan-di-claude-code)** di Claude Code: thumbnail `[Image #N]` dengan ukuran dan perkiraan token, dan isi `[Pasted text #N]` | `company-pane/tempel.js`, `company-pane/clipimg.js` |
| **Gambar di task kanban**: tempel, seret, atau pilih gambar; jalurnya ikut dikirim ke agent | `company-kanban`, `company-status/kanban.js` |
| **Updater dari repo ini**, bukan dari Pixel HQ asli, jadi tombol update gak menimpa perubahan lokal | `company-agents/updater.js` |
| **`uninstall.sh`** untuk mencopot atau memulihkan dari backup | `uninstall.sh` |
| **MusicBox dihapus** (tombol, hotkey, mod, area radio di rak) | `company-status`, `company-agents`, `company-hotkeys` |
| **Installer dan uninstaller Windows** (PowerShell, tanpa Python/`sh`) + statusLine & hook aktivitas versi PowerShell | `install.cmd`, `install.ps1`, `uninstall.cmd`, `uninstall.ps1`, `company-agents/*.ps1` |
| **Windows + Claude Code di WSL**: usage, riwayat, dan hasil kerja kanban dibaca juga dari home WSL (yang terbaru dipakai), cuma dari distro yang lagi jalan, jadi WSL gak ikut dinyalakan; stasiun bernama `~` memakai nama folder kerja agent | `company-status/state.js`, `company-usage/state.js`, `company-spaces`, label `agent.cwd` |

Yang sengaja tetap bahasa Inggris: perintah yang dikirim ke AI dari tombol "Rapikan pakai AI" di editor figur.

## Syarat

- [Herdr](https://herdr.dev) terpasang dan **sudah pernah dijalankan** (supaya `~/.config/herdr-app` ada).
- Linux/macOS: `python3` dan `sh`. Windows: cukup Windows PowerShell 5.1 (bawaan Windows 10/11),
  **tanpa** Python, `sh`, atau Git Bash.
- Opsional: Claude Code (`~/.claude`) untuk usage, hasil kerja di kanban, dan animasi aktivitas.

## Pasang (Linux/macOS)

```sh
git clone https://github.com/Dzuuul/custom-mod-pixelhq-herdr.git
cd custom-mod-pixelhq-herdr
sh install.sh
herdr-app do layout.switch '{"name":"pixel-hq"}'
herdr-app status        # "errors" harus kosong
```

`install.sh` melakukan ini, berurutan:

1. **Backup** kondisi lama ke `~/backups/herdr/sebelum-custom-pixelhq-<waktu>.tar.gz`
   (isi `~/.config/herdr-app` dan `~/.claude/settings.json`). Kalau backup gagal, pemasangan dibatalkan.
2. Menyalin `layouts/pixel-hq.json`, `themes/pixel-hq.json`, dan semua mod `company-*`
   ke `~/.config/herdr-app`. Mod `company-*` yang sudah ada **ditimpa**, file lain tidak disentuh.
   Lalu menambahkan hotkey Kanban (`ctrl-shift-j`) dan Usage (`ctrl-shift-m`) ke `keys.json`, di bagian
   `layout:pixel-hq` (jadi cuma aktif di layout ini). Tombol yang sudah kamu pakai buat hal lain gak ditimpa,
   cuma dilewati dengan pesan. Catatan: Herdr berhenti menambahkan shortcut bawaan baru ke `keys.json`
   yang pernah diubah; ini juga berlaku kalau kamu sendiri pernah mengubahnya.
   Terakhir, memasang perintah terminal `pixel-hq-task` ke `~/.local/bin` (file dengan nama sama yang bukan
   punya Pixel HQ gak ditimpa).
3. Kalau `~/.claude` ada:
   - menyalin `pixel-hq-statusline.sh` dan menambahkan `statusLine` ke `settings.json`
     **hanya kalau belum ada** (punyamu tidak ditimpa),
   - memasang hook aktivitas lewat `claude-activity.py install` (hook lain dipertahankan).

Folder konfigurasi lain bisa dipakai lewat `HERDR_APP_HOME=/path sh install.sh`.
Setelah `git pull`, jalankan `sh install.sh` lagi untuk memasang versi terbaru.

## Pasang (Windows)

Clone repo ini di Windows, lalu **klik dua kali `install.cmd`**. Atau dari terminal (cmd/PowerShell):

```powershell
git clone https://github.com/Dzuuul/custom-mod-pixelhq-herdr.git
cd custom-mod-pixelhq-herdr
.\install.cmd
herdr-app do layout.switch --name pixel-hq
herdr-app status        # "errors" harus kosong
```

`install.cmd` hanya menjalankan `powershell -NoProfile -ExecutionPolicy Bypass -File install.ps1`,
jadi ExecutionPolicy komputer tidak perlu diubah. Langkahnya sama dengan versi Linux:

1. **Backup** ke `%USERPROFILE%\backups\herdr\sebelum-custom-pixelhq-<waktu>.zip`
   (isi `%USERPROFILE%\.config\herdr-app` dan `.claude\settings.json`; socket `herdr-app.sock` dilewati).
2. Menyalin layout, tema, dan mod `company-*` ke `%USERPROFILE%\.config\herdr-app`
   (pakai `robocopy /MIR`, jadi isi mod disamakan persis dengan repo; file lain tidak disentuh).
3. Kalau `%USERPROFILE%\.claude` ada:
   - menyalin `claude-statusline.ps1` ke `.claude\pixel-hq-statusline.ps1` dan memasang `statusLine`
     kalau belum ada, atau kalau yang terpasang versi Pixel HQ lama (`sh ...pixel-hq-statusline.sh`, yang
     butuh Python). StatusLine milikmu sendiri tidak ditimpa,
   - memasang hook aktivitas lewat `claude-activity.ps1 install` (hook lain dipertahankan,
     `settings.json` di-backup ke `settings.json.pixel-hq.bak`).
4. Menambahkan hotkey Kanban dan Usage ke `keys.json`, sama seperti di Linux.
5. Memasang perintah `pixel-hq-task` ke `%LOCALAPPDATA%\Microsoft\WindowsApps` (folder itu biasanya sudah ada di PATH).
   Kalau gak ada di PATH, installer menampilkan jalur lengkap `pixel-hq-task.cmd` buat dipakai langsung.

Folder konfigurasi lain: `$env:HERDR_APP_HOME = "D:\herdr"; .\install.cmd`.

Bedanya dengan Linux, semuanya versi PowerShell (`mods/company-agents/*.ps1`), bukan `sh` + Python:

- **statusLine** (`claude-statusline.ps1`): isi dan label sama dengan `claude-statusline.sh`, termasuk
  riwayat usage (`claude-usage-history.json`) serta token dan biaya per sesi.
  Mod `company-agents` di Windows juga memakai skrip ini saat Herdr start, dengan perintah yang sama persis,
  jadi installer dan mod tidak saling timpa.
- **Hook aktivitas** (`claude-activity.ps1`): matcher-nya `Bash|PowerShell` (Claude Code di Windows punya
  dua tool shell). PowerShell butuh beberapa ratus ms untuk start, jadi hook yang jalan di sekitar setiap
  perintah, subagent, dan giliran dipasang **`"async": true`** (Claude Code tidak menunggunya);
  hanya `SessionStart`/`SessionEnd` yang sinkron. Hook `Stop` juga menyimpan pesan terakhir agent buat kartu kanban.
  Hook `Stop` yang dipasang versi lama tetap dikenali, jadi gak perlu pasang ulang hook buat fitur ini.
- Perintahnya `powershell -NoProfile -ExecutionPolicy Bypass -File "C:/..."`, jalan baik saat Claude Code
  memakai Git Bash maupun PowerShell untuk hook.

### Dipasang ke Claude Code, bukan cuma Herdr

Dua hal ini mengubah `~/.claude/settings.json`:

- `statusLine`: menulis usage ke `~/.local/state/pixel-hq/claude-usage.json` (plus riwayatnya di
  `claude-usage-history.json`), dan label terminal Herdr (context, model, effort, token, biaya).
- hook aktivitas: label terminal untuk animasi, dan pesan terakhir agent di akhir tiap giliran
  (`~/.local/state/pixel-hq/last/<terminal>.json`) buat ditampilkan di kartu kanban.

Backup `settings.json` ada di langkah 1. `sh uninstall.sh` (Windows: `uninstall.cmd`) mencabut keduanya (lihat bawah).

## Cara pakai Kanban

Buka lewat tombol **KANBAN** (bar atas = panel kanan, status bar = dialog lebar), `Ctrl+Shift+J`, atau palet perintah "Papan kanban".

1. Isi judul (dan detail), lalu pilih:
   - **SPACE**: sesi/space yang mengerjakan,
   - **STAF**: sesi terminal di space itu (pakai nama stafnya, mis. `Luna`), atau `otomatis`,
   - **MODEL** (opus/sonnet/haiku/fable) dan **EFFORT** (low…max), atau `bawaan`,
   - **PRIORITAS**: `tinggi` dikirim duluan kalau beberapa task nunggu staf yang sama,
   - **BATAS**: batas waktu kerja agent (10/30/60/120 menit), lalu **LEWAT BATAS**: `ingatkan` (notifikasi + kartu
     ditandai) atau `hentikan` (agent disuruh berhenti, kartu ditandai DIHENTIKAN). Waktu nunggu jawabanmu gak dihitung,
   - **SETELAH**: task ini baru dikirim setelah task yang dipilih masuk Selesai,
   - **+ GAMBAR**: lampirkan gambar (lihat [Gambar di task](#gambar-di-task)).
2. **+ TAMBAH** → masuk kolom **Antrean**.
3. **KERJAKAN ▶** → pindah ke **Sedang dikerjakan**. Mesin (jalan tiap 3 detik selama Herdr terbuka):
   - mengirim `/model` dan `/effort` bila dipilih (hanya ke sesi Claude Code), lalu task-nya, lewat `hc send`,
   - menunggu kalau stafnya sibuk atau task yang ditunggu belum kelar,
   - membuka tab Claude baru bila space itu belum punya agent (MODEL dan EFFORT ikut lewat `--model`/`--effort`),
   - memindahkan kartu ke **Selesai** saat staf kembali nganggur, dengan notifikasi, durasi, dan biayanya,
   - **mengembalikan model/effort** staf ke setelan sebelum task (lewat `/model` dan `/effort` lagi),
   - menaruh **HASIL** (pesan terakhir agent) di kartu. Klik kotaknya untuk melihat lengkap,
   - mencatat **biaya dan token** task itu (mis. `$0.42 · 12k token`), dari selisih angka statusline staf
     sebelum dan sesudah task.

Di tiap kartu: **▲ ▼** mengubah urutan (di antara kartu dengan prioritas sama), **PRIO** mengganti prioritas,
**ULANGI ↻** mengirim ulang task yang gagal atau sudah selesai.

- **EDIT** (kartu di Antrean, atau yang gagal/dihentikan) mengisi form atas dengan isi task itu. Ubah judul, detail,
  atau pilihannya, lalu **SIMPAN ✓** (atau **BATAL**). Di pilihan SETELAH, task yang nunggu task ini gak muncul,
  jadi gak bisa bikin dua task saling nunggu. Task yang keburu jalan waktu kamu edit gak diubah.
- **STOP ■** (kartu yang lagi dikerjakan) menyuruh agent berhenti, sama kayak menekan Esc di terminalnya.
  Kartunya ditandai **DIHENTIKAN** (oranye, gak dihitung sebagai gagal), model/effort staf dikembalikan,
  dan **ULANGI** mengirimnya lagi.
- **LIHAT ▸** membuka terminal staf yang pegang task itu (dialog kanban ditutup biar gak nutupin).

**PERLU JAWABAN** (pink): kalau baris terakhir balasan agent berupa pertanyaan ("Mau pakai A atau B?"), kartunya
gak dipindah ke Selesai. Kartu tetap di "Sedang dikerjakan", pertanyaannya tampil di kartu, dan muncul notifikasi.
Klik **JAWAB ▸** buat buka terminalnya; setelah kamu jawab, mesin lanjut memantau seperti biasa. Kalau pertanyaannya
cuma basa-basi ("Ada lagi yang bisa dibantu?"), klik **KELAR ✓**. Selama nunggu jawaban, task yang menunggu task ini
ikut nunggu, staf itu gak dikasih task lain, dan model/effort-nya belum dikembalikan.

**DITAHAN** (hijau toska): kalau usage Claude sesi 5 jam atau minggu ini sudah **95%** ke atas, task yang belum terkirim
ke staf Claude ditunda, dengan catatan kapan usage-nya reset (mis. "dikirim setelah reset 14:00"). Task dikirim sendiri
setelah reset. Task juga **DITAHAN** kalau balasan terakhir staf Claude tujuannya berupa pertanyaan (termasuk dari obrolanmu
sendiri), biar task gak terkirim sebagai jawaban. **KIRIM AJA** mengirimnya sekarang juga. Staf selain Claude Code gak ditahan. Butuh statusLine Pixel HQ
(sumber angka usage-nya).

**Task gagal** ditandai merah (kartu tetap di kolom "Sedang dikerjakan") kalau: pengiriman gagal 5 kali,
stafnya hilang sebelum kelar, tab agent baru gak muncul dalam 1 menit, atau balasan agent berupa error
(`API Error`, batas usage). Notifikasi muncul dan jumlahnya tampil di tombol KANBAN.

**EKSPOR** menyimpan papan ke `pixel-hq-kanban-<waktu>.json` (bisa diimpor lagi) dan `.md` (buat dibaca)
di folder yang kamu pilih. **IMPOR** mengambil task dari file JSON ekspor: task yang sudah ada gak didobel,
space dicocokkan lewat nama, dan task yang tadinya jalan masuk Antrean dulu.

Data task ada di `~/.config/herdr-app/pixel-hq-kanban.json` (per komputer, tidak ikut repo).

### Gambar di task

Lampirkan sampai 6 gambar per task (screenshot bug, desain, diagram) dengan salah satu cara ini:

- **tempel** gambar (`Ctrl+V`) di kolom judul atau detail,
- **seret** file gambar ke form,
- klik **+ GAMBAR** buat memilih file.

Thumbnail-nya muncul di bawah form (× buat melepas) dan di kartu. Klik thumbnail buat membukanya, atau seret ke terminal
mana pun buat menempel jalurnya. Waktu task dikirim, jalur file gambarnya ditulis di akhir prompt
("Gambar lampiran (buka file-nya): …"), dan agent membukanya sendiri. Staf di mesin lain (`vps/t7`) dapat salinannya
lewat `hc put` dulu, jadi jalurnya jalur di mesin itu. Tab agent baru di space mesin lain belum dapat gambarnya.

Gambarnya disalin ke `~/.config/herdr-app/pixel-hq-kanban-img/` dan dihapus bareng task-nya (HAPUS, BERSIHKAN).
Gambar yang gak jadi dipakai (BATAL, form ditutup) dibuang; sisanya dibersihkan setelah sehari. EKSPOR menulis
jalurnya; IMPOR cuma membawa gambar yang file-nya ada di komputer ini. `uninstall.sh --purge` menghapus foldernya.

### Tambah task dari terminal: `pixel-hq-task`

```sh
pixel-hq-task "Perbaiki tes yang gagal"                    # masuk Antrean
pixel-hq-task -k "Update dependensi" -d "jangan major"     # langsung Sedang dikerjakan
pixel-hq-task -k -s api -m sonnet -e high -p tinggi --batas 30 --hentikan "Review PR #12"
git diff | pixel-hq-task -k -d - "Review perubahan ini"    # detail dari stdin
pixel-hq-task -h                                           # semua pilihan
```

Tanpa `-s`, task masuk ke space terminal Herdr tempat perintah itu dijalankan, atau ke space yang lagi dibuka kalau
dijalankan di luar Herdr. Agent di Herdr juga bisa memakainya buat menitipkan pekerjaan lanjutan ke papan.
Perintahnya cuma menulis `pixel-hq-kanban-inbox.json`; mesin kanban mengambilnya dalam beberapa detik (atau waktu
Herdr dibuka lagi). Kartunya bertanda `⌨ terminal`. Task yang kamu hapus dari papan gak muncul lagi.

Windows (`pixel-hq-task.ps1`, pilihannya gaya PowerShell, boleh disingkat huruf pertamanya):

```powershell
pixel-hq-task "Perbaiki tes yang gagal"
pixel-hq-task -Kerjakan -Space api -Model sonnet -Batas 30 -Hentikan "Review PR #12"
git diff | pixel-hq-task -K -Stdin "Review perubahan ini"
```

Yang update lewat tombol update (bukan `install.sh`) belum punya perintah `pixel-hq-task` di PATH: jalankan installer
sekali lagi, atau panggil langsung `python3 ~/.config/herdr-app/mods/company-kanban/pixel-hq-task.py`.

**Catatan:**
- Model dikembalikan lewat alias (`opus`, `sonnet`, …) dari nama model yang dilaporkan statusline.
  Kalau sebelumnya kamu pakai versi model tertentu, hasilnya bisa versi terbaru dari keluarga yang sama.
- Hasil kerja butuh hook aktivitas terpasang (otomatis lewat `install.sh`/`install.cmd`) dan Claude Code.
  Begitu juga PERLU JAWABAN, yang membaca hasil kerja itu.
- Biaya/token per task dihitung dari angka sesi staf. Kalau di staf yang sama kamu ngetik sendiri selama task jalan,
  pemakaian itu ikut terhitung ke task-nya.
- Papan bisa diubah dari dialog waktu mesinnya lagi nulis. Keduanya saling menunggu dan menggabungkan perubahan,
  jadi task gak terkirim dua kali dan klikmu gak hilang. Kalau kamu memindah atau mengulang task di saat yang sama,
  pilihanmu yang dipakai.

## Usage Claude Code

![Usage Claude Code](docs/usage.png)

- Chip **CLAUDE · SESI · MINGGU** di status bar. Arahkan kursor untuk waktu reset, klik (atau `Ctrl+Shift+M`) untuk membuka dialog.
- **Notifikasi** saat sesi 5 jam atau minggu ini lewat **80%** dan **95%**, sekali per jendela usage.
  Tombol **PERINGATAN** di dialog mengganti ambangnya: 80·95 → 70·90 → 50·80·95 → 90 → mati.
- Dialog **Usage Claude**: grafik sesi 5 jam (24 jam terakhir) dan mingguan (14 hari),
  serta tabel **per staf** (model, context, token, biaya perkiraan) untuk sesi yang lagi terbuka.
  Bisa juga dibuka dari palet perintah: "Usage Claude".

Riwayat mulai terkumpul setelah dipasang, jadi grafiknya baru terisi setelah beberapa jam pemakaian.

![Status bar](docs/statusbar.png)

## Nama staf

Tiap terminal yang belum punya nama otomatis dikasih nama acak dari daftar ±110 nama orang, binatang, dan
peliharaan (`mods/company-agents/names.js`). Nama gak boleh kembar antar staf; kalau semua nama dasar sudah
terpakai, ditambah angka (`Mochi 2`). Namanya muncul di meja staf, header panel, kanban, dan dialog usage,
dan bisa dicari lewat kotak "Cari staf".

- Mau ganti? Klik nama di header panel. Nama pilihanmu juga dijaga supaya gak kembar.
- Tersimpan di `~/.config/herdr-app/pixel-hq-names.json` (kunci = id panel), jadi nama bertahan selama panelnya ada.
- Panel yang sudah hilang lebih dari 5 menit dibuang dari file itu, supaya namanya bisa dipakai lagi.
- Ini berlaku untuk semua terminal (termasuk shell biasa), bukan cuma agent.

## Label "Ngerjain <folder>"

Di bawah nama tiap staf ada `Ngerjain <Folder>` selama agent-nya bekerja atau nunggu jawaban; sesudah kelar tinggal
`<Folder>`. Namanya diambil dari folder tempat agent-nya jalan
(label `agent.cwd` dari statusline; kalau gak ada, folder panelnya). Folder home gak ditampilkan.
Di bawahnya ada model dan effort (mis. `Sonnet 5.5 · medium`), juga dari statusline.

- **Warna per proyek:** nama folder selalu dapat warna yang sama (warnanya cuma 8, jadi bisa ada yang kembar).
- **Judul sesi:** judul yang dipasang Claude (mis. `Peta port VPS`) tampil di bawah folder; lengkapnya di tooltip.
- **Cari staf:** nama folder dan judul sesi ikut dicari.
- **Rapor harian:** klik jam di dinding buat lihat waktu kerja agent per proyek. Dihitung tiap agent selesai atau
  nunggu jawaban, selama Herdr terbuka, dan mulai lagi dari nol tiap hari (bukan jam kerja kamu).

- **Meja per proyek:** staf dari proyek yang sama duduk berurutan; kalau sebaris, dapat karpet dan papan nama.
  Meja bisa digeser dan tetap di tempatnya selama yang lain masih kebagian lantai. Kalau dijatuhkan di meja lain, keduanya
  tukar tempat, jadi meja gak pernah bertumpuk. **Klik kanan lantai** buat menyusun ulang.
- **Panel sempit:** kalau stafnya banyak, judul sesi lalu model disembunyikan dulu sebelum mejanya dikecilkan sekali
  (semuanya tetap ada di tooltip). Yang tetap gak kebagian meja dihitung di chip **+N lagi**.
- **Intip balasan:** arahkan kursor ke meja buat lihat balasan terakhir agent (butuh hook aktivitas, Claude Code).
- **TIM ▸** (pojok kanan bawah lantai): daftar proyek yang pernah dikerjakan. **LANJUTKAN** membuka tab baru dengan
  `claude --continue` (sesi terakhir **di folder itu**; dua sesi di satu folder cuma yang terbaru yang kelanjut),
  **+ BARU** merekrut staf dengan sesi baru. Kalau masih ada staf aktif yang foldernya belum ketahuan, ada
  peringatan dan tombol LANJUTKAN SEMUA disembunyikan. Daftarnya di `~/.config/herdr-app/pixel-hq-team.json`.
- **Laporan standup:** di popup jam dinding, **SALIN LAPORAN STANDUP** menyalin waktu agent dan judul sesi per proyek
  untuk hari kerja sebelumnya dan hari ini (riwayat disimpan 14 hari, mulai dari versi 2.5.0).
- **Notifikasi sistem:** waktu jendela Herdr gak di depan, staf yang kelar atau nunggu jawaban memunculkan notifikasi
  Windows (atau `notify-send` di Linux). Isinya cuma nama staf dan proyek. Di Windows muncul atas nama
  "Windows PowerShell"; matikan di Settings → System → Notifications.

Tombol lain di pojok kanan bawah lantai:

- **GIT:** cek proyek di daftar tim: file yang belum di-commit dan commit yang belum di-push. Berguna sebelum pindah
  komputer. Cuma membaca (gak pernah commit atau push); **FETCH + CEK** menjalankan `git fetch` dulu, biar commit dari
  komputer lain ketahuan. Folder WSL dicek lewat `wsl.exe`. Stash gak ikut dicek.
- **SERVER:** port yang lagi dibuka di komputer ini (di Windows: di WSL), dengan nama proses dan foldernya kalau
  kelihatan (butuh `ss`). **BUKA ↗** membuka `http://localhost:<port>`; gak semua port itu web (mis. database).
- **PROMPT:** simpan perintah yang sering diketik. Klik meja staf dulu, lalu **PROMPT → TEMPEL**: teksnya masuk ke
  staf itu **tanpa Enter** (isi clipboard keganti). Staf yang lagi nunggu jawaban ditolak. Daftarnya di
  `~/.config/herdr-app/pixel-hq-prompts.json`.
- **Peringatan konteks:** begitu konteks seorang staf sampai 85%, muncul notifikasi sekali (siap lagi setelah turun
  di bawah 70%). Klik tumpukan kertas di mejanya buat `/compact`.

Buat **antrean tugas**, pakai Kanban: pilih staf tujuan, lalu tugasnya dikirim waktu staf itu kosong.

Kalau label kosong, jalankan doctor (`doctor.cmd`, atau `sh doctor.sh`): jalur WSL ikut dicek.

**Claude di WSL di dalam Herdr Windows:** Herdr cuma tahu folder PowerShell yang menjalankan `wsl.exe`,
jadi datanya harus dilaporkan dari WSL. Pasang dua-duanya: `install.cmd` di Windows (menambah `HC_TERMINAL_ID`
dan `PIXELHQ_HC` ke `WSLENV` milik user) dan `sh install.sh` di WSL (statusline; butuh `~/.config/herdr-app` di WSL).
Habis itu **restart Herdr dan buka terminal baru**; terminal lama masih pakai environment lama.
Labelnya muncul setelah Claude menggambar statusline.

## Pratinjau tempelan di Claude Code

Claude Code cuma menulis `[Image #1]` atau `[Pasted text #1 +20 lines]` di kotak input waktu kamu menempel, tanpa
memperlihatkan isinya. Di layout pixel-hq, header panel staf Claude menampilkan isi tempelan itu di sebelah kiri chip
status:

- **gambar** jadi thumbnail. Arahkan mouse buat lihat lebih besar, dengan ukuran, besar file, dan **perkiraan token**:
  Claude membaca gambar per petak 28×28 piksel, dan gambar yang lebih besar dari 2576 px di sisi terpanjang atau
  4.784 token (model Claude 4.7 ke atas; model lama 1568 px / 1.568 token) diperkecil dulu. Kalau diperkecil, kartunya
  menulis ukuran yang dilihat Claude, karena tulisan kecil bisa gak kebaca lagi. Gambar yang melewati batas API
  (8000 px per sisi, 10 MB setelah base64) diberi titik merah. Klik buat buka ukuran penuh.
- **teks** jadi chip `≡ N` dengan jumlah barisnya. Arahkan mouse buat lihat 24 baris pertamanya, klik buat menyalinnya lagi.
- tempelan hilang sendiri begitu prompt dikirim atau tandanya kamu hapus. `#N` atau `≡N` tanpa isi artinya pratinjaunya
  gak ada; arahkan mouse ke situ buat lihat sebabnya.

Cara kerjanya: yang ditempel gak pernah lewat Herdr (Ctrl+V diteruskan ke Claude Code, yang membaca clipboard
sendiri). Jadi header panel membaca layar terminal yang lagi pegang keyboard tiap 0,7 detik (`hc read`), dan begitu ada
tanda baru, isi clipboard saat itu diambil. Gambar disalin ke `~/.config/herdr-app/pixel-hq-tempel/` (dihapus waktu
thumbnail hilang; sisa Herdr yang ditutup sebelum prompt dikirim dibuang setelah 12 jam). Teks cuma disimpan di memori,
dan baru ditampilkan kalau jumlah barisnya cocok dengan `+N lines`. Gak ada yang dikirim ke mana pun.

- Linux: butuh `xclip` (dipakai dulu kalau ada X/XWayland) atau `wl-paste`. Claude Code juga butuh salah satunya buat
  menempel gambar, jadi biasanya sudah ada. macOS: `osascript`. Windows: PowerShell.
- Batasannya, karena isinya diambil dari clipboard dan bukan dari Claude Code:
  - gambar yang **di-drag** ke terminal, atau prompt lama yang dipanggil lagi dengan ↑, bisa menampilkan isi clipboard
    yang lain dengan yang benar-benar terlampir,
  - kalau clipboard-mu berubah kurang dari sedetik setelah menempel, yang tampil isi clipboard yang baru,
  - tanda yang sudah ada sebelum Herdr memantau terminal itu (mis. setelah Herdr dibuka ulang) tampil tanpa isi,
  - perkiraan token mengikuti aturan API; kalau Claude Code memperkecil gambarnya sendiri sebelum dikirim, angkanya bisa lebih kecil.

### Hotkey: gambar jadi jalur file

`Ctrl+Shift+I` di terminal mana pun di layout pixel-hq menyimpan gambar di clipboard ke
`~/.config/herdr-app/pixel-hq-gambar/gambar-<waktu>.png`, lalu menempel jalurnya (tanpa Enter). Berguna buat agent
atau program yang gak bisa membaca gambar dari clipboard (Codex, OpenCode, Hermes, shell). Caranya: clipboard dipinjam
sebentar buat jalurnya, lalu gambarnya dikembalikan, jadi kamu masih bisa menempel gambar yang sama lagi.

- Terminal di mesin lain: gambarnya dikirim ke sana dulu (`hc put`), yang ditempel jalur di mesin itu.
- Kalau clipboard berisi file yang disalin dari file manager, jalur file aslinya yang ditempel.
- Gambar di folder itu dibuang setelah seminggu. Tombolnya dilewati installer kalau sudah kamu pakai buat hal lain.

## Update

Updater bawaan Pixel HQ sekarang mengecek **repo ini** (`mods/company-agents/version.json` di branch `main`),
bukan Pixel HQ asli. Notifikasi update muncul kalau versi di GitHub lebih baru dari yang terpasang.
Tombol update mengunduh `layouts/`, `themes/`, dan `mods/` dari repo ini, lalu Herdr perlu direstart.

Buat yang merawat repo ini: **naikkan `version` di `mods/company-agents/version.json`** setiap merilis perubahan,
kalau gak, updater gak tahu ada versi baru. Update lewat tombol gak menyentuh `~/.claude/settings.json`;
kalau ada perubahan hook, statusline, hotkey, atau perintah `pixel-hq-task`, jalankan `sh install.sh` (Windows: `install.cmd`).

## Mencopot / memulihkan

```sh
sh uninstall.sh                  # copot mod, layout, tema, hook, statusLine, hotkey, dan pixel-hq-task (data disimpan)
sh uninstall.sh --purge          # sekalian hapus data kanban (termasuk gambarnya) dan riwayat usage
sh uninstall.sh --restore        # kembalikan kondisi dari backup terbaru yang dibuat install.sh
sh uninstall.sh --restore FILE   # dari backup tertentu (daftarnya: ls ~/backups/herdr/)
```

Sebelum mengubah apa pun, `uninstall.sh` juga membackup kondisi sekarang ke
`~/backups/herdr/sebelum-uninstall-pixelhq-<waktu>.tar.gz`. Hook, `statusLine`, dan hotkey lain milikmu gak disentuh.

Windows (klik dua kali `uninstall.cmd`, atau dari terminal dengan pilihannya):

```powershell
.\uninstall.cmd                    # copot mod, layout, tema, hook, statusLine, hotkey, dan pixel-hq-task (data disimpan)
.\uninstall.cmd -Purge             # sekalian hapus data kanban (termasuk gambarnya) dan riwayat usage
.\uninstall.cmd -Restore           # kembalikan kondisi dari backup terbaru yang dibuat install.cmd
.\uninstall.cmd -Restore FILE.zip  # dari backup tertentu (daftarnya: dir %USERPROFILE%\backups\herdr)
```

Sama seperti versi Linux, kondisi sekarang di-backup dulu ke `%USERPROFILE%\backups\herdr\sebelum-uninstall-pixelhq-<waktu>.zip`.

Kembali ke Pixel HQ asli: `sh uninstall.sh`, lalu pasang dari <https://github.com/bnhan2710/pixel-hq>.

## Kalau ada yang gak jalan: doctor

```sh
sh doctor.sh                 # Linux/macOS, dari folder repo
```

Windows: klik dua kali `doctor.cmd` di folder repo. Tanpa folder repo, jalankan salinan yang terpasang:
`python3 ~/.config/herdr-app/mods/company-agents/pixel-hq-doctor.py` atau
`powershell -NoProfile -ExecutionPolicy Bypass -File "%USERPROFILE%\.config\herdr-app\mods\company-agents\pixel-hq-doctor.ps1"`.

Doctor gak mengubah apa pun. Yang dicek:
- versi yang terpasang, dan apakah semua file Pixel HQ ada,
- error yang dilaporkan Herdr dan layout yang lagi aktif,
- hotkey, statusLine, dan hook Claude Code,
- data usage, kanban, dan inbox `pixel-hq-task`,
- di Windows: distro WSL yang lagi jalan, tanpa menyalakan yang mati.

Tiap temuan ditandai `ok`, `info`, `AWAS`, atau `MASALAH`, dengan saran perbaikannya. Laporan disimpan ke
`~/pixel-hq-doctor-<waktu>.txt` (di Windows juga disalin ke clipboard), buat ditempel waktu lapor masalah. Isinya gak
memuat judul task, balasan agent, atau isi `settings.json` selain bagian Pixel HQ, dan folder home ditulis `~`.

## Tes

Tiap push dan pull request menjalankan [GitHub Actions](.github/workflows/tes.yml):

- **Linux**:
  - pemeriksaan repo (`tests/check_repo.py`): daftar file updater cocok dengan isi repo, skrip Windows ASCII,
    JSON valid, `state.js` dan `clipimg.js` tiap mod sama,
  - tes JavaScript mod di gjs (`tests/run-js.sh`): mesin kanban (termasuk gambar lampiran), baca state dari WSL,
    dialog kanban, updater, pratinjau tempelan (termasuk perkiraan token dari contoh dokumentasi API),
  - pasang dan copot di home tiruan (`tests/linux-install.sh`): install, statusLine, hook Stop, `pixel-hq-task`,
    doctor, `--restore`, `--purge`.
- **Windows** (Windows PowerShell 5.1 di runner Windows GitHub, `tests/windows.ps1`):
  - sintaks, ASCII, dan CRLF semua `.ps1`/`.cmd`,
  - lalu alur yang sama dengan Linux, termasuk `pixel-hq-task` lewat PATH dan `uninstall.cmd`.

Semuanya bisa dijalankan sendiri dengan perintah di atas (tes JS butuh `gjs`). Tes gak menyentuh Herdr dan Claude Code
yang terpasang: semuanya pakai folder home sementara yang dihapus setelahnya.

## Susunan repo

```
layouts/pixel-hq.json     layout (sudah ada blok `kanban` di panel kanan)
themes/pixel-hq.json      tema
mods/company-*/           mod Pixel HQ + perubahan lokal
mods/company-usage/       dialog usage Claude (riwayat dan per staf)
install.sh / uninstall.sh pasang, copot, pulihkan (Linux/macOS)
install.cmd, install.ps1  pemasang Windows
uninstall.cmd, .ps1       copot dan pulihkan di Windows
doctor.sh, doctor.cmd     diagnosa pemasangan (mods/company-agents/pixel-hq-doctor.*)
tests/                    tes otomatis (lihat bagian Tes)
docs/                     gambar README
```

## Peringatan

- Fitur kanban, usage, dan nama staf diuji di Linux (WSL2 dan Linux desktop). Pesan `MESA/EGL` di WSL itu noise GPU, bukan error.
- Installer Windows diuji di Windows 11 (PowerShell 5.1) dengan folder home tiruan: backup, salin mod, statusLine, dan hook
  (termasuk lewat Git Bash, cmd, dan PowerShell), tapi belum di sesi Claude Code sungguhan.
- **Versi Windows untuk HASIL kerja, riwayat usage, token/biaya per staf, hotkey, `pixel-hq-task.ps1`, dan `uninstall.ps1` belum dicoba di Windows.**
  Kodenya mengikuti versi Linux, tapi belum pernah dijalankan di PowerShell. Kalau ada yang error, kabari lewat issue.
- Pratinjau gambar tempel dan tampilan gambar di kanban diuji di Herdr Linux (GNOME Wayland, xclip lewat XWayland);
  pembaca kotak input diuji dengan layar Claude Code sungguhan. Pratinjau teks tempel dan hotkey `Ctrl+Shift+I` baru
  diuji per bagian (pembacaan layar, clipboard, dan pengembalian gambar ke clipboard), belum ujung ke ujung.
  Penyalin dan pengembali clipboard versi macOS (`osascript`) dan Windows (PowerShell) belum pernah dijalankan.
- Di Windows, sebagian fitur bawaan Pixel HQ yang memakai `sh`/`python3` (worktree crew, plugin Hermes,
  vitals Codex/Antigravity) tetap butuh alat itu; installer ini tidak mengubahnya.

## Lisensi

MIT, hak cipta asli bnhan2710 dipertahankan di [LICENSE](LICENSE). Lihat [NOTICE.md](NOTICE.md).
