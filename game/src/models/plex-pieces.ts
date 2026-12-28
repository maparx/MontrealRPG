import type { Vec3 } from "../core/matrix.ts";
import { BAY } from "../core/units.ts";
import { ICE, PAINTED, PANE, TRIM } from "./palette.ts";
import type { PieceRecipe } from "./piece.ts";

// Pieces for Montreal's row housing, in real size. See `docs/reference/montreal.md`.
// x runs along the wall, y points out of it, and z points up.

export const WINDOW = { half: 16, height: 64 } as const;
export const DOOR = { half: 15, height: 76, transom: 16 } as const;

const HALF_BAY = BAY / 2;

export const PLEX_PIECES: Readonly<Record<string, PieceRecipe>> = {
  "plex-window": {
    step: 1,
    low: [-23, -0.6, -8],
    high: [23, 7, 78],
    seed: 311,
    snow: { depth: 2.6, seed: 21 },
    againstWall: true,
    build(shape) {
      const { half, height } = WINDOW;
      shape.block(PANE, [0, 0.4, height / 2], [half, 0.5, height / 2], 0.1, 0);
      const bar = (from: Vec3, to: Vec3, radius: number) => shape.rod(PAINTED, from, to, radius, radius, 0.1);
      for (const x of [-half + 1, half - 1]) bar([x, 1.6, 0], [x, 1.6, height], 1.7);
      for (const z of [1.2, height / 2, height - 1.2]) bar([-half, 1.6, z], [half, 1.6, z], 1.6);
      bar([0, 1.2, height / 2], [0, 1.2, height], 0.8);
      shape.block(TRIM, [0, 1.6, height + 5], [half + 5, 2.6, 5], 0.6, 0.2);
      shape.block(TRIM, [0, 2.6, -3], [half + 5, 3.8, 2.6], 0.6, 0.2);
    },
  },
  "plex-door": {
    step: 1,
    low: [-22, -0.6, -1],
    high: [22, 7, 106],
    seed: 312,
    snow: { depth: 2.2, seed: 22 },
    againstWall: true,
    build(shape) {
      const { half, height, transom } = DOOR, top = height + transom;
      shape.block(PAINTED, [0, 0.4, height / 2], [half - 1, 0.8, height / 2], 0.2, 0);
      // The upper half is glass, and two panels fill the lower half.
      shape.block(PANE, [0, 1, 54], [half - 5, 0.8, 16], 0.2, 0);
      for (const x of [-6, 6]) shape.block(PAINTED, [x, 1.6, 18], [4.4, 0.9, 13], 0.5, 0.1);
      shape.ball(TRIM, [half - 4, 2.6, 36], 1.4, 0);
      shape.block(PANE, [0, 0.6, height + transom / 2], [half - 1, 0.6, transom / 2 - 1], 0.1, 0);
      for (const x of [-half, half]) shape.rod(PAINTED, [x, 1.6, 0], [x, 1.6, top], 2);
      for (const z of [height, top]) shape.rod(PAINTED, [-half, 1.6, z], [half, 1.6, z], 1.8);
      shape.block(TRIM, [0, 1.6, top + 6], [half + 5, 2.8, 5], 0.6, 0.2);
    },
  },
  // Pressed sheet metal, the usual crown from about 1895. One copy covers a bay.
  "plex-cornice": {
    step: 1.3,
    low: [-HALF_BAY - 1.4, -1, -34],
    high: [HALF_BAY + 1.4, 24, 14],
    seed: 313,
    snow: { depth: 4.4, seed: 23 },
    againstWall: true,
    build(shape, random) {
      const long = HALF_BAY + 4;
      shape.block(PAINTED, [0, 0.6, -30], [long, 2.4, 2], 0.6, 0.3);
      shape.block(PAINTED, [0, 0, -14], [long, 1.6, 15], 0.2, 0.2);
      for (const x of [-HALF_BAY / 2, HALF_BAY / 2]) shape.block(PAINTED, [x, 1.6, -15], [HALF_BAY / 2 - 4, 1.2, 8], 0.8, 0.3);
      for (const x of [-HALF_BAY, 0, HALF_BAY]) {
        shape.block(PAINTED, [x, 5, -8], [2.6, 7, 6], 1.2, 0.5);
        shape.ball(PAINTED, [x, 3.6, -19], [2.6, 4, 5], 0.8);
      }
      shape.block(PAINTED, [0, 7, 1], [long, 9, 2.2], 0.8, 0.4);
      shape.block(PAINTED, [0, 9, 5.4], [long, 12, 2.4], 1, 0.5);
      for (let i = 0; i < 5; i++) {
        const x = (random() - 0.5) * BAY;
        shape.rod(ICE, [x, 19.6, 4], [x, 19.8, -4 - random() * 14], 1, 0.15, 0.5);
      }
    },
  },
  // The raised middle of a brick parapet, with a medallion. It is popular from about 1910.
  "plex-medallion": {
    step: 1.2,
    low: [-26, -1, -6],
    high: [26, 7, 32],
    seed: 314,
    snow: { depth: 3.4, seed: 24 },
    build(shape) {
      shape.block(TRIM, [0, 1, 13], [22, 1.6, 14], 0.6, 0.2);
      shape.ball(TRIM, [0, 2.6, 13], [11, 2.4, 11], 0.6);
      // A maple leaf made of five lobes and a stem.
      for (const [angle, length] of [[0, 8], [0.95, 7], [-0.95, 7], [1.9, 5], [-1.9, 5], [Math.PI, 7]] as const) {
        shape.rod(TRIM, [0, 5, 13], [Math.sin(angle) * length, 5, 13 + Math.cos(angle) * length], 1.8, 0.5, 0.6);
      }
    },
  },
};
