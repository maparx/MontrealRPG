# Publish merges in order

- **Date:** 2026-12-30
- **Plan or task:** [L'Envers](../plans/lenvers.md), phase 1, the measurement on the Mac

## Changed

- Merges to `main` are checked and published one after another. Before, an older merge could finish last and replace a newer one.
- The checks no longer install system libraries for the test browser. That step stalled for 15 minutes and stopped a release.
- The automatic check of the speed test draws each scene once, with fewer frames. The full test is unchanged.
- The picture test of a building from afar uses the detail of a phone and may wait 90 seconds, like the other pictures.
  It ran out of its 60 seconds on a slow GitHub machine.
- The speed test shows its version before it starts, and the version and the browser in its results.

## Checked

- The speed test's browser test takes 28 seconds here instead of 55.
- The test of the building from afar takes 9 seconds instead of 17. Its picture was renewed after comparing the two by eye.
- By eye: the page with its results.
- Version 220818b was published after the merge, as the last one.

## Remaining

- The new order is not yet proven with two merges seconds apart.
- The Mac results of 30 December measured the version before the speed work, so the Mac still has to be measured.
