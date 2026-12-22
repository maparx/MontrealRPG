#!/usr/bin/env bash
# Runs the pinned Godot version on the game project. Arguments go to Godot.
#   scripts/godot.sh             play the game
#   scripts/godot.sh --editor    open the editor
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
godot="${XDG_DATA_HOME:-$HOME/.local/share}/montrealrpg/Godot_v4.8-stable_linux.x86_64"

if [[ ! -x "$godot" ]]; then
  echo "Godot is not installed yet. Run: python3 scripts/setup_godot.py" >&2
  exit 1
fi
exec "$godot" --path "$root/game" "$@"
