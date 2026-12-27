#!/bin/sh
# Uji install.sh / uninstall.sh di folder home tiruan (Herdr dan Claude Code asli gak disentuh):
# pasang, statusLine, hook Stop, pixel-hq-task, doctor, pulihkan dari backup, copot --purge.
#   sh tests/linux-install.sh       butuh python3
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
F=$(mktemp -d); trap 'rm -rf "$F"' EXIT
CFG="$F/.config/herdr-app"
fails=0
check() { if eval "$2"; then echo "ok    $1"; else echo "GAGAL $1"; fails=$((fails + 1)); fi; }
# lingkungan bersih: home tiruan, PATH tanpa herdr-app/hc, jadi Herdr yang lagi jalan gak ikut dipindah layout-nya
run() { env -i PATH=/usr/bin:/bin HOME="$F" LANG=C.UTF-8 "$@"; }
js() { python3 -I -c "import json,sys; d=json.load(open(sys.argv[1])); sys.exit(0 if ($2) else 1)" "$1"; }

mkdir -p "$CFG" "$F/.claude"
KEYS0='{"global":{"ctrl-shift-m":"app.palette"}}'
SET0='{"hooks":{"Stop":[{"hooks":[{"type":"command","command":"echo punyaku"}]}]}}'
printf '%s\n' "$KEYS0" > "$CFG/keys.json"
printf '%s\n' "$SET0" > "$F/.claude/settings.json"

echo "== install.sh"
run sh "$ROOT/install.sh" > "$F/install.log" 2>&1; rc=$?
check "install.sh keluar 0" '[ $rc -eq 0 ] || { cat "$F/install.log"; false; }'
check "backup dibuat" 'ls "$F"/backups/herdr/sebelum-custom-pixelhq-*.tar.gz >/dev/null 2>&1'
check "mod, layout, tema disalin" '[ -f "$CFG/mods/company-kanban/main.js" ] && [ -f "$CFG/layouts/pixel-hq.json" ] && [ -f "$CFG/themes/pixel-hq.json" ]'
check "statusLine dipasang" 'js "$F/.claude/settings.json" "\"pixel-hq-statusline\" in d[\"statusLine\"][\"command\"]"'
check "hook aktivitas dipasang, hook punyamu tetap" 'js "$F/.claude/settings.json" "any(\"claude-activity.py\" in h[\"command\"] for g in d[\"hooks\"][\"Stop\"] for h in g[\"hooks\"]) and any(h[\"command\"] == \"echo punyaku\" for g in d[\"hooks\"][\"Stop\"] for h in g[\"hooks\"])"'
check "hotkey Kanban dan gambar dipasang, Usage dilewati (ctrl-shift-m udah kepake)" 'js "$CFG/keys.json" "d[\"layout:pixel-hq\"] == {\"ctrl-shift-j\": \"mod.open:company-kanban\", \"ctrl-shift-i\": \"company-pane.imagePath\"} and d[\"global\"] == {\"ctrl-shift-m\": \"app.palette\"}"'
check "pixel-hq-task dipasang" '[ -x "$F/.local/bin/pixel-hq-task" ] && grep -q "custom Pixel HQ" "$F/.local/bin/pixel-hq-task"'

sleep 1
run sh "$ROOT/install.sh" > "$F/install2.log" 2>&1
check "install.sh kedua kali gak mendobel hook" 'js "$F/.claude/settings.json" "sum(\"claude-activity.py\" in h[\"command\"] for g in d[\"hooks\"][\"Stop\"] for h in g[\"hooks\"]) == 1"'

echo "== statusLine dan hook"
STATUS='{"model":{"display_name":"Opus 5.5"},"context_window":{"used_percentage":12},"rate_limits":{"five_hour":{"used_percentage":42,"resets_at":1999999999},"seven_day":{"used_percentage":7,"resets_at":1999999999}},"cost":{"total_cost_usd":0.25}}'
out=$(printf '%s' "$STATUS" | run sh "$F/.claude/pixel-hq-statusline.sh")
check "statusLine mencetak model" 'printf "%s" "$out" | grep -q "Opus 5.5"'
check "claude-usage.json ditulis" 'js "$F/.local/state/pixel-hq/claude-usage.json" "d[\"session\"][\"used\"] == 42 and d[\"week\"][\"used\"] == 7"'
check "riwayat usage ditulis" 'js "$F/.local/state/pixel-hq/claude-usage-history.json" "len(d) == 1 and d[0][1] == 42"'
printf '%s' '{"hook_event_name":"Stop","last_assistant_message":"Udah beres ✓. Mau lanjut?"}' \
  | run env HC_TERMINAL_ID=t1 python3 -I "$CFG/mods/company-agents/claude-activity.py" stop
check "hook Stop menyimpan balasan terakhir" 'js "$F/.local/state/pixel-hq/last/t1.json" "d[\"text\"] == \"Udah beres ✓. Mau lanjut?\""'

echo "== label ke Herdr yang benar (WSL)"
# hc tiruan mencatat siapa yang dipanggil: "lokal" (herdr-core di WSL) atau "windows" (hc.exe lewat PIXELHQ_HC)
mkdir -p "$F/hc"; HCLOG="$F/hc/log"
printf '#!/bin/sh\necho "lokal $*" >> "%s"\n' "$HCLOG" > "$F/hc/hc"; printf '#!/bin/sh\necho "windows $*" >> "%s"\n' "$HCLOG" > "$F/hc/hc.exe"
chmod +x "$F/hc/hc" "$F/hc/hc.exe"
lapor() { # argumen: VAR=isi tambahan; hasil: baris log dari statusline dan hook aktivitas
  rm -rf "$HCLOG" "$F/hc/run"; mkdir "$F/hc/run"
  printf '%s' "$STATUS" | run env PATH="$F/hc:/usr/bin:/bin" HC_TERMINAL_ID=t4 "$@" sh "$F/.claude/pixel-hq-statusline.sh" > /dev/null
  printf '{"tool_use_id":"x"}' | run env PATH="$F/hc:/usr/bin:/bin" XDG_RUNTIME_DIR="$F/hc/run" HC_TERMINAL_ID=t4 "$@" python3 -I "$CFG/mods/company-agents/claude-activity.py" job-start
  i=0; while [ $i -lt 50 ] && [ "$(wc -l < "$HCLOG" 2>/dev/null || echo 0)" -lt 2 ]; do sleep 0.1; i=$((i + 1)); done  # hc dipanggil di latar belakang
}
semua() { [ "$(grep -c "^$1 label t4 " "$HCLOG")" = 2 ] && [ "$(wc -l < "$HCLOG")" = 2 ] && grep -q "claude.model=Opus 5.5" "$HCLOG" && grep -q "agent.jobs=1" "$HCLOG" || { cat "$HCLOG"; false; }; }
lapor PIXELHQ_HC="$F/hc/hc.exe"
check "terminal Herdr Windows: lapor ke hc.exe" 'semua windows'
lapor PIXELHQ_HC="$F/hc/hc.exe" HC_TERMINAL_SOCKET=/run/herdr-core/default.sock
check "Machines = WSL: lapor ke hc lokal walau PIXELHQ_HC ada" 'semua lokal'
lapor HC_TERMINAL_SOCKET=/run/herdr-core/default.sock
check "Herdr Linux: lapor ke hc lokal" 'semua lokal'

echo "== catatan sesi"
SES="$F/.local/state/pixel-hq/claude-sessions.json"
ACT="$CFG/mods/company-agents/claude-activity.py"
hook() { printf '%s' "$2" | run python3 -I "$ACT" "$1"; }
printf '{"t1":"Luna"}' > "$F/.local/state/pixel-hq/staff.json"
printf '%s' '{"session_id":"aaa-1","model":{"display_name":"Opus 5.5"},"cost":{"total_cost_usd":0.5},"context_window":{"total_input_tokens":900,"total_output_tokens":100}}' | run sh "$F/.claude/pixel-hq-statusline.sh" > /dev/null
hook reset '{"hook_event_name":"SessionStart","session_id":"aaa-1"}'
check "sesi tanpa prompt belum dicatat" '[ ! -e "$SES" ]'
hook turn-end '{"hook_event_name":"UserPromptSubmit","session_id":"aaa-1","cwd":"/proyek/api","prompt":"/model opus"}'
hook turn-end '{"hook_event_name":"UserPromptSubmit","session_id":"aaa-1","cwd":"/proyek/api","prompt":"Perbaiki tes ✓"}'
printf '%s' '{"hook_event_name":"Stop","session_id":"aaa-1","last_assistant_message":"Beres."}' | run env HC_TERMINAL_ID=t1 python3 -I "$ACT" stop
hook reset '{"hook_event_name":"SessionEnd","session_id":"aaa-1"}'
check "sesi tercatat: prompt, balasan, staf, folder, model, biaya, token" 'js "$SES" "(lambda s: len(d[\"sessions\"]) == 1 and s[\"prompt\"] == \"Perbaiki tes ✓\" and s[\"reply\"] == \"Beres.\" and s[\"staff\"] == \"Luna\" and s[\"cwd\"] == \"/proyek/api\" and s[\"turns\"] == 2 and s[\"model\"] == \"Opus 5.5\" and s[\"cost\"] == 0.5 and s[\"tokens\"] == 1000 and s[\"ended\"] > 0)(d[\"sessions\"][0])"'
check "catatan sesi cuma bisa dibaca pemiliknya" '[ "$(stat -c %a "$SES")" = 600 ]'
hook turn-end '{"hook_event_name":"UserPromptSubmit","session_id":"bbb-2","prompt":"di luar Herdr"}'
hook reset '{"hook_event_name":"SessionEnd","session_id":"ccc-3"}'
hook turn-end '{"hook_event_name":"UserPromptSubmit","session_id":"../jahat","prompt":"x"}'
check "sesi di luar Herdr tercatat; sesi kosong dan id aneh dilewati" 'js "$SES" "[s[\"id\"] for s in d[\"sessions\"]] == [\"bbb-2\", \"aaa-1\"]"'
hook turn-end '{"hook_event_name":"UserPromptSubmit","session_id":"aaa-1","prompt":"lanjut"}'
check "resume: entri yang sama, kebuka lagi, prompt pertama tetap" 'js "$SES" "len(d[\"sessions\"]) == 2 and d[\"sessions\"][0][\"id\"] == \"aaa-1\" and \"ended\" not in d[\"sessions\"][0] and d[\"sessions\"][0][\"prompt\"] == \"Perbaiki tes ✓\""'
printf '{"at":1,"sessions":[{"id":"tua","updated":1}]}' > "$SES"
hook turn-end '{"hook_event_name":"UserPromptSubmit","session_id":"ddd-4","prompt":"baru"}'
check "catatan lebih dari 90 hari dibuang" 'js "$SES" "[s[\"id\"] for s in d[\"sessions\"]] == [\"ddd-4\"]"'
printf 'rusak{' > "$SES"
hook turn-end '{"hook_event_name":"UserPromptSubmit","session_id":"eee-5","prompt":"baru"}'
check "file rusak disimpan sebagai .rusak, gak ditimpa" '[ "$(cat "$SES.rusak")" = "rusak{" ] && js "$SES" "len(d[\"sessions\"]) == 1"'

echo "== pixel-hq-task"
run "$F/.local/bin/pixel-hq-task" -k -m sonnet --batas 30 --hentikan "Tes dari CI" > /dev/null
printf 'isi detail' | run "$F/.local/bin/pixel-hq-task" -d - "Kedua" > /dev/null
check "dua task masuk inbox" 'js "$CFG/pixel-hq-kanban-inbox.json" "len(d) == 2 and d[0][\"column\"] == \"doing\" and d[0][\"model\"] == \"sonnet\" and d[0][\"limitStop\"] is True and d[1][\"detail\"] == \"isi detail\""'
run "$F/.local/bin/pixel-hq-task" -m gpt "x" > /dev/null 2>&1; rc=$?
check "model salah ditolak" '[ $rc -eq 2 ]'
run "$F/.local/bin/pixel-hq-task" --cek "npm test" --biaya 1.5 --hentikan -w --review --agent codex --jam 7:30 --ulang kerja "Ketiga" > /dev/null
check "pilihan 2.8 dan 2.9: cek, biaya, worktree, jadwal, review, agent" 'js "$CFG/pixel-hq-kanban-inbox.json" "d[-1][\"review\"] is True and d[-1][\"app\"] == \"codex\" and d[-1][\"title\"] == \"Ketiga\" and d[-1][\"check\"] == \"npm test\" and d[-1][\"costMax\"] == 1.5 and d[-1][\"limitStop\"] is True and d[-1][\"worktree\"] is True and d[-1][\"atTime\"] == \"07:30\" and d[-1][\"repeat\"] == \"kerja\" and d[-1][\"column\"] == \"todo\""'
run "$F/.local/bin/pixel-hq-task" --sisa "Keempat" > /dev/null
check "--sisa" 'js "$CFG/pixel-hq-kanban-inbox.json" "d[-1][\"spare\"] is True and d[-1][\"column\"] == \"todo\""'
run "$F/.local/bin/pixel-hq-task" -k --sisa "x" > /dev/null 2>&1; rc=$?
check "--kerjakan bareng --sisa ditolak" '[ $rc -eq 2 ]'
run "$F/.local/bin/pixel-hq-task" -k --jam 09:00 "x" > /dev/null 2>&1; rc=$?
check "--kerjakan bareng --jam ditolak" '[ $rc -eq 2 ]'
run "$F/.local/bin/pixel-hq-task" --hentikan "x" > /dev/null 2>&1; rc=$?
check "--hentikan tanpa batas ditolak" '[ $rc -eq 2 ]'

echo "== doctor"
run python3 -I "$CFG/mods/company-agents/pixel-hq-doctor.py" > "$F/doctor.log" 2>&1; rc=$?
check "doctor keluar 0" '[ $rc -eq 0 ]'
check "doctor: 0 masalah" 'grep -q "Ringkasan: 0 masalah" "$F/doctor.log" || { cat "$F/doctor.log"; false; }'
check "doctor menyimpan laporan" 'ls "$F"/pixel-hq-doctor-*.txt >/dev/null 2>&1'
check "doctor menyembunyikan folder home" '! grep -q "$F" "$F/doctor.log"'

echo "== uninstall.sh --restore (ke kondisi sebelum install pertama)"
FIRST=$(ls -1tr "$F"/backups/herdr/sebelum-custom-pixelhq-*.tar.gz | head -n 1)
run sh "$ROOT/uninstall.sh" --restore "$FIRST" > "$F/restore.log" 2>&1; rc=$?
check "restore keluar 0" '[ $rc -eq 0 ] || { cat "$F/restore.log"; false; }'
check "keys.json kembali persis" '[ "$(cat "$CFG/keys.json")" = "$KEYS0" ]'
check "settings.json kembali persis" '[ "$(cat "$F/.claude/settings.json")" = "$SET0" ]'
check "mod Pixel HQ hilang" '! ls -d "$CFG"/mods/company-* >/dev/null 2>&1'
check "pixel-hq-task dicopot" '[ ! -e "$F/.local/bin/pixel-hq-task" ]'

echo "== uninstall.sh --purge"
run sh "$ROOT/install.sh" > /dev/null 2>&1
printf '{"v":1,"runs":[]}' > "$CFG/pixel-hq-kanban-history.json"; printf '{"templates":[]}' > "$CFG/pixel-hq-kanban-templates.json"
run sh "$ROOT/uninstall.sh" --purge > "$F/uninstall.log" 2>&1; rc=$?
check "uninstall keluar 0" '[ $rc -eq 0 ] || { cat "$F/uninstall.log"; false; }'
check "mod, layout, tema dihapus" '! ls -d "$CFG"/mods/company-* >/dev/null 2>&1 && [ ! -e "$CFG/layouts/pixel-hq.json" ] && [ ! -e "$CFG/themes/pixel-hq.json" ]'
check "statusLine dan hook Pixel HQ dicabut, hook punyamu tetap" 'js "$F/.claude/settings.json" "\"statusLine\" not in d and [h[\"command\"] for g in d[\"hooks\"][\"Stop\"] for h in g[\"hooks\"]] == [\"echo punyaku\"]"'
check "hotkey dicabut" 'js "$CFG/keys.json" "\"layout:pixel-hq\" not in d"'
check "data dihapus (termasuk rekap dan template)" '[ ! -e "$CFG/pixel-hq-kanban-inbox.json" ] && [ ! -e "$F/.local/state/pixel-hq" ] && [ ! -e "$CFG/pixel-hq-kanban-history.json" ] && [ ! -e "$CFG/pixel-hq-kanban-templates.json" ]'
check "pixel-hq-task dicopot" '[ ! -e "$F/.local/bin/pixel-hq-task" ]'

echo "== HERDR_APP_HOME di luar home, dengan spasi"
OUT=$(mktemp -d); LUAR="$OUT/her dr"; mkdir -p "$LUAR" "$F/home2"; printf 'asli' > "$LUAR/catatan.txt"; printf '{}' > "$LUAR/keys.json"
trap 'rm -rf "$F" "$OUT"' EXIT
run env HOME="$F/home2" HERDR_APP_HOME="$LUAR" sh "$ROOT/install.sh" > "$F/luar.log" 2>&1; rc=$?
check "install.sh keluar 0" '[ $rc -eq 0 ] && [ -f "$LUAR/mods/company-kanban/main.js" ] || { cat "$F/luar.log"; false; }'
printf 'berubah' > "$LUAR/catatan.txt"
run env HOME="$F/home2" HERDR_APP_HOME="$LUAR" sh "$ROOT/uninstall.sh" --restore > "$F/luar2.log" 2>&1
check "restore balik ke folder asalnya" '[ "$(cat "$LUAR/catatan.txt")" = asli ] || { cat "$F/luar2.log"; false; }'

echo "== ~/.claude/settings.json rusak"
H3="$F/home3"; mkdir -p "$H3/.claude" "$H3/.config/herdr-app"; printf '{"rusak":' > "$H3/.claude/settings.json"
run env HOME="$H3" sh "$ROOT/install.sh" > "$F/rusak.log" 2>&1; rc=$?
check "install.sh tetap selesai dan bilang apa yang dilewati" '[ $rc -eq 0 ] && grep -q "statusLine dilewati" "$F/rusak.log" && grep -q "not valid JSON" "$F/rusak.log" && ! grep -q Traceback "$F/rusak.log" || { cat "$F/rusak.log"; false; }'
run env HOME="$H3" sh "$ROOT/uninstall.sh" > "$F/rusak2.log" 2>&1; rc=$?
check "uninstall.sh tetap mencopot mod" '[ $rc -eq 0 ] && ! ls -d "$H3"/.config/herdr-app/mods/company-* >/dev/null 2>&1 || { cat "$F/rusak2.log"; false; }'
check "settings.json rusak gak ditimpa" '[ "$(cat "$H3/.claude/settings.json")" = "{\"rusak\":" ]'

echo
if [ $fails -eq 0 ]; then echo "Semua lolos."; else echo "$fails gagal."; fi
exit $fails
