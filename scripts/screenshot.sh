#!/usr/bin/env bash
# Saves a picture of a scene as the desktop or the browser version draws it.
#   scripts/screenshot.sh <output.png> [desktop|browser] [res://scene.tscn]
# Works without a screen or graphics card when xvfb and Mesa's Vulkan drivers are installed.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
output="${1:?Usage: scripts/screenshot.sh <output.png> [desktop|browser] [res://scene.tscn]}"
look="${2:-desktop}"
scene="${3:-}"

case "$look" in
  desktop) renderer=(--rendering-method forward_plus --rendering-driver vulkan) ;;
  browser) renderer=(--rendering-method gl_compatibility --rendering-driver opengl3) ;;
  *) echo "Choose desktop or browser, not $look." >&2; exit 1 ;;
esac

frames="$(mktemp -d)"
trap 'rm -rf "$frames"' EXIT
command=("$root/scripts/godot.sh" "${renderer[@]}" --audio-driver Dummy --fixed-fps 60
  --write-movie "$frames/frame.png" --quit-after 10)
[[ -n "$scene" ]] && command+=("$scene")
[[ -z "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]] && command=(xvfb-run -a -s "-screen 0 1920x1080x24" "${command[@]}")

if ! timeout 120 "${command[@]}" >"$frames/log" 2>&1; then
  cat "$frames/log"
  exit 1
fi
if [[ "$look" == desktop ]] && ! grep -q 'Forward+' "$frames/log"; then
  cat "$frames/log"
  echo "Godot could not use the desktop renderer. Install Mesa's Vulkan drivers (mesa-vulkan-drivers)." >&2
  exit 1
fi
last="$(find "$frames" -name 'frame*.png' | sort | tail -n 1)"
[[ -n "$last" ]] || { cat "$frames/log"; echo "No picture was written." >&2; exit 1; }
mkdir -p "$(dirname "$output")"
cp "$last" "$output"
echo "Saved $output ($look)"
