#!/bin/sh
# Tes JavaScript mod (mesin kanban, state.js, jatah harian, dialog kanban, updater) di gjs, dengan modul "herdr" tiruan.
#   sh tests/run-js.sh          butuh gjs (Debian/Ubuntu: apt install gjs)
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
command -v gjs >/dev/null || { echo "gjs dibutuhin (apt install gjs)." >&2; exit 1; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
cp "$ROOT"/tests/js/*.js "$T/"
# salinan mod dengan import "herdr" diganti ke mock.js
for f in company-status/kanban.js company-status/kanban-git.js company-status/kanban-review.js company-status/kanban-plan.js company-status/kanban-map.js company-status/hp.js company-status/hp-staf.js company-status/level.js company-status/power.js company-status/state.js company-status/budget.js company-agents/updater.js company-agents/team.js company-agents/crew.js company-agents/tools.js company-agents/desks.js company-agents/names.js company-agents/motivasi.js company-agents/kota.js company-agents/sholat.js company-agents/fokus.js company-agents/cast.js company-agents/kursi.js company-agents/scene.js company-game/bug.js company-game/ular.js company-game/uno.js company-pane/folder.js company-pane/tempel.js company-pane/clipimg.js; do
  sed -e 's#from "\(herdr\|gpui-kit\|crypto\|websocket\)";#from "./mock.js";#' -e 's#import \* as fs from "fs/promises";#import { fsMock as fs } from "./mock.js";#' "$ROOT/mods/$f" > "$T/$(basename "$f")"
done
rc=0
for t in "$T"/*.test.js; do
  printf '%-20s ' "$(basename "$t")"
  gjs -m "$t" "$ROOT/mods/company-kanban/main.js" "$ROOT/mods/company-pane/main.js" "$ROOT/mods/company-usage/main.js" || rc=1
done
exit $rc
