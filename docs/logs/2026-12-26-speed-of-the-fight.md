# Measure the fight and paint ground ahead

- **Date:** 2026-12-26
- **Plan or task:** [Custom engine](../plans/custom-engine.md), phase 3

## Changed

- The speed test measures the street twice for each quality: quiet, and during a fight with 20 enemies.
- It reports how long the processor is busy in the slowest frames, apart from the graphics card.
- New ground is painted before it comes into view, at most one tile in a frame. Until now, running could paint two tiles
  in one frame and then wait for the graphics card to finish.
- The control and sound tests in the browser leave the drawing out, which makes them faster.

## Checked

- By test: running in six directions never meets unpainted ground, for both qualities.
- The approved pictures did not change.
- Without drawing, the processor needs about 2 ms in the slowest frames of the fight in our cloud workspace.

## Remaining

- Results from a real phone and a real computer.
- The cause of the slow frames in the quiet street, where no ground is painted.
