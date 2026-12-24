# Add fire, smoke and footprints

- **Date:** 2026-12-24
- **Plan or task:** [Custom engine](../plans/custom-engine.md), phase 2, third part

## Changed

- Added flames, sparks and smoke. Any lamp in `content/looks/lamps.json` can have flames of a chosen height.
- Added an iron fire basket to the generated models, and placed one on the street corner.
- Added footprints around the camera. They sink into snow, leave a damp mark on stone, and fill up in 45 seconds.
- Moved the route of the stand-in knight through the snow.

## Checked

- By eye at several moments: flames, sparks, smoke, warm light on the wall and the knight, and prints with heel and sole.
- Each print lies under the foot that stands on the ground, in both directions, by test.
- The additions take 4 draw calls and almost no download.

## Remaining

- Speed on a real graphics card.
- Smoke is lit by the sky only, not by the fire below it.
- Moving cloth and sound.
