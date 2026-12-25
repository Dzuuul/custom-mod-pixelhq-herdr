@echo off
setlocal
rem pixel-hq-task versi Windows: tambah task ke kanban Pixel HQ dari terminal. Lihat pixel-hq-task.ps1.
set "PIXELHQ_CMD=1"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0pixel-hq-task.ps1" %*
set "PIXELHQ_RC=%ERRORLEVEL%"
rem kode 5, atau 2 di Windows yang lebih baru = powershell.exe -File menolak argumen "-" sendirian (keluar tanpa pesan,
rem sebelum skripnya jalan). Salah pakai dari skripnya sendiri = 22, dikembalikan jadi 2.
if "%PIXELHQ_RC%"=="22" exit /b 2
set "PIXELHQ_NO="
if "%PIXELHQ_RC%"=="5" set "PIXELHQ_NO=1"
if "%PIXELHQ_RC%"=="2" set "PIXELHQ_NO=1"
if defined PIXELHQ_NO echo pixel-hq-task: argumen "-" sendirian gak bisa lewat sini. Buat detail dari stdin pakai -Stdin, contoh: git diff ^| pixel-hq-task -Stdin "judul" 1>&2
exit /b %PIXELHQ_RC%
