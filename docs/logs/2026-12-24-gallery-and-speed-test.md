# Add a model gallery and a speed test

- **Date:** 2026-12-24
- **Plan or task:** [Custom engine](../plans/custom-engine.md), phase 2, sixth part

## Changed

- Added `gallery.html` and `speed-test.html`, published with the game.
- Moved what the game and these pages share from `main.ts` to `game/src/app/street.ts`.
- Made the footsteps less than half as loud, because Matth found them too loud.
- Fixed the ground in views that need more tiles than the engine keeps.

## Checked

- By eye: a house, a tree, a barrel, straw and the knight in the gallery, and the report of the speed test.
- By test: the statistics, the layout of the gallery, both pages, and the wide view, which failed before the fix.

## Remaining

- Results from a real computer and phone.
- Turning and zooming in the gallery by hand.
