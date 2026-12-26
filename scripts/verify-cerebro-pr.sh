#!/usr/bin/env bash
# The Cerebro compliance gate: every check a change to texting, consent, the STOP list or the audit log must pass.
# Usage: scripts/verify-cerebro-pr.sh [base branch, default origin/main]     (npm run cerebro:pr-gate)
#
# Needs DATABASE_URL pointing at a THROWAWAY PostgreSQL 16 on this machine: it creates tables and test rows there.
# Each step's output is shown and kept in artifacts/cerebro-gate/. Ends with one line per step; fails if any step did.
set -uo pipefail
cd "$(dirname "$0")/.."

BASE="${1:-origin/main}"
OUT="artifacts/cerebro-gate"
BIN="node_modules/.bin"

[ -n "${DATABASE_URL:-}" ] || { echo "DATABASE_URL is not set. Point it at a throwaway test database." >&2; exit 2; }
command -v psql >/dev/null || { echo "psql is not installed." >&2; exit 2; }
[ -x "$BIN/tsx" ] || { echo "Packages are not installed. Run scripts/run-cerebro-gate.sh, or install them first." >&2; exit 2; }
git rev-parse --verify --quiet "$BASE^{commit}" >/dev/null || { echo "Base branch $BASE was not found. Run: git fetch origin main" >&2; exit 2; }

mkdir -p "$OUT"
: > "$OUT/summary.txt"
# The tests that open several connections use the same server; without this they would be skipped.
export TEST_DATABASE_URL="${TEST_DATABASE_URL:-$DATABASE_URL}"

failed=0
step() { # name, command...
  local name="$1" log rc; shift
  log="$OUT/$name.cerebro-gate.log"
  echo "== $name"
  "$@" 2>&1 | tee "$log"
  rc=${PIPESTATUS[0]}
  if [ "$rc" -eq 0 ]; then echo "PASS $name" >> "$OUT/summary.txt"
  else echo "FAIL $name (exit $rc, see $log)" >> "$OUT/summary.txt"; failed=1; fi
}

no_secrets() { # values that look like real keys in lines this branch adds (names alone are fine)
  local hits
  hits="$(git diff -U0 "$BASE"...HEAD -- . ':!package-lock.json' | grep -E '^\+' \
    | grep -cE '(PEPPER|SIGNING|SECRET|TOKEN|API_KEY|PASSWORD)[A-Z0-9_]*["'"'"']?[[:space:]]*[=:][[:space:]]*["'"'"']?[A-Za-z0-9+/_-]{32,}' || true)"
  # A count only: the matching line itself must not be printed into a log.
  if [ "$hits" != "0" ]; then echo "$hits added line(s) look like a real key."; return 1; fi
  echo "No added line looks like a real key."
}

lint_changed() {
  local files
  mapfile -t files < <(git diff --name-only --diff-filter=d "$BASE"...HEAD -- '*.ts' '*.tsx')
  [ "${#files[@]}" -gt 0 ] || { echo "No TypeScript changed."; return 0; }
  "$BIN/eslint" --max-warnings=0 "${files[@]}" && echo "${#files[@]} changed file(s) clean."
}

compliance_tests() {
  local files out rc
  mapfile -t files < <(
    if [ -d src/lib/cerebro-gate ]; then find src/lib/cerebro-gate -name '*.test.ts' | sort; fi
    ls src/lib/cerebro-jobs.test.ts src/lib/persistence/schema.test.ts \
      src/lib/persistence/cerebro-compliance-schema.test.ts src/lib/consent.test.ts src/lib/consent-gaps.test.ts \
      src/lib/consent-evidence.test.ts src/lib/compliance-messaging.test.ts src/lib/sms-opt-in.test.ts \
      src/lib/cerebro-dispatch.test.ts src/lib/privacy-requests.test.ts src/lib/env-example.test.ts \
      src/lib/sms-stops.test.ts src/lib/log-redact.test.ts src/lib/seo/officer-json-ld.test.ts
  )
  out="$OUT/tests.tap"
  "$BIN/tsx" --test --test-reporter=spec --test-reporter-destination=stdout \
    --test-reporter=tap --test-reporter-destination="$out" "${files[@]}"
  rc=$?
  # A skipped test proves nothing: the several-connections tests must really have run.
  if ! grep -q '^# skipped 0$' "$out"; then echo "Some tests were skipped."; return 1; fi
  return "$rc"
}

step migrations-frozen "$BIN/tsx" scripts/check-migrations-frozen.ts "$BASE"
step no-secrets no_secrets
step migrate "$BIN/tsx" scripts/cerebro-migrate.ts
step schema-check psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/tests/cerebro_schema_assert.sql
step audit-smoke-sql psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/tests/cerebro_audit_immutability_smoke.sql
step audit-smoke-app "$BIN/tsx" scripts/test-audit-immutability.ts
step types "$BIN/tsc" --noEmit
step lint lint_changed
step tests compliance_tests

echo
echo "Cerebro gate, against $BASE:"
cat "$OUT/summary.txt"
if [ "$failed" -ne 0 ]; then echo "GATE FAILED"; exit 1; fi
echo "GATE PASSED"
