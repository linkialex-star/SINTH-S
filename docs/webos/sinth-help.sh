#!/bin/sh
# Manual do Sinth WebOS no terminal: help [topico] | man <topico>
file=/usr/share/sinth/manual.txt
[ -f "$file" ] || file="$HOME/.local/share/sinth/manual.txt"
if [ -z "$1" ]; then
  sed -n '1,/^@@/p' "$file" | sed '$d'
  exit 0
fi
awk -v topic="@@"$1" " '
  index($0, topic) == 1 { found=1; next }
  /^@@/ { if (found) exit }
  found { print }
  END { if (!found) exit 1 }
' "$file" && exit 0
if command -v /usr/bin/man >/dev/null 2>&1; then exec /usr/bin/man "$@"; fi
echo "Sem pagina de manual para '$1'. Topicos do Sinth WebOS:"
sed -n '1,/^@@/p' "$file" | sed '$d'
