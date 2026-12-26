#!/usr/bin/env bash
# Runs the Cerebro gate with whichever package manager this copy of the project uses.
# Usage: scripts/run-cerebro-gate.sh            (works it out from the lock file)
#        PKG_MANAGER=pnpm scripts/run-cerebro-gate.sh
#        scripts/run-cerebro-gate.sh --detect-only
# This repo uses npm (package-lock.json); the others are here so the script still works if that changes.
set -euo pipefail
cd "$(dirname "$0")/.."

detect() {
  if [ -n "${PKG_MANAGER:-}" ]; then echo "$PKG_MANAGER"
  elif [ -f package-lock.json ] || [ -f npm-shrinkwrap.json ]; then echo npm
  elif [ -f pnpm-lock.yaml ]; then echo pnpm
  elif [ -f yarn.lock ]; then echo yarn
  elif [ -f bun.lock ] || [ -f bun.lockb ]; then echo bun
  else echo npm
  fi
}

pm="$(detect)"
case "$pm" in
  npm)  install=(npm ci) ;;
  pnpm) install=(pnpm install --frozen-lockfile) ;;
  yarn) install=(yarn install --frozen-lockfile) ;;
  bun)  install=(bun install --frozen-lockfile) ;;
  *) echo "PKG_MANAGER must be npm, pnpm, yarn or bun (got: $pm)." >&2; exit 2 ;;
esac
echo "Package manager: $pm"
[ "${1:-}" != "--detect-only" ] || exit 0
command -v "$pm" >/dev/null || { echo "$pm is not installed." >&2; exit 2; }
[ -x node_modules/.bin/tsx ] || "${install[@]}"

mkdir -p artifacts/cerebro-gate
# pipefail (above) keeps the gate's own result, not tee's.
"$pm" run cerebro:pr-gate 2>&1 | tee artifacts/cerebro-gate/full-run.cerebro-gate.log
