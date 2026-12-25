#!/bin/sh
# Halaman strip staf yang utuh ke stdout: staf.html + cast.js + duck.js dari mod (tanpa baris import dan kata export).
set -e
cd "$(dirname "$0")"
M=../../mods/company-agents
O=$(mktemp -d); trap 'rm -rf "$O"' EXIT
for f in cast duck; do sed -e '/^import /d' -e 's/^export //' "$M/$f.js" > "$O/$f.js"; done
sed -e "/@CAST@\*\//{r $O/cast.js
d}" -e "/@DUCK@\*\//{r $O/duck.js
d}" staf.html
