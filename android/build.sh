#!/bin/bash
# Bangun aplikasi HP: android/dist/pixel-hq-hp.apk. Butuh JDK 17 dan Android SDK (build-tools dan satu platform), tanpa gradle.
#   ANDROID_HOME   folder SDK (bawaan ~/Android/Sdk)
#   PIXELHQ_KEY    keystore penanda tangan (bawaan ~/.config/pixel-hq-hp/kunci.jks, dibuat kalau belum ada).
# Simpan keystore itu: tanpa kunci yang sama, versi baru gak bisa dipasang di atas yang lama. Jangan masuk git.
set -euo pipefail
cd "$(dirname "$0")"
SDK=${ANDROID_HOME:-$HOME/Android/Sdk}
BT=$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)
JAR=$SDK/platforms/android-35/android.jar
KEY=${PIXELHQ_KEY:-$HOME/.config/pixel-hq-hp/kunci.jks}
VER=$(sed -n 's/.*"version": *"\([0-9.]*\)".*/\1/p' ../mods/company-agents/version.json | head -1)
CODE=$(echo "$VER" | awk -F. '{ print $1 * 10000 + $2 * 100 + $3 }')
[ -f "$JAR" ] || { echo "Platform android-35 gak ada di $SDK." >&2; exit 1; }
O=$(mktemp -d); trap 'rm -rf "$O"' EXIT
mkdir -p "$O/assets" "$O/gen" "$O/kelas" "$O/dex" dist "$(dirname "$KEY")"

sh staf/gabung.sh > "$O/assets/staf.html"
"$BT/aapt2" compile --dir res -o "$O/res.zip"
"$BT/aapt2" link -I "$JAR" -A "$O/assets" --manifest AndroidManifest.xml --java "$O/gen" --min-sdk-version 26 --target-sdk-version 34 \
  --version-code "$CODE" --version-name "$VER" -o "$O/dasar.apk" "$O/res.zip"
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR:$BT/core-lambda-stubs.jar" -encoding UTF-8 -d "$O/kelas" $(find src "$O/gen" -name '*.java')
"$BT/d8" --release --min-api 26 --lib "$JAR" --output "$O/dex" $(find "$O/kelas" -name '*.class')
jar --update --file "$O/dasar.apk" --no-manifest -C "$O/dex" classes.dex
"$BT/zipalign" -f 4 "$O/dasar.apk" "$O/rata.apk"
if [ ! -f "$KEY" ]; then
  # sandi keystore disimpan di sebelahnya; yang rahasia adalah foldernya
  (umask 077; head -c 24 /dev/urandom | base64 | tr -d '/+=' > "$KEY.sandi"
   keytool -genkeypair -keystore "$KEY" -storepass:file "$KEY.sandi" -alias pixelhq -keyalg RSA -keysize 3072 -validity 20000 -dname "CN=Pixel HQ" 2>/dev/null)
  echo "Kunci baru: $KEY (simpan cadangannya, jangan masuk git)"
fi
"$BT/apksigner" sign --ks "$KEY" --ks-pass "file:$KEY.sandi" --v4-signing-enabled false --out dist/pixel-hq-hp.apk "$O/rata.apk"
"$BT/apksigner" verify dist/pixel-hq-hp.apk
echo "Jadi: android/dist/pixel-hq-hp.apk ($VER, $(($(stat -c %s dist/pixel-hq-hp.apk) / 1024)) KB)"
