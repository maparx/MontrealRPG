# Keep the hero in sight behind houses

- **Date:** 2026-12-26
- **Plan or task:** [Custom engine](../plans/custom-engine.md), phase 3

## Changed

- When a house stands between the camera and the hero, a round opening appears in it within a quarter of a second. It
  closes when the hero is in the open again.

## Checked

- By test: which positions a building hides, and that the opening grows and closes smoothly.
- In a browser: walking behind the corner house opens it. By eye: the hero behind the roof, and in a lane where no house
  hides the hero.

## Remaining

- Enemies behind a house are visible only within the opening.
- The speed on a phone while a house is open.
