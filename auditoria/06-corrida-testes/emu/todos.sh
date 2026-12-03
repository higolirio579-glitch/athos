#!/usr/bin/env bash
# Bateria do emulador: depois e antes. Uso: todos.sh <apk depois> <apk antes> <pasta saidas>
set -u; export NODE_PATH="$TEMP/pw/node_modules"; cd "$(dirname "$0")"
for v in depois:$1 antes:$2; do n=${v%%:*}; apk=${v#*:}
  node setup.js "$apk" > /dev/null; DUR=600 node relogio.js > "$3/emu_relogio_$n.txt" 2>&1
  node setup.js "$apk" > /dev/null; node a1.js > "$3/emu_a1_$n.txt" 2>&1; done; echo fim
