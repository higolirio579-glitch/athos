#!/usr/bin/env bash
# Receita validada em 2026-12-03 (Git Bash, Windows). Uso: mk.sh <pasta-copia-de-projeto/android>
set -euo pipefail
cd "$1"; SDK="/c/Users/higol/AppData/Local/Android/Sdk"; BT="$SDK/build-tools/36.0.0"; AJ="C:/Users/higol/AppData/Local/Android/Sdk/platforms/android-37.0/android.jar"
export PATH="/c/Program Files/Android/Android Studio/jbr/bin:$PATH"; export JAVA_HOME="C:/Program Files/Android/Android Studio/jbr"
rm -rf gen build && mkdir -p gen build/classes
"$BT/aapt.exe" package -f -m ${DEBUGGABLE:+--debug-mode} -M AndroidManifest.xml -S res -A assets -I "$AJ" -J gen -F build/unsigned.apk
javac -nowarn -source 8 -target 8 -bootclasspath "$AJ" -d build/classes src/br/higo/ficha/*.java gen/br/higo/ficha/R.java 2>/dev/null
cmd //c "$(cygpath -w $BT/d8.bat) --min-api 24 --lib $(cygpath -w $AJ) --output build $(cygpath -w build/classes)\br\higo\ficha\*.class" >/dev/null
cd build; cp unsigned.apk t.apk; "$BT/aapt.exe" add -f t.apk classes.dex >/dev/null; "$BT/zipalign.exe" -f 4 t.apk aligned.apk
[ -f dbg.jks ] || keytool -genkeypair -keystore dbg.jks -storepass android -keypass android -alias dbg -keyalg RSA -keysize 2048 -validity 30 -dname "CN=teste-auditoria" 2>/dev/null
cmd //c "$(cygpath -w $BT/apksigner.bat) sign --ks dbg.jks --ks-pass pass:android --ks-key-alias dbg --out teste.apk aligned.apk" 2>&1 | grep -v WARNING || true
ls -l teste.apk
