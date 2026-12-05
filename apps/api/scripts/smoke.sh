#!/usr/bin/env bash
# Comprueba el sitio publicado (fase 6.3): las páginas son estáticas y solo /api/* despierta al Worker.
# Uso: smoke.sh https://secret-friend.<subdominio>.workers.dev
set -euo pipefail
BASE="${1:?Falta la URL publicada}"
HEADER="x-secret-friend"

headers() { curl -fsS -o /dev/null -D - --retry 5 --retry-delay 3 --retry-all-errors "$BASE$1" | tr -d '\r' | tr 'A-Z' 'a-z'; }

for path in / /nuevo /e /admin; do
  if headers "$path" | grep -q "^$HEADER:"; then
    echo "::error::$path pasó por el Worker; debería servirse como archivo estático." >&2
    exit 1
  fi
  echo "OK  $path es estático"
done

api="$(headers /api/health)"
echo "$api" | grep -q "^$HEADER: api" || { echo "::error::/api/health no lo respondió el Worker." >&2; exit 1; }
echo "$api" | grep -q "^cache-control: no-store" || { echo "::error::/api/health no lleva Cache-Control: no-store." >&2; exit 1; }
echo "OK  /api/health lo responde el Worker sin caché"
