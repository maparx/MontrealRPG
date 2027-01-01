# Turning the ground

- **Date:** 2027-01-01
- **Plan or task:** [L'Envers](../plans/lenvers.md), phase 2, step 1

## Changed

- New rules for a circle of ground that shows the other world, and for lamps that make the power ready again
  (`src/rules/turning.ts`). Walls, roots and gaps follow the circle.
- The engine draws two worlds in one picture, with a stitched seam between them.
- In L'Envers a hedge of roots closes the path, one lamp still burns, and a ring of roots holds another.
- Key E, the wheel button, the third gamepad button and a round button on the screen. Hints in French and English.
- The speed test draws the cemetery path in the other world, with and without a circle.
- The approved picture of the gap was made anew: one tree went, and light from the new lamp reaches the corner.

## Checked

- Rule tests: walking over the gap, falling when the circle closes, getting out of the ring, no way past the hedge.
  That last test found a hole at the edge of the map, which is closed.
- A browser test passes the hedge and drains a lamp. Still pictures were looked at by eye.
- Software drawing at 640 x 360: about 50% more time per picture with a circle, 352 draw calls instead of 237.
- Sending only things near the circle through the slower shaders saved a little. Lighting each pixel once saved nothing
  that could be measured.

## Remaining

- Matth: whether it is fun, and the speed on a mid-range laptop. A smaller circle is the first way to save time.
- Not tried: how it sounds and moves at full speed, Firefox, a real gamepad.
