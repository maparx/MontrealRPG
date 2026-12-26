# Let the player move the hero

- **Date:** 2026-12-26
- **Plan or task:** [Custom engine](../plans/custom-engine.md), phase 3, first part

## Changed

- Matth approved the look of the street corner.
- Wrote the [design of the test fight](../design/systems/combat.md).
- The player moves the knight with the mouse, a finger, the keyboard or a gamepad, and the camera follows.
- The knight slides along houses, lamps, trees and barrels, and leaves footprints and step sounds where it runs.
- The figure that walks by itself remains in still pictures and the speed test only.

## Checked

- By test: speed, stopping, walls from every side, frame rates from 30 to 144, footprints, keys and stick.
- By test: a click stays a click on a slow computer, and the knight steps around a lamp straight ahead. The checks on
  GitHub uncovered both faults.
- In a browser: walking with the keyboard and the mouse. By eye: three moments of a run.

## Remaining

- How running feels, and a gamepad and a finger on real devices.
- The camera does not see the hero behind a house.
- Attacks and enemies.
