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
| **[Karakter per staf](#karakter-per-staf)** (2.10): 131 karakter piksel yang ngikutin nama staf (binatang, orang, peliharaan, pahlawan super), bisa dimatikan | `company-agents/cast.js`, `duck.js` |
| **Pencarian staf dua bahasa**: `ngetik`, `santai`, `kelar`, `nunggu` dan padanan Inggrisnya sama-sama jalan | `company-agents` |
| **Papan Kanban** (dialog 3 kolom + panel kanan) dan mesin yang mengirim task ke staf, dengan **EDIT**, **STOP**, dan **LIHAT** di kartu | `company-kanban`, `company-status/kanban.js`, `layouts/pixel-hq.json` |
| Kanban yang **tahu kapan berhenti**: task ditahan kalau usage Claude hampir habis, kartu **PERLU JAWABAN** kalau staf nanya balik, batas waktu yang bisa menghentikan agent, dan biaya/token per task | `company-status/kanban.js`, `company-kanban` |
| Kanban yang **bisa ditinggal** (2.8): **CEK** otomatis setelah agent berhenti (gagal = agent disuruh benerin), **jawab dari kartu**, **worktree** per task dan ringkasan **diff**, **bawa hasil** task sebelumnya, **batas biaya**, **jadwal** (jam mulai, tiap hari, hari kerja) dan **template** | `company-status/kanban.js`, `company-kanban` |
| Kanban yang **membereskan sendiri** (2.9): [**REVIEW**](#review-otomatis) oleh Claude kedua (bisa dinyalakan/dimatikan), [**GABUNG**](#gabung-hasil-worktree) hasil worktree ke branch asalnya, dan pilihan **AGENT** per task (Codex, OpenCode, dll.) | `company-status/kanban-review.js`, `company-status/kanban-git.js`, `company-kanban` |
| **[Aplikasi HP Android](#aplikasi-hp-android)** (3.0, kanban penuh dan widget di 3.2, jawab agent mana pun di 3.3, hentikan agent dan lihat perubahan kode di 3.4, buka proyek dan minta perbaikan di 3.5): tambah task, KERJAKAN, jawab dan beri izin ke agent, STOP, GABUNG, dan BUAT PR dari HP, terenkripsi dari ujung ke ujung | `android/`, `company-status/hp.js`, `hp-staf.js` |
| Kanban yang **bantu merencanakan** (3.0): [**PECAH**](#pecah-jadi-beberapa-task) satu tujuan jadi beberapa task, **SISA KUOTA**, [**ADU**](#adu-dua-agent) dua agent, [**BUAT PR**](#buat-pr) dengan status CI, dan **BUANG** worktree | `company-status/kanban-plan.js`, `company-status/kanban-git.js`, `company-kanban` |
| **Notifikasi tabrakan** (3.0): beberapa staf mengubah file yang sama di worktree berbeda, atau kerja di folder yang sama; repo di WSL juga ikut dicek | `company-agents/crew.js` |
| **[Peta kode](#peta-kode)** (3.1) dengan graphify: kartu yang kelar menunjukkan **DAMPAK** (siapa lagi yang memakai fungsi yang diubah), dan REVIEW ikut memeriksanya | `company-status/kanban-map.js` |
| **[Level staf dan piala](#level-staf-dan-piala)** (3.0) dari task yang kelar | `company-status/level.js`, `company-usage`, `company-agents` |
| **[Main game](#main-game)** (3.6) di panel kiri: Tangkap Bug, Ular Tangga, dan UNO, cukup pakai mouse | `company-game`, `company-brand`, `layouts/pixel-hq.json` |
| **Lanjutkan sesi** Claude Code lama dengan satu klik, dan cari prompt lama | `company-usage` |
| **Menu nama folder** di header panel (dan tombol salin jalur di sebelahnya): salin jalur, terminal baru, buka di VS Code atau pengelola file | `company-pane/folder.js` |
| **Notifikasi ke HP** (ntfy, Discord, Slack, Telegram) waktu task kelar, nanya balik, atau gagal, kalau jendela Herdr lagi gak kamu lihat | `company-status/kanban.js`, `company-kanban` |
| **Rekap kanban**: task kelar/gagal per hari, per staf, dan per model, plus biaya dan durasi | `company-usage`, `company-status/kanban.js` |
| HASIL buat **agent selain Claude** (dari layar terminal), space di **mesin lain** (`hc machine`), dan **judul jendela** yang ikut isi kanban | `company-status` |
| **`pixel-hq-task`**: tambah task ke kanban dari terminal, skrip, atau agent | `company-kanban/pixel-hq-task.*`, `install.sh`/`install.ps1` |
| **Hotkey** `Ctrl+Shift+J` (Kanban), `Ctrl+Shift+M` (Usage), dan `Ctrl+Shift+I` ([gambar jadi jalur file](#hotkey-gambar-jadi-jalur-file)), tampil juga di lembar HOTKEY | `install.sh`/`install.ps1` (`keys.json`), `company-hotkeys` |
| Tombol **KANBAN** di bar atas dan status bar (dengan jumlah task jalan, nanya balik, ditahan, dan gagal) | `company-tabs`, `company-status` |
| **Usage Claude Code**: chip `SESI`/`MINGGU` di status bar, notifikasi (bawaan 80% dan 95%, bisa diganti), dialog riwayat dan pemakaian per staf, dan [jatah harian](#jatah-harian) dari kuota mingguan | `company-status`, `company-usage`, `company-agents/claude-statusline.sh` |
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
- hook aktivitas: label terminal untuk animasi, pesan terakhir agent di akhir tiap giliran
  (`~/.local/state/pixel-hq/last/<terminal>.json`) buat ditampilkan di kartu kanban, dan
  [riwayat sesi](#riwayat-sesi-claude-code).

Backup `settings.json` ada di langkah 1. `sh uninstall.sh` (Windows: `uninstall.cmd`) mencabut keduanya (lihat bawah).

## Cara pakai Kanban

Buka lewat tombol **KANBAN** (bar atas = panel kanan, status bar = dialog lebar), `Ctrl+Shift+J`, atau palet perintah "Papan kanban".

1. Tulis task-nya di satu kotak: baris pertama jadi judul, sisanya detail (**Shift+Enter** = baris baru, **Enter** = tambah).
   Kalau baris pertamanya panjang, judulnya cuma kalimat pertamanya. Lalu pilih:
   - **SPACE**: sesi/space yang mengerjakan,
   - **STAF**: sesi terminal di space itu (nama staf dan folder kerjanya, mis. `Danu(vendor-nikah)`), atau `otomatis`,
   - **MODEL** (opus/sonnet/haiku/fable) dan **EFFORT** (low…max), atau `bawaan`,
   - **PRIORITAS**: `tinggi` dikirim duluan kalau beberapa task nunggu staf yang sama,
   - **BATAS**: batas waktu kerja agent (10/30/60/120 menit), lalu **LEWAT BATAS**: `ingatkan` (notifikasi + kartu
     ditandai) atau `hentikan` (agent disuruh berhenti, kartu ditandai DIHENTIKAN). Waktu nunggu jawabanmu gak dihitung,
   - **AGENT** (muncul kalau ada agent selain Claude yang terpasang): Codex, OpenCode, Gemini, Antigravity, dll.
     `otomatis` = staf mana pun yang nganggur, dan tab baru pakai Claude. MODEL dan EFFORT cuma berlaku buat Claude,
   - **SETELAH**: task ini baru dikirim setelah task yang dipilih masuk Selesai,
   - **REVIEW**: `nyala` = hasilnya diperiksa Claude kedua (lihat [Review otomatis](#review-otomatis)),
   - **+ GAMBAR**: lampirkan gambar (lihat [Gambar di task](#gambar-di-task)),
   - **OPSI LAIN ▾**: CEK, BIAYA MAKS, BAWA HASIL, WORKTREE, JAM dan ULANG, SISA KUOTA, ADU, dan TEMPLATE (lihat bawah).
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

**KALAU SEMUA KELAR** (di bawah form): pilih **HIBERNATE** atau **SHUTDOWN** kalau mau ditinggal. Sesudah gak ada agent yang
kerja atau nunggu jawaban dan gak ada task yang jalan, ada hitung mundur 2 menit (tombol **BATAL**), lalu komputernya
dihibernate atau dimatikan. Sekali jalan, dan balik ke mati kalau Herdr ditutup. Yang dilihat cuma agent di Herdr ini (dan
mesinnya), bukan program lain. Proses latar belakang agent (mis. server preview) juga gak ditunggu. Di macOS, hibernate = sleep.

**SIMPAN CATATAN** (di sebelahnya): kalau **ya**, sesudah semua kelar (hitung mundur 2 menit juga), tiap staf yang tadi kerja
dikirimi "Simpan catatan update ini supaya anda ingat sesi ini meskipun komputer/laptop pernah dimatikan, jadi kapanpun bisa
dilanjutkan". Sesudah mereka selesai, pilihan hibernate/shutdown baru jalan (dengan hitung mundur lagi). Kalau catatannya
gagal (terminal ketutup, atau lewat 10 menit, mis. staf minta izin), komputernya dibiarkan nyala. Sekali jalan juga.

Di tiap kartu: **▲ ▼** mengubah urutan (di antara kartu dengan prioritas sama), **PRIO** mengganti prioritas,
**ULANGI ↻** mengirim ulang task yang gagal atau sudah selesai.

- **EDIT** (kartu di Antrean, atau yang gagal/dihentikan) mengisi form atas dengan isi task itu. Ubah isi
  atau pilihannya, lalu **SIMPAN ✓** (atau **BATAL**). Di pilihan SETELAH, task yang nunggu task ini gak muncul,
  jadi gak bisa bikin dua task saling nunggu. Task yang keburu jalan waktu kamu edit gak diubah.
- **STOP ■** (kartu yang lagi dikerjakan) menyuruh agent berhenti, sama kayak menekan Esc di terminalnya.
  Kartunya ditandai **DIHENTIKAN** (oranye, gak dihitung sebagai gagal), model/effort staf dikembalikan,
  dan **ULANGI** mengirimnya lagi.
- **LIHAT ▸** membuka terminal staf yang pegang task itu (dialog kanban ditutup biar gak nutupin).
- **DIFF ▸** (task yang kelar atau gagal, di repo git) membuka tab baru berisi perubahan file sejak task dikirim.
  Kartunya juga menampilkan ringkasannya, mis. `± 3 file +120 −14 · 1 file baru`.

**PERLU JAWABAN** (pink): kalau baris terakhir balasan agent berupa pertanyaan ("Mau pakai A atau B?"), kartunya
gak dipindah ke Selesai. Kartu tetap di "Sedang dikerjakan", pertanyaannya aja yang tampil di kartu
(klik buat lihat balasan lengkapnya), dan muncul notifikasi.
**Jawab langsung dari kartu**: ketik di kotak jawabannya lalu Enter (atau **KIRIM ▸**), sama kayak ngetik di terminalnya.
Kalau pertanyaannya punya pilihan, tombolnya muncul di atas kotak itu: pilihan bernomor ("1. … 2. …"), "A atau B?",
atau **Ya, lanjut** / **Gak usah** buat pertanyaan ya/gak, atau **Pakai saranmu aja** kalau yang diminta isian ("berapa batasnya?"). Buat jawaban panjang, **TERMINAL ▸** membuka terminalnya.
Setelah kamu jawab, mesin lanjut memantau seperti biasa. Kalau pertanyaannya cuma basa-basi ("Ada lagi yang bisa
dibantu?"), klik **KELAR ✓**. Selama nunggu jawaban, task yang menunggu task ini ikut nunggu, staf itu gak dikasih
task lain, dan model/effort-nya belum dikembalikan.

**DITAHAN** (hijau toska): kalau usage Claude sesi 5 jam atau minggu ini sudah **95%** ke atas, task yang belum terkirim
ke staf Claude ditunda (**PAKAI CODEX** dkk. di kartunya memindahkannya ke agent lain yang terpasang), dengan catatan kapan usage-nya reset (mis. "dikirim setelah reset 14:00"). Task dikirim sendiri
setelah reset. Task juga **DITAHAN** kalau balasan terakhir staf Claude tujuannya berupa pertanyaan (termasuk dari obrolanmu
sendiri), biar task gak terkirim sebagai jawaban. **KIRIM AJA** mengirimnya sekarang juga. Staf selain Claude Code gak ditahan. Butuh statusLine Pixel HQ
(sumber angka usage-nya).

**Task gagal** ditandai merah (kartu tetap di kolom "Sedang dikerjakan") kalau: pengiriman gagal 5 kali,
stafnya hilang sebelum kelar, tab agent baru gak muncul dalam 1 menit, balasan agent berupa error
(`API Error`, batas usage), CEK-nya masih gagal setelah 3 kali dibenerin, atau REVIEW masih nemu masalah setelah 2 kali. Notifikasi muncul dan jumlahnya tampil
di tombol KANBAN.

### OPSI LAIN

- **CEK** (mis. `npm test`, `cargo test`, `make lint`): perintah yang dijalankan di folder agent setelah dia berhenti.
  Kartunya ditandai **NGECEK** selama cek jalan. Lolos (kode keluar 0) = pindah ke Selesai dengan tanda `cek · lolos`.
  Gagal = 60 baris terakhir output-nya dikirim balik ke agent ("Cek otomatis `npm test` gagal… perbaiki"), lalu dicek lagi
  waktu dia berhenti. Sampai **3 kali** dibenerin; setelah itu kartunya gagal. **OUTPUT CEK** di kartu menampilkan
  output terakhirnya. Cek jalan di belakang (sampai 10 menit), jadi task lain tetap jalan. Kalau kamu nyuruh agent
  sesuatu waktu cek jalan, ceknya dibatalin dan diulang waktu dia berhenti lagi.
  Linux/macOS: lewat `sh -c`. Windows: lewat PowerShell, atau lewat WSL kalau folder agent-nya jalur WSL.
- **BIAYA MAKS** ($0.50/$1/$2/$5): sama kayak BATAS, tapi dari biaya task. **LEWAT BATAS** berlaku buat keduanya:
  `ingatkan` atau `hentikan`.
- **BAWA HASIL** (muncul kalau SETELAH dipilih): HASIL task yang ditunggu ditempel di bawah task ini waktu dikirim.
  Contoh: "Bikin rencana migrasi" lalu "Kerjakan rencana ini" dengan BAWA HASIL.
- **WORKTREE**: task dikerjain agent Claude baru di git worktree dan branch sendiri, jadi beberapa task bisa jalan bareng
  di repo yang sama tanpa saling timpa. Branch-nya `kanban/<judul>-<id>`, foldernya `<repo>/../.worktrees/<repo>-kanban-…`
  (sama dengan worktree crew Pixel HQ). Folder space-nya harus repo git. Kartunya menampilkan branch-nya; **FOLDER ▸**
  membuka terminal di sana, **GABUNG** memasukkan hasilnya (lihat [Gabung](#gabung-hasil-worktree)). ULANGI memakai worktree yang sama; HAPUS gak
  menghapus worktree atau branch-nya.
- **JAM** (mis. `22:00`) dan **ULANG**: `sekali` = task nunggu di Antrean dengan tanda `⏰ mulai …`, lalu jalan sendiri
  di jam itu. `tiap hari` / `hari kerja` (Sen–Jum) = jadi **JADWAL**: tiap jam itu salinannya dijalankan, jadwalnya
  tetap di Antrean. **JALANKAN ▶** di kartu jadwal menjalankan salinannya sekarang juga. Kalau Herdr lagi tutup waktu
  jamnya tiba, task jalan begitu Herdr dibuka (sekali aja). KERJAKAN ▶ di task berjadwal sekali = jalan sekarang,
  jadwalnya batal.
- **SISA KUOTA**: task nunggu di Antrean, lalu jalan sendiri di **24 jam terakhir sebelum kuota mingguan Claude reset**
  kalau kuotanya masih di bawah 85% (yang gak kepakai hangus). Satu-satu, dan berhenti dulu kalau sesi 5 jam lewat 70%,
  biar kamu tetap bisa kerja. Cocok buat beres-beres yang gak buru-buru. Butuh statusLine Pixel HQ (sumber angka usage).
- **ADU**: lihat [Adu dua agent](#adu-dua-agent).
- **TEMPLATE**: **+ JADI TEMPLATE** menyimpan isian form (namanya = baris pertama); **TEMPLATE ▾** mengisi form dari template
  berikutnya; **HAPUS TEMPLATE** menghapus yang lagi dipilih. Disimpan di `~/.config/herdr-app/pixel-hq-kanban-templates.json`.
  Gambar lampiran gak ikut disimpan di template.

Model, effort, AGENT, CEK, REVIEW, BIAYA, dan WORKTREE tetap terpilih buat task berikutnya; JAM, ULANG, SISA KUOTA, ADU, dan BAWA HASIL cuma buat
task yang barusan ditambah.

### Review otomatis

Tombol **REVIEW: nyala/mati** di form. Pilihan terakhirmu diingat, juga setelah Herdr ditutup. Kalau nyala, setelah agent
berhenti dan CEK-nya lolos, Claude kedua membaca diff task itu dan mencari bug. Kartunya ditandai **DIREVIEW**.

- Gak ada masalah = pindah ke Selesai dengan tanda `review · lolos`.
- Ada masalah = daftarnya dikirim ke agent buat dibenerin (**TEMUAN REVIEW** di kartu), lalu dicek dan direview lagi.
  Paling banyak **2 kali**; kalau masih ada masalah, kartunya gagal dan kamu yang memutuskan.
- **LEWATI REVIEW** di kartu = gak usah ditunggu, langsung Selesai.
- Review yang gak bisa jalan (bukan repo git, gak ada file yang berubah, usage Claude 95% ke atas, `claude` gak ketemu)
  gak bikin task gagal, tapi kartunya ditandai `review · gak jalan` dengan alasannya. Gak pernah dianggap lolos.
- Reviewer-nya `claude -p` di folder task, cuma dikasih alat baca (Read, Grep, Glob): gak bisa mengubah file atau
  menjalankan perintah. Modelnya sama dengan MODEL task, atau bawaan Claude Code. Butuh Claude Code yang punya `--safe-mode`.
- Pemakaian Claude bertambah. Biayanya tampil di kartu dan ikut di rekap, tapi gak dihitung ke BIAYA MAKS.

### Peta kode

Kalau [graphify](https://github.com/Graphify-Labs/graphify) terpasang di mesin tempat repo-nya (di WSL kalau repo-nya di WSL), kanban
memetakan siapa memanggil siapa di repo tiap space. Cuma kode, dibaca lokal, **tanpa LLM dan tanpa token**. Pertama kali makan
waktu setengah menitan di belakang, sesudah itu diperbarui dalam hitungan detik tiap ada task yang dikirim. Task gak pernah nunggu peta.

- **DAMPAK** di kartu yang kelar: fungsi yang diubah task itu, dan tempat lain (`file:baris`) yang memakainya tapi **gak ikut diubah**.
  Berguna sebelum GABUNG atau BUAT PR. Gak muncul = gak ada pemakai lain, atau petanya belum ada.
- **REVIEW** dikasih daftar yang sama, jadi pemanggil yang lupa disesuaikan ikut diperiksa.
- **+AGENT**: prompt task ditempeli cara memakai petanya (`graphify callers`, `affected`, `importers`). Bawaannya mati, karena Claude
  bisa berhenti minta izin menjalankan graphify; izinkan sekali dengan "jangan tanya lagi".

Tombol **PETA** di atas papan: nyala → +AGENT → mati. Petanya di `~/.cache/pixel-hq/peta`, di luar repo; `CLAUDE.md` dan git hook
kamu gak disentuh, dan foldernya boleh dihapus kapan aja. Repo di folder Windows (bukan WSL) dilewati. DAMPAK butuh `python3`.

### Gabung hasil worktree

Tombol **GABUNG → main** di kartu Selesai yang pakai WORKTREE (nama branch-nya = branch repo waktu worktree dibuat):

1. perubahan yang belum di-commit di worktree di-commit di branch task itu (pesannya = judul task),
2. digabung ke branch asalnya di repo utama (`git merge`, di komputermu aja, gak di-push),
3. tab agent-nya ditutup, folder worktree dan branch-nya dihapus. File yang diabaikan git (`node_modules`, `.env`) di
   worktree ikut hilang. Percakapannya tetap tercatat di RIWAYAT SESI, tapi gak bisa dilanjutkan karena foldernya udah gak ada.

Bentrok ketahuan lewat gabungan percobaan di worktree, jadi **repo utama gak pernah ditinggal setengah jadi**. Agent disuruh
membereskannya (paling banyak 2 kali), lalu digabung sendiri. GABUNG ditolak, dengan alasannya di kartu, kalau repo utama
lagi di branch lain, ada merge yang belum selesai, agent-nya masih kerja, atau perubahanmu yang belum di-commit ikut kena.
Staf yang kerja di worktree gak dikasih task lain secara otomatis.

**BUANG** (dua kali klik) = hasilnya gak dipakai: tab agent-nya ditutup, folder worktree dan branch-nya dihapus walau belum
digabung.

### Buat PR

Tombol **BUAT PR** di samping GABUNG, buat repo yang punya remote `origin`: sisa perubahan di-commit, branch task-nya
di-push, lalu pull request dibuka ke branch asalnya. Judulnya = judul task, isinya = detail dan HASIL agent.

- Butuh [`gh`](https://cli.github.com) yang udah login. Tanpa `gh`, branch-nya tetap di-push dan **BUKA PR ▸** membuka halaman
  "buat PR" di GitHub, GitLab, atau Bitbucket.
- Dengan `gh`, kartunya menampilkan keadaan PR dan CI (`PR · CI lolos`), dicek tiap 2 menit. CI gagal = notifikasi.
- Push gak bisa menanyakan password: pakai SSH key atau credential helper.

### Pecah jadi beberapa task

Tombol **PECAH** di kartu Antrean: Claude membaca kode di folder space itu (cuma alat baca), lalu memecah task-nya jadi
beberapa task kecil. Rencananya tampil di kartu dulu. Buang yang gak perlu dengan **×**, lalu **MASUKKAN n TASK** ke Antrean
atau **KERJAKAN SEMUA ▶**. Pilihan kartu asalnya (model, worktree, CEK, REVIEW, gambar) ikut ke semua task, dan yang harus
berurutan disambung lewat SETELAH + BAWA HASIL. Dengan WORKTREE, task lanjutan mulai dari branch repo utama: GABUNG dulu
task sebelumnya kalau kodenya dibutuhkan.

### Adu dua agent

**ADU: lawan …** di OPSI LAIN membuat dua kartu dari satu task: satu dikerjakan agent yang kamu pilih, satu lagi oleh lawannya
(agent lain yang terpasang, atau Claude dengan model lain), masing-masing di worktree sendiri. Setelah kelar, bandingkan
**DIFF ▸**-nya. **PILIH INI ✓** menggabungkan yang menang dan menghentikan lawannya, **BUANG** menghapus worktree yang kalah.
Pemakaiannya dobel.

### Aplikasi HP (Android)

Kanban di HP, dari mana aja, tanpa buka port atau satu jaringan Wi-Fi.

1. Kirim [`android/dist/pixel-hq-hp.apk`](android/dist/pixel-hq-hp.apk) ke HP (Android 8 ke atas) lalu pasang. Android bakal minta
   izin memasang dari sumber itu, soalnya aplikasinya bukan dari Play Store.
2. Di komputer: **KANBAN → HP → HUBUNGKAN HP**, lalu ketik kodenya di aplikasi.
3. Izinkan notifikasi, dan izinkan tetap tersambung waktu HP tidur (ada tombolnya di aplikasi).

Staf nanya balik = HP bunyi, dan bisa dijawab **langsung dari notifikasinya**. Di aplikasinya ada tombol pilihan, kotak jawaban,
**KELAR**, dan **STOP**.

Sejak 3.2 (komputer dan aplikasinya sama-sama 3.2):

- **Tiga tab**: Antrean, Dikerjakan, Selesai. Tombolnya ikut keadaan kartu: **KERJAKAN**, **ULANGI**, **GABUNG**, **BUAT PR**. **HAPUS**
  ada di detail kartu yang masih di Antrean.
- **+ TASK BARU**: isi task (satu kotak, baris pertama jadi judul), space, model, REVIEW, dan WORKTREE. Teks dari aplikasi lain juga bisa jadi task: **Bagikan → Task Pixel HQ**.
- **DETAIL**: hasil, temuan REVIEW, DAMPAK, jumlah baris yang berubah, durasi, dan biaya.
- **Sisa kuota Claude** dan **strip staf** yang bergerak (gambarnya sama dengan di kantor). Tombol **STAF** menyembunyikannya.
- **Widget layar utama**: yang nunggu jawabanmu, agent yang lagi kerja dan sudah berapa lama (termasuk yang di luar kanban), dan
  sisa kuota. Tahan layar utama HP → Widget → Pixel HQ. Waktu aplikasinya
  ketutup, staf di luar kanban diperbarui paling sering tiap 10 menit, biar jatah ntfy.sh gak habis.
- **Kunci**: aplikasinya minta sidik jari atau PIN HP waktu dibuka (lagi, setelah ditinggal 5 menit), juga sebelum KERJAKAN, ULANGI,
  HAPUS, GABUNG, BUAT PR, dan task baru. Widget tetap menampilkan judul task tanpa kunci: jangan dipasang kalau itu rahasia.

Sejak 3.3 (komputer dan aplikasinya sama-sama 3.3):

- **Jawab agent mana pun**, di kanban atau bukan. Ketuk stafnya di strip, di widget, atau di notifikasinya: balasan terakhirnya tampil dan
  bisa dibalas. Pertanyaan Claude dan persetujuan rencana bisa dijawab dengan tombol atau diketik.
- **Beri izin** ("Do you want to proceed?"): perintahnya tampil utuh dengan pilihan yang sama seperti di terminal. Setiap kali memberi izin,
  HP minta sidik jari atau PIN; HP tanpa kunci layar gak bisa memberi izin. Kalau isinya gak kebaca utuh (panelnya kecil, atau
  kepanjangan), HP cuma bisa menolak. Dialog yang udah berubah dan perintah yang telat lebih dari 10 menit ditolak.
- **HP bunyi** kalau agent nunggu izin atau jawabanmu, dan kalau agent di luar kanban selesai setelah kerja semenit lebih. Bunyi yang kedua
  bisa dimatikan sendiri di pengaturan notifikasi Android (**Agent selesai**).
- **Strip staf langsung**: selama aplikasinya kebuka, perubahan staf dan kartu sampai dalam beberapa detik. Setelah 150 pesan sehari jadi
  tiap 30 detik, dan 50 pesan terakhir disimpan buat pertanyaan, kabar, dan jawaban perintah.
- **Folder kerja** (3.3.1) tiap agent tampil di strip staf, kartu yang lagi dikerjakan, tombol "nunggu kamu", widget, notifikasi, dan pilihan
  agent. Halaman stafnya menampilkan path lengkap. Agent pindah folder = sampai di HP paling lambat sekitar 30 detik.
- **+ TASK BARU** bisa memilih **agent** (otomatis, staf tertentu di space itu, atau agent lain yang terpasang seperti Codex), memakai
  **template** kanban (cek, prioritas, batas, dan jadwalnya ikut), dan melampirkan sampai 3 **foto** (juga lewat Bagikan dari galeri).
- **Kuota Claude**: dikabari waktu lewat ambang **PERINGATAN** di dialog Usage, dan waktu kuota yang hampir habis itu reset.
- **Rekap harian** jam 21.00: task yang kelar dan gagal, plus jumlah dan biaya sesi Claude. Herdr tutup jam segitu = dikirim waktu
  dibuka lagi di hari yang sama.

Sejak 3.4 (komputer dan aplikasinya sama-sama 3.4):

- **HENTIKAN** agent yang lagi kerja, di kanban atau bukan: ketuk stafnya, lalu HENTIKAN. Sama dengan menekan tombol stop di terminalnya, jadi
  sesinya tetap ada. Kalau dia lagi mengerjakan kartu kanban, kartunya ikut dihentikan. Perintah yang telat lebih dari 10 menit gak dijalankan.
- **LIHAT PERUBAHAN KODE** di detail kartu: daftar file yang berubah sejak task-nya dikirim, lalu isi perubahan tiap file. Berguna sebelum
  GABUNG. File panjang datang sepotong-sepotong (**LANJUT**), tiap potongan satu pesan. Yang bisa dibaca cuma file yang berubah.
- **Komputer gak menjawab**: papannya ditandai merah dan stafnya diredupkan kalau komputernya mati, tidur, gak ada internet, atau
  Herdr-nya ketutup. Dicek waktu aplikasinya dibuka, lalu tiap 4 menit kalau gak ada kabar.
- **Versi baru**: aplikasinya menanyakan nomor versi terbaru ke GitHub paling sering dua kali sehari, dan menampilkan tombol unduh kalau ada.

Sejak 3.5 (komputer dan aplikasinya sama-sama 3.5):

- **PROYEK**: daftar proyek yang pernah dikerjakan Claude (sama dengan TIM di kantor). **LANJUTKAN** meneruskan sesi terakhirnya, **SESI BARU**
  membuka Claude baru. Space-nya dibuat kalau belum ada, tanpa mengganti layar yang lagi kamu buka di komputer. Folder di luar daftar itu ditolak.
- **MINTA PERBAIKAN** di bawah LIHAT PERUBAHAN KODE: tulis yang kurang, dan agent yang tadi mengerjakannya disuruh benerin. Kartunya balik ke
  Dikerjakan, dan CEK serta REVIEW-nya diulang. Agent-nya udah ditutup = dikerjakan agent baru yang dikasih isi task-nya. Gak ada buat task yang
  udah digabung atau udah punya PR.
- **Balas dari notifikasi**: kabar agent selesai atau nanya bisa langsung dibalas, di kanban atau bukan. Pilihan jawabannya ikut tampil; ketik
  isinya atau nomornya. Minta izin tetap harus lewat aplikasinya, pakai sidik jari.

Yang tetap di komputer: pertanyaan yang boleh pilih banyak, "Trust this folder?", dan dialog izin agent selain Claude (isinya tetap bisa dibaca).

Bawaannya HP cuma bunyi kalau jendela Herdr lagi gak kamu lihat (**KIRIM** di dialog HP); papannya
selalu diperbarui. Komputernya harus nyala dan Herdr terbuka; jawaban yang dikirim waktu Herdr tutup dikerjakan begitu dibuka lagi
(sampai 12 jam; balasan dan izin ke terminal staf cuma 10 menit).

**Keamanan.** Pesannya lewat [ntfy.sh](https://ntfy.sh), tapi dienkripsi dulu pakai kode hubung (128 bit), jadi server cuma melihat
teks acak. Yang punya kodenya bisa membaca papan dan menyuruh agent: jangan dibagikan. HP hilang = **PUTUSKAN** di dialog HP,
kodenya langsung gak berlaku. Fitur ini mati sampai kamu klik HUBUNGKAN HP. ntfy.sh membatasi sekitar 250 pesan sehari; kalau kena,
dialog HP menampilkannya dan papan dikirim lagi nanti.

Perintah yang menjalankan agent atau mengubah repo cuma berlaku sekali, paling lama sehari, dan ditolak kalau kartunya udah berubah.

Foto dikecilkan, dienkripsi di HP, lalu dititipkan di ntfy.sh paling lama 3 jam. Komputer yang mati lebih lama dari itu gak kebagian fotonya:
task-nya balik ke Antrean dengan catatan. Server ntfy sendiri perlu `attachment-cache-dir`.

Bangun sendiri: `android/build.sh` (JDK 17 dan Android SDK, tanpa gradle).

### Notifikasi ke HP

Bagian kedua di dialog **HP**, buat yang gak pakai aplikasinya. Isi alamatnya, lalu **SIMPAN** dan **TES**:

- **ntfy** (paling gampang): pasang app ntfy di HP, langganan topik yang susah ditebak, lalu isi
  `https://ntfy.sh/<topik>` (atau server ntfy sendiri).
- **Discord** / **Slack**: URL webhook channel-nya.
- **Telegram**: `https://api.telegram.org/bot<TOKEN>/sendMessage?chat_id=<ID>`.

Yang dikirim: task kelar, nanya balik, gagal, dihentikan, dan lewat batas (judul task ikut terkirim ke layanan itu).
Bawaannya cuma dikirim kalau jendela Herdr lagi gak kamu lihat; **KIRIM: selalu** mengirim tiap saat. Dikirim lewat
`curl` (ada di Linux, macOS, dan Windows 10 ke atas). **MATIKAN** menghapus alamatnya.

### Rekap

**REKAP** di atas papan (atau tab **REKAP KANBAN** di dialog Usage) menampilkan task yang kelar dan gagal per hari,
biaya, rata-rata durasi, CEK yang lolos, dan tabel per staf dan per model, buat 7, 30, atau 90 hari. Datanya dicatat
mesin kanban tiap task kelar, gagal, atau dihentikan, di `~/.config/herdr-app/pixel-hq-kanban-history.json` (90 hari).
**BERSIHKAN** di kolom Selesai gak menghapus rekap.

**HAPUS** dan **BERSIHKAN** (juga hapus dari HP) memindahkan task ke **SAMPAH**, disimpan 30 hari lalu dihapus permanen. Sesudah menghapus ada
tombol **BATAL HAPUS**; sesudahnya buka **SAMPAH** lalu **PULIHKAN**. Task yang tadinya lagi dikerjakan balik ke Antrean, jadi gak terkirim sendiri.

**EKSPOR** menyimpan papan ke `pixel-hq-kanban-<waktu>.json` (bisa diimpor lagi) dan `.md` (buat dibaca)
di folder yang kamu pilih. **IMPOR** mengambil task dari file JSON ekspor: task yang sudah ada gak didobel,
space dicocokkan lewat nama, dan task yang tadinya jalan masuk Antrean dulu.

Data task ada di `~/.config/herdr-app/pixel-hq-kanban.json` (per komputer, tidak ikut repo).

### Level staf dan piala

Tiap task yang kelar memberi stafnya XP: 10, ditambah 5 kalau CEK lolos, 5 kalau REVIEW lolos, dan 3 kalau gak pernah disuruh
benerin. Levelnya tampil di tooltip meja dan di tabel PER STAF di REKAP. Piala dipajang di jendela kantor: task pertama, 10 task
kelar dalam sehari, 10 task lolos review berturut-turut, 20 task tanpa gagal, dan 100 task. XP ikut nama staf dan gak
turun waktu riwayat lama dibuang.

### Main game

Tombol **MAIN** di bawah panel kiri (atau "Main game" di daftar perintah) membuka tiga game kecil:

- **Tangkap Bug**: klik bug sebelum kabur, 30 detik. Merah 1, emas 3, dan yang ungu itu fitur (-2). Lima tangkapan
  berturut-turut menaikkan nilai per bug.
- **Ular Tangga**: lawan satu staf. Angka 6 jalan lagi, dan kelebihan dari 100 mundur.
- **UNO**: lawan dua staf, 108 kartu. Sisa satu kartu wajib pencet **UNO!** sebelum lawan jalan, atau ambil 2. +2 dan +4 gak
  bisa ditumpuk, dan +4 cuma boleh kalau kamu gak punya warna yang diminta.

Semuanya cukup pakai mouse, jadi ketikan tetap masuk ke terminal. Kalau ada agent yang nunggu jawaban, namanya muncul di atas
game (klik buat membukanya) dan Tangkap Bug otomatis dijeda. Rekor, papan, dan kartu disimpan, jadi bisa dilanjut setelah
Herdr ditutup. Kalau sidebar diciutkan, game-nya ikut ketutup.

Susunan ular dan tangga ada di `LOMPAT` (`mods/company-game/ular.js`); habis mengubahnya, jalankan `node tools/gambar-game.mjs`.

### Gambar di task

Lampirkan sampai 6 gambar per task (screenshot bug, desain, diagram) dengan salah satu cara ini:

- **tempel** gambar (`Ctrl+V`) di kotak task,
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
pixel-hq-task -k --cek "npm test" --biaya 2 --hentikan "Perbaiki bug login"   # CEK dan batas biaya
pixel-hq-task -k --worktree "Fitur export CSV"             # worktree dan branch sendiri
pixel-hq-task -k --review --agent codex "Rapikan modul auth"  # dikerjain Codex, direview Claude
pixel-hq-task --jam 09:00 --ulang kerja "Cek dependensi"   # jadwal tiap hari kerja jam 09:00
pixel-hq-task --sisa "Rapikan dokumentasi"                 # pakai sisa kuota sebelum reset mingguan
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
pixel-hq-task -Kerjakan -Cek "npm test" -Biaya 2 -Worktree "Perbaiki bug login"
pixel-hq-task -Kerjakan -Review -Agent codex "Rapikan modul auth"
pixel-hq-task -Jam 09:00 -Ulang kerja "Cek dependensi"
pixel-hq-task -Sisa "Rapikan dokumentasi"
```

Yang update lewat tombol update (bukan `install.sh`) belum punya perintah `pixel-hq-task` di PATH: jalankan installer
sekali lagi, atau panggil langsung `python3 ~/.config/herdr-app/mods/company-kanban/pixel-hq-task.py`.

**Catatan:**
- Model dikembalikan lewat alias (`opus`, `sonnet`, …) dari nama model yang dilaporkan statusline.
  Kalau sebelumnya kamu pakai versi model tertentu, hasilnya bisa versi terbaru dari keluarga yang sama.
- Hasil kerja butuh hook aktivitas terpasang (otomatis lewat `install.sh`/`install.cmd`) dan Claude Code.
  Begitu juga PERLU JAWABAN, yang membaca hasil kerja itu. Agent selain Claude Code (Codex, dll.), atau Claude yang
  hook-nya gak kebaca dalam 20 detik, dapat HASIL dari baris terakhir layar terminalnya (`hc read`), bertanda
  "dari layar terminal". HASIL dari layar gak dipakai buat PERLU JAWABAN, karena isinya bisa kecampur prompt.
- **Space di mesin lain** (`hc machine`, mis. VPS): task dikirim dan dipantau seperti biasa. HASIL dan PERLU JAWABAN
  dibaca dari `~/.local/state/pixel-hq/last/` di mesin itu (pasang Pixel HQ di sana juga biar hook-nya ada), kalau gak ada
  dari layar terminalnya. CEK dan DIFF juga jalan di mesin itu. Angka usage (DITAHAN) tetap dari komputer ini.
- DIFF dihitung dari `git stash create` waktu task dikirim: perubahan yang belum di-commit sebelum task gak ikut terhitung,
  dan gak ada yang diubah di repo (gak ada stash, commit, atau index yang berubah). File baru dihitung terpisah.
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
Tab **REKAP KANBAN** di dialog yang sama berisi rekap task kanban (lihat [Rekap](#rekap)).

**Judul jendela** Herdr ikut isi kanban dan space yang dibuka, mis. `2 jalan · 1 nanya — api · Pixel HQ`, jadi kelihatan
dari taskbar, alt-tab, atau pencatat waktu (ActivityWatch dan sejenisnya).

![Status bar](docs/statusbar.png)

### Jatah harian

Kuota mingguan dibagi per hari, biar gak habis di tengah minggu. Buka tab **JATAH HARIAN** di dialog Usage, lalu klik
**PERINGATAN JATAH** sampai NYALA (bawaannya mati).

- Satu minggu = dari reset ke reset (diambil dari Claude Code, mis. Jumat 19:00). Tiap hari 24 jam mulai jam reset dan
  dinamai hari yang paling banyak dicakupnya: Jum 19:00 sampai Sab 19:00 = **Sab**, dan seterusnya sampai **Jum**
  (Kam 19:00 sampai Jum 19:00).
- Jatah tiap hari diatur dengan **-** / **+** (per 1%), atau pakai **RATA** (14,3% sehari), **HARI KERJA**
  (Sen-Jum 17%, Sab-Min 7,5%), **LIBUR AKHIR PEKAN** (Sen-Jum 20%). Kalau totalnya bukan 100%, **PAS-KAN 100%**
  menyesuaikan semuanya. Jatah disimpan per nama hari dan berlaku tiap minggu.
- Pemakaian hari ini = angka MINGGU sekarang dikurangi angka terakhir sebelum hari ini mulai. Tabelnya menampilkan
  pemakaian tiap hari minggu ini, dan kartu **MINGGU INI** membandingkan total dengan jatah sampai akhir hari ini.
- Kalau hari ini lewat jatah: **notifikasi sekali per hari**, dan chip **HARI** di status bar (mis. `HARI 18/14.3%`)
  jadi merah (kuning mulai 80% jatah). **Cuma pengingat**: Claude dan kanban tetap jalan, gak ada yang ditahan.
- Angkanya dari riwayat usage di komputer ini. Pemakaian dari claude.ai atau komputer lain ikut terhitung di hari
  Claude Code di sini jalan lagi.

## Riwayat sesi Claude Code

Tab **RIWAYAT SESI** di dialog Usage menampilkan tiap sesi Claude Code di komputer ini, yang terakhir aktif paling atas:
waktu mulai, prompt pertama, staf dan folder, model, durasi, dan biaya. Klik satu sesi buat lihat prompt pertama,
balasan terakhir, jumlah prompt dan token, perintah `claude --resume <id>`, dan lokasi transkrip lengkapnya.
**PERIODE** memilih 7, 30, atau 90 hari. Kotak **Cari** mencari prompt, balasan, folder, staf, dan model di semua periode.

**LANJUTKAN ▸** membuka tab baru di folder sesi itu dan melanjutkan percakapannya. Kalau sesinya masih kebuka di sebuah
terminal, tombolnya jadi **BUKA TERMINALNYA ▸**. Sesi WSL dibuka di distro WSL bawaan.

- Dicatat oleh hook aktivitas ke `~/.local/state/pixel-hq/claude-sessions.json`, 90 hari dan maksimal 500 sesi.
  Sesi di luar Herdr juga tercatat (tanpa nama staf). Sesi tanpa prompt gak dicatat.
- Yang disimpan cuma ringkasan: prompt pertama dipotong di 500 karakter, balasan terakhir di 2000 karakter.
  Gak ada yang dikirim ke mana pun. Isinya bisa memuat hal sensitif yang kamu ketik di prompt; di Linux/macOS filenya
  cuma bisa dibaca akunmu. Hapus file itu buat mengosongkan riwayat.
- Model, biaya, dan token butuh statusLine Pixel HQ. Setelah update lewat tombol, restart Herdr biar statusLine
  yang baru tersalin.
- Pencatatan mulai dari prompt berikutnya setelah dipasang; sesi lama gak diisi mundur.

## Nama staf

Tiap terminal yang belum punya nama otomatis dikasih nama acak dari daftar ±130 nama orang, binatang,
peliharaan, dan pahlawan super (`mods/company-agents/names.js`). Nama gak boleh kembar antar staf; kalau semua nama dasar sudah
terpakai, ditambah angka (`Mochi 2`). Namanya muncul di meja staf, header panel, kanban, dan dialog usage,
dan bisa dicari lewat kotak "Cari staf".

- Mau ganti? Klik nama di header panel. Nama pilihanmu juga dijaga supaya gak kembar.
- Tersimpan di `~/.config/herdr-app/pixel-hq-names.json` (kunci = id panel), jadi nama bertahan selama panelnya ada.
- Panel yang sudah hilang lebih dari 5 menit dibuang dari file itu, supaya namanya bisa dipakai lagi.
- Ini berlaku untuk semua terminal (termasuk shell biasa), bukan cuma agent.

## Karakter per staf

Bentuk tiap staf ngikutin **namanya**, di kantor, daftar agent, dan header panel:

- **Binatang** jadi binatangnya: Rusa bertanduk, Rangkong berparuh besar, Gajah berbelalai, Harimau loreng, Kunang menyala.
- **Orang** (Citra, Budi, Lestari, ...) punya rambut, hijab, peci, topi, kacamata, warna kulit, dan baju sendiri-sendiri.
- **Peliharaan** (Mochi, Oreo, Boba, ...) jadi kucing, anjing, hamster, kelinci, atau singa dengan corak sendiri.
- **Pahlawan super** (3.13): 20 karakter orisinal bertema benda dan alam. Lampion, Ombak, Karang, Nyi Kaktus, Meteor, Beliung, Gerhana,
  Colokan, Kecubung, Glitch, Teko Blirik, Layang, Madam Payung, Rantang, Kang Radio, Gunungan, Satelit, Tembok Api, Tinta, Gembok.

Nama yang sama selalu dapat karakter yang sama, juga setelah Herdr dibuka ulang. **Ganti nama = ganti karakter**: klik nama di
header panel dan tulis `Rusa`. Kata umum juga dikenali (`Kucing Oren`, `Pak Singa`). Nama lain jadi orang yang dirakit
dari namanya. `Mochi 2` bentuknya sama dengan `Mochi`.

- **Programnya** kelihatan dari warna kartu di dada dan logo laptopnya: oranye Claude, biru Codex, abu-abu OpenCode, hijau
  Antigravity, emas Hermes, ungu yang lain. Sub-agent di depan meja tetap digambar sesuai programnya.
- **Galeri dan saklarnya** di dialog Figur kolam (ikon bebek di atas daftar agent, atau klik kanan karakternya), tab
  **Karakter**. Pilih `Seragam, ikut program` buat balik ke tampilan lama.
- **Kursi** (3.13): tiga model, yaitu jaring ergonomis, gaming, dan direktur. Bawaannya bergiliran tiap meja; pilih satu model buat semua
  meja di dialog yang sama, tab **Kursi**. Gambarnya diubah di `tools/gambar-kursi.mjs`, lalu jalankan `node tools/gambar-kursi.mjs`.
- Space yang pakai set gambar atau emoji sendiri tetap pakai set itu di kantor.

## Label "Ngerjain <folder>"

Di bawah nama tiap staf ada `Ngerjain <Folder>` selama agent-nya bekerja atau nunggu jawaban; sesudah kelar tinggal
`<Folder>`. Namanya diambil dari folder tempat agent-nya jalan
(label `agent.cwd` dari statusline; kalau gak ada, folder panelnya). Folder home gak ditampilkan.
Di bawahnya ada model dan effort (mis. `Sonnet 5.5 · medium`), juga dari statusline.

- **Klik nama foldernya** di header panel buat menunya: salin jalurnya, terminal baru di sini, buka di VS Code, atau buka di
  Explorer/Finder/pengelola file. Folder WSL dibuka lewat distronya. Folder di mesin lain cuma bisa disalin dan dibuka terminal.
- **Di header panel:** nama folder yang lagi dipakai selalu tampil di atas terminal, juga waktu isinya di-scroll. Warnanya
  sama dengan di meja staf, jalur lengkapnya di sebelahnya (atau di tooltip kalau panelnya sempit).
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
- **Papan motivasi:** di dinding kantor, di sebelah jendela. Kalimatnya ganti sendiri tiap menit, atau klik papannya. Tulis kalimatmu
  sendiri lewat jam dinding, **UBAH KALIMAT MOTIVASI** (satu per baris, pendek). Daftar bawaannya di `company-agents/motivasi.js`;
  habis mengubahnya jalankan `node tools/gambar-motivasi.mjs`.
- **Jadwal sholat:** papan LED di atas dinding kantor, kayak di masjid. Isinya jam sekarang, teks berjalan (imsak, lima waktu, terbit,
  kota, dan tanggal), dan hitung mundur ke sholat berikutnya. Begitu masuk waktu, 10 menit pertama isinya ajakan sholat. **Klik
  papannya buat pilih kota atau kabupaten** (514 daerah di `company-agents/kota.js`, koordinat dari
  [cahyadsn/wilayah](https://github.com/cahyadsn/wilayah), MIT); sebelum dipilih, kotanya ditebak dari zona waktu komputer.
  Waktunya dihitung sendiri di komputer (tanpa internet) dengan aturan Kemenag. Dibandingkan dengan jadwal Kemenag 28 Desember 2026 (507 daerah),
  bedanya paling banyak 1 menit, kecuali Pohuwato (2 menit) serta Nias Utara, Empat Lawang, dan Konawe Kepulauan (3 sampai 4 menit).
- **Foto Presiden dan Wakil Presiden:** versi pixel, di tembok atas rak server. Panel yang pendek gak kebagian tempat. Gambarnya diubah
  di `tools/gambar-foto.mjs`, lalu jalankan `node tools/gambar-foto.mjs`.
- **Garuda Pancasila** (3.13): pajangan pixel di kiri foto Presiden, muncul bareng fotonya. Gambarnya diubah di `tools/gambar-garuda.mjs`.
- **Timer fokus:** klik jam dinding, **MULAI FOKUS 25 MENIT**. Bingkai jam jadi hijau dan sisa menitnya tampil di bawahnya. Kalau
  habis, kamu dikabari buat istirahat 5 menit, lalu dikabari lagi waktu istirahatnya kelar.
- **Target kecil:** tulis satu target di popup jam yang sama, mis. `baca 1 halaman`. Tampil di bawah papan motivasi; klik buat
  mencentang. Besok centangnya kosong lagi. Di panel yang sangat pendek atau sempit, target cuma tampil di popup.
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

Kalau **Settings → Machines** di Herdr Windows dipindah ke **Ubuntu (WSL)**, terminalnya dijalankan herdr-core di WSL
(ada `HC_TERMINAL_SOCKET`), jadi labelnya dikirim ke `hc` di WSL, bukan ke `hc.exe`. Cukup `sh install.sh` di WSL.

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
    JSON valid, file yang dipakai beberapa mod (`state.js`, `budget.js`, `clipimg.js`) sama,
  - tes JavaScript mod di gjs (`tests/run-js.sh`): mesin kanban (termasuk gambar lampiran, CEK, REVIEW, jadwal, worktree, GABUNG dengan git sungguhan, diff,
    notifikasi HP, rekap, mesin lain), baca state dari WSL, jatah harian, dialog kanban, updater,
    pratinjau tempelan (termasuk perkiraan token dari contoh dokumentasi API), fitur 3.0 (`v30.test.js`), peta kode (`v31.test.js`, graphify-nya tiruan), kanban di HP (`v32.test.js`),
    dan jawab agent dari HP (`v33.test.js`, dengan layar Claude Code asli di `layar.js`), dan perubahan kode di HP (`v34.test.js`, dengan git sungguhan),
  - pasang dan copot di home tiruan (`tests/linux-install.sh`): install, statusLine, hook Stop, `pixel-hq-task`,
    doctor, `--restore`, `--purge`.
- **Windows** (Windows PowerShell 5.1 di runner Windows GitHub, `tests/windows.ps1`):
  - sintaks, ASCII, dan CRLF semua `.ps1`/`.cmd`,
  - lalu alur yang sama dengan Linux, termasuk `pixel-hq-task` lewat PATH dan `uninstall.cmd`.

Yang belum ikut di GitHub Actions: `android/tes.sh` (enkripsi dan sambungan aplikasi HP di JVM, dibandingkan dengan contoh
yang sama di sisi mod). Jalankan sendiri kalau mengubah `android/` atau `hp.js`; butuh JDK 17.

Semuanya bisa dijalankan sendiri dengan perintah di atas (tes JS butuh `gjs`). Tes gak menyentuh Herdr dan Claude Code
yang terpasang: semuanya pakai folder home sementara yang dihapus setelahnya.

## Susunan repo

```
layouts/pixel-hq.json     layout (sudah ada blok `kanban` di panel kanan)
themes/pixel-hq.json      tema
mods/company-*/           mod Pixel HQ + perubahan lokal
mods/company-usage/       dialog usage Claude (riwayat, per staf, jatah harian)
install.sh / uninstall.sh pasang, copot, pulihkan (Linux/macOS)
install.cmd, install.ps1  pemasang Windows
uninstall.cmd, .ps1       copot dan pulihkan di Windows
doctor.sh, doctor.cmd     diagnosa pemasangan (mods/company-agents/pixel-hq-doctor.*)
android/                  aplikasi HP: sumber, build.sh, dan dist/pixel-hq-hp.apk
tests/                    tes otomatis (lihat bagian Tes)
docs/                     gambar README
```

## Peringatan

- Fitur kanban, usage, dan nama staf diuji di Linux (WSL2 dan Linux desktop). Pesan `MESA/EGL` di WSL itu noise GPU, bukan error.
- Skrip Windows (installer, statusLine, hook, `pixel-hq-task.ps1`, doctor, uninstaller) dites di Windows PowerShell 5.1 dengan
  folder home tiruan (`tests/windows.ps1`).
- **Herdr di Windows dengan Claude Code di WSL**: git kanban (WORKTREE, DIFF, GABUNG, BUAT PR) dijalankan lewat `wsl.exe`. Bagian git-nya
  dites dari Windows ke repo WSL sungguhan; membuka tab agent-nya di worktree WSL baru dites per bagian. Folder repo-nya diambil dari
  agent yang lagi terbuka di space itu, jadi buka satu Claude di repo-nya dulu.
- **Aplikasi HP**: menghubungkan, papan, menjawab agent, dan strip staf udah dipakai di HP sungguhan. Yang baru di 3.3 sampai 3.5 belum: layarnya dites di
  Robolectric, dan izin, pertanyaan, balasan, foto, HENTIKAN, PROYEK, serta MINTA PERBAIKAN dicoba ke Claude Code dan Herdr sungguhan (Linux dan Windows) lewat server ntfy tiruan.
  Beberapa merek HP (Xiaomi, Oppo, Vivo, dll.) mematikan aplikasi di latar belakang: kalau notifikasinya telat, izinkan autostart
  buat Pixel HQ di pengaturan HP.
- BUAT PR dengan `gh` dites dengan `gh` tiruan, dan push-nya ke repo git lokal; belum ke GitHub sungguhan.
- Pratinjau gambar tempel dan tampilan gambar di kanban diuji di Herdr Linux (GNOME Wayland, xclip lewat XWayland);
  pembaca kotak input diuji dengan layar Claude Code sungguhan. Pratinjau teks tempel dan hotkey `Ctrl+Shift+I` baru
  diuji per bagian (pembacaan layar, clipboard, dan pengembalian gambar ke clipboard), belum ujung ke ujung.
  Penyalin dan pengembali clipboard versi macOS (`osascript`) dan Windows (PowerShell) belum pernah dijalankan.
- Di Windows, sebagian fitur bawaan Pixel HQ yang memakai `sh`/`python3` (worktree crew, plugin Hermes,
  vitals Codex/Antigravity) tetap butuh alat itu; installer ini tidak mengubahnya.

## Lisensi

MIT, hak cipta asli bnhan2710 dipertahankan di [LICENSE](LICENSE). Lihat [NOTICE.md](NOTICE.md).
