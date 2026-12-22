#!/usr/bin/env bash
# Builds the game into build/. Needs: python3 scripts/setup_godot.py --templates
#   scripts/build_game.sh [linux] [windows] [web]    builds all three without arguments
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[[ $# -gt 0 ]] || set -- linux windows web

for target in "$@"; do
  case "$target" in
    linux) preset=Linux file=montrealrpg.x86_64 ;;
    windows) preset=Windows file=montrealrpg.exe ;;
    web) preset=Web file=index.html ;;
    *) echo "Unknown target: $target" >&2; exit 1 ;;
  esac
  folder="$root/build/$target"
  rm -rf "$folder"
  mkdir -p "$folder"
  echo "== Building $target"
  "$root/scripts/godot.sh" --headless --export-release "$preset" "$folder/$file"
  [[ -s "$folder/$file" ]] || { echo "The $target build produced no file." >&2; exit 1; }
done
