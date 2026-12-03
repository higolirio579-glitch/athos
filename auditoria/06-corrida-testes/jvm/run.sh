#!/usr/bin/env bash
# Uso: run.sh <RunService.java> <saida.txt>   (compila o RunService real com relógio simulado e roda os cenários)
set -euo pipefail; H="$(cd "$(dirname "$0")" && pwd)"; export PATH="/c/Program Files/Android/Android Studio/jbr/bin:$PATH"
B="$H/build"; rm -rf "$B"; mkdir -p "$B/src"
sed 's/System\.currentTimeMillis()/SimClock.now()/g' "$1" > "$B/src/RunService.java"
javac -nowarn -encoding UTF-8 -d "$B/cls" $(find "$H/stubs" -name '*.java') "$B/src/RunService.java" "$H/Sim.java" 2>&1 | grep -v '^Note' || true
java -cp "$B/cls" -Dseeds="${SEEDS:-20}" ${JOPT:-} br.higo.ficha.Sim | tee "$2"
