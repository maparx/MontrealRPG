# Simple versions of distant things

- **Date:** 2026-12-30
- **Plan or task:** The third engine step for places where the camera lowers to the horizon

## Changed

- Farther than 55 metres from the camera, trees and houses use simpler models with about a quarter of the triangles.
- Leaves and grass in the distance are fewer and larger. Very small parts are left out.
- Distant loose parts skip the step that finds what is visible, which saves draw calls.

## Checked

- By test: a distant tree keeps the area and the height of its leaves, and nothing in the view from above changes.
- All approved pictures match without being renewed.
- With software drawing at 1280 x 720, seen along the ground:

| Scene | Triangles before | Triangles now | Draw calls before | Draw calls now | Time for a frame |
| --- | --- | --- | --- | --- | --- |
| Town of the test area | 12.9 million | 4.6 million | 967 | 730 | 32% less |

- By eye: a wood in winter and in summer, with distant trees in the haze.

## Remaining

- A town seen along the ground still needs more draw calls than the budget of 500. A wood of 300 trees needs about 250.
- The change to the simple version happens at once. Whether that shows while walking needs a person to judge.
- A wood in leaf is the slowest scene, mostly because of shadows and grass.
