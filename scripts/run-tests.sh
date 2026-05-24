#!/usr/bin/env bash
# Runs the vitest suite against an isolated, disposable Postgres schema so the
# tests never pollute the shared dev database. Used by `npm test` and the
# automated validation flow.
#
# We clone the structure of the `public` schema with pg_dump (schema-only, no
# data) instead of running `drizzle-kit push`, because push spends minutes
# introspecting the full database on Neon. Cloning DDL from public takes
# under a second and reflects the live schema exactly.

set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL must be set to run the test suite." >&2
  exit 1
fi

SCHEMA="test_$(date +%s)_$$_$RANDOM"
export DB_SEARCH_PATH="${SCHEMA},public"

cleanup() {
  echo "[run-tests] dropping schema ${SCHEMA}"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=0 \
    -c "DROP SCHEMA IF EXISTS \"${SCHEMA}\" CASCADE" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "[run-tests] creating schema ${SCHEMA}"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
  -c "CREATE SCHEMA \"${SCHEMA}\"" >/dev/null

echo "[run-tests] cloning public schema DDL into ${SCHEMA}"
# Dump structure of `public`, rewrite the schema name, and load into the test
# schema. The sed transforms cover qualified identifiers (`public.foo`),
# `SET search_path`, and `CREATE SCHEMA public` declarations.
DUMP_FILE="$(mktemp)"
trap 'cleanup; rm -f "$DUMP_FILE"' EXIT
pg_dump "$DATABASE_URL" \
  --schema=public \
  --schema-only \
  --no-owner \
  --no-privileges \
  --no-comments \
  | sed \
      -e "s/\\bpublic\\./\"${SCHEMA}\"./g" \
      -e "s/search_path = public/search_path = \"${SCHEMA}\"/g" \
      -e 's/search_path = "\$user", public/search_path = "'"${SCHEMA}"'"/g' \
      -e "/^CREATE SCHEMA public;/d" \
      -e "/^-- Name: public; Type: SCHEMA/,/^--$/d" \
  > "$DUMP_FILE"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$DUMP_FILE" >/dev/null

echo "[run-tests] running vitest"
set +e
npx vitest run "$@"
STATUS=$?
set -e
exit $STATUS
