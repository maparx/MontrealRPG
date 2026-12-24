# Move the prototype's graphics into the engine

- **Date:** 2026-12-23
- **Plan or task:** [Custom engine](../plans/custom-engine.md), phase 2, first part

## Changed

- Added the drawing of ground, solids, sculpted pieces, light, fog, snowfall and glow to the engine.
- Added the generator for houses, street furniture and small props, which now runs before release.
- Described the ground, weather, lamps, houses and one street corner as data.
- z now points to the sky, as on maps. The prototype showed its world mirrored, and this engine does not.

## Checked

- All 18 sculpted pieces have the same points and materials as the prototype's, in both levels of detail. Four houses
  have the same layout. One difference is on purpose: icicles under stair landings now hang straight.
- The same corner drawn by both, at the same size and time: average colours differ by less than 1 step out of 255.
  Scattered straw and stones lie in other places.
- 25 tests without a browser and 3 browser tests pass. The view uses about 105 draw calls, and the model file is
  1.0 MB zipped.

## Remaining

- Figures, moving cloth, footprints, flames, smoke and sound.
- Speed and look on a real graphics card and on a phone.
- The engine does not yet recover when the browser takes the graphics card away.
