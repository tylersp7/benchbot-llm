#!/usr/bin/env bash
set -euo pipefail

DB_URL="${BENCHBOT_DATABASE_URL:-}"
if [[ -z "$DB_URL" ]]; then
  echo "BENCHBOT_DATABASE_URL is not set." >&2
  exit 1
fi

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
MIGRATIONS_DIR="$SCRIPT_DIR/../migrations"

mapfile -t files < <(ls -1 "$MIGRATIONS_DIR"/*.sql | xargs -n1 basename | sort)

if ! psql "$DB_URL" -Atc "SELECT 1 FROM information_schema.tables WHERE table_name='schema_migrations'" | grep -q 1; then
  echo "schema_migrations table not found. Apply postgres/migrations/095_schema_migrations.sql first." >&2
  exit 1
fi

mapfile -t applied < <(psql "$DB_URL" -Atc "SELECT filename FROM schema_migrations ORDER BY filename")

pending=$(comm -23 <(printf '%s\n' "${files[@]}" | sort) <(printf '%s\n' "${applied[@]}" | sort))

if [[ -z "$pending" ]]; then
  echo "No new migrations to record."
  exit 0
fi

sql="INSERT INTO schema_migrations (filename) VALUES"
while IFS= read -r line; do
  sql+=" ('"${line//"'"/"''"}"'),"
done <<< "$pending"
sql=${sql%,}
sql+=" ON CONFLICT (filename) DO NOTHING;"

psql "$DB_URL" -c "$sql"

echo "Recorded migrations:"
printf '%s\n' "$pending"
