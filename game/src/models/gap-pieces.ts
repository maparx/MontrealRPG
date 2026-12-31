import { UNITS_PER_METRE as M } from "../core/units.ts";
import { ASH, DARK_STONE, ROOT, SOOTY_STONE } from "./palette.ts";
import type { PieceRecipe } from "./piece.ts";

// Broken rock along the edge of a gap. The land under it only bends every 1.25 m, and the rock hides that.

/** `rise` is how much the land climbs towards the gap, in metres per metre. Sizes are in metres. */
const edgeRock = (seed: number, wide: number, high: number, rise = 0): PieceRecipe => ({
  step: 1.6, low: [-1.4 * M, -0.7 * M, -1.7 * M], high: [1.4 * M, 1.7 * M, 1.1 * M], seed,
  snow: { depth: 1.8, seed, material: ASH },
  build(shape, random) {
    shape.blend = 1;
    // Two rows: flat slabs at the back, and lower, rougher blocks that lean into the gap.
    for (let i = 0; i < 8; i++) {
      const isFront = i > 3, x = (((i % 4) - 1.5) / 1.5) * wide * 0.8 + (random() - 0.5) * 0.25, size = 0.36 + random() * 0.16;
      const top = isFront ? 0.24 - random() * 0.26 * high : 0.14 + random() * 0.16 * high, y = isFront ? 1.05 + random() * 0.25 : 0.4 + random() * 0.15, thick = 0.5 + random() * 0.25;
      shape.rock(i % 2 ? SOOTY_STONE : DARK_STONE, [x * M, y * M, (top + y * rise - thick) * M], [size * 1.2 * M, size * M, thick * M], 0.6, random);
    }
    // Torn roots hang out of the broken ground.
    for (let i = 0; i < 2; i++) {
      const x = (random() - 0.5) * 1.6 * wide * M, side = 1.2 * M;
      shape.chain(ROOT, [[x, 0.3 * M, 0.05 * M], [x + 4, side * 0.8, 0.12 * M], [x + 1, side * 1.15, -0.3 * M], [x + 5, side * 1.2, -1.3 * M]], [2.6, 2.2, 1.7, 1.2], 1);
    }
  },
});

export const GAP_PIECES: Readonly<Record<string, PieceRecipe>> = {
  "gap-rock-1": edgeRock(81, 0.95, 0.9), "gap-rock-2": edgeRock(82, 1.05, 0.7), "gap-rock-3": edgeRock(83, 0.9, 0.5),
  "gap-rock-4": edgeRock(84, 0.95, 0.9, 0.36), "gap-rock-5": edgeRock(85, 1.05, 0.7, 0.36), "gap-rock-6": edgeRock(86, 0.9, 0.5, 0.36),
};
