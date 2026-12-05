#!/usr/bin/env bash
# Crea la base D1 si no existe y escribe su ID en wrangler.jsonc (fase 6.1).
# Requiere CLOUDFLARE_API_TOKEN y CLOUDFLARE_ACCOUNT_ID. Idempotente.
set -euo pipefail
cd "$(dirname "$0")/.."

NAME="secret-friend"
PLACEHOLDER="00000000-0000-0000-0000-000000000000"

find_id() {
  pnpm exec wrangler d1 list --json | jq -r --arg n "$NAME" '.[] | select(.name == $n) | .uuid'
}

id="$(find_id)"
if [ -z "$id" ]; then
  echo "La base D1 \"$NAME\" no existe: creándola."
  pnpm exec wrangler d1 create "$NAME" >/dev/null
  id="$(find_id)"
fi

if ! [[ "$id" =~ ^[0-9a-f-]{36}$ ]]; then
  echo "::error::No se pudo obtener el ID de la base D1 \"$NAME\"." >&2
  exit 1
fi

sed -i "s/$PLACEHOLDER/$id/" wrangler.jsonc
grep -q "$id" wrangler.jsonc || { echo "::error::wrangler.jsonc no tiene el marcador del database_id." >&2; exit 1; }
echo "Base D1 \"$NAME\" lista."
