# Add a textured, animated figure

- **Date:** 2026-12-24
- **Plan or task:** [Custom engine](../plans/custom-engine.md), phase 2, second part

## Changed

- Added an importer for glTF figures. It runs before release and keeps only the bones and animations that are used.
- Added drawing of figures with a colour picture, up to 64 bones and blended animations.
- Added the first asset: a knight from the KayKit Adventurers pack, which is CC0. It is stored with Git LFS.
- Put the knight on the street corner, where it walks, turns and attacks.

## Checked

- By eye at four moments: walking, lifting the sword, striking and walking back. Lamp light, the shadow of the house,
  the figure's own shadow and the red cape all look right.
- The figure faces the right way, stands on the ground, blends and loops without jumps, by test.
- The figure adds 2 draw calls and 0.11 MB zipped.

## Remaining

- The knight has toy proportions that do not suit the street. Real art comes in phase 3.
- Nobody has watched it move at full speed yet, because drawing in software takes seconds per frame.
- Bump and roughness pictures, moving cloth and footprints.
