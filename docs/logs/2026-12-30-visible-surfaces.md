# Compute only visible surfaces

- **Date:** 2026-12-30
- **Plan or task:** The first engine step towards 30 frames per second on a laptop with Intel graphics

## Changed

- The engine first finds the depth of everything that stands in a place. It then works out the surfaces only where they show.
- The speed test also draws 1280 x 720 pictures, with a target of 30 frames per second.

## Checked

- All approved pictures match without being renewed. The street corner at 1280 x 720 has no changed pixel.
- With software drawing at 1280 x 720, a frame of the street corner takes 29% less time, and a wood of bare trees 17% less.
- In a browser: walking, the fight, the opening in a house that hides the hero, the editor and the large maps.

## Remaining

- The gain on a real graphics card is not measured. A phone may gain less, because its card already skips some hidden
  surfaces, and it now handles the shape of each thing twice.
