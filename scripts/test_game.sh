#!/usr/bin/env bash
# Imports the project, runs its tests, then plays the main scene for five seconds without a screen.
# Godot can exit with 0 after a script error, so the output is searched for errors as well.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
log="$(mktemp)"
trap 'rm -f "$log"' EXIT

run() {
  local title="$1"
  shift
  echo "== $title"
  if ! timeout 120 "$root/scripts/godot.sh" --headless "$@" >"$log" 2>&1; then
    cat "$log"
    echo "$title failed." >&2
    exit 1
  fi
  if grep -qE '^[[:space:]]*(SCRIPT ERROR|SHADER ERROR|ERROR|Parse Error):' "$log"; then
    cat "$log"
    echo "$title reported errors." >&2
    exit 1
  fi
}

run "Import" --import
run "Tests" --script res://tests/run_tests.gd
grep '^Results:' "$log"
run "Main scene" --fixed-fps 60 --quit-after 300
echo "The game checks passed."
