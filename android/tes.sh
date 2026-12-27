#!/bin/bash
# Tes bagian aplikasi HP yang gak butuh Android: enkripsi (dibandingkan dengan contoh dari hp.js) sambungan ntfy, dan pemecah task.
#   android/tes.sh     butuh JDK 17
set -euo pipefail
cd "$(dirname "$0")"
O=$(mktemp -d); trap 'rm -rf "$O"' EXIT
javac -encoding UTF-8 -d "$O" src/id/pixelhq/hp/Crypt.java src/id/pixelhq/hp/Relay.java src/id/pixelhq/hp/Split.java test/Tes.java
# contoh yang sama ditulis di tests/js/v30.test.js, jadi kalau salah satu berubah, salah satu tesnya gagal
java -cp "$O" id.pixelhq.hp.Tes $(cat test/contoh.txt)
