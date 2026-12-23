import type { Vec3 } from "../core/matrix.ts";
import { lerp } from "../core/numbers.ts";
import type { Random } from "../core/random.ts";
import { BAY } from "../core/units.ts";
import { BRICK, COPPER, ICE, PAINTED, PANE, SLATE, TRIM, WOOD } from "./palette.ts";
import type { PieceRecipe } from "./piece.ts";
import type { Shape } from "./sculpt.ts";

const HALF_BAY = BAY / 2;

/** x runs along the wall, y points out of it, and z points up. */
export const BUILDING_PIECES: Readonly<Record<string, PieceRecipe>> = {
  "window-shuttered": {
    step: 0.85,
    low: [-22, -0.6, -11],
    high: [22, 8, 44],
    seed: 15065,
    snow: { depth: 2.3, seed: 1 },
    againstWall: true,
    build(shape, random) {
      windowFrame(shape, random, 7.6, 31, { icicles: true });
      shutter(shape, -17, 15.4, 31);
      shutter(shape, 17, 15.4, 31);
      slats(shape);
    },
  },
  "window-hooded": {
    step: 0.85,
    low: [-16, -0.6, -11],
    high: [16, 9, 47],
    seed: 15066,
    snow: { depth: 2.5, seed: 4 },
    againstWall: true,
    build(shape, random) {
      windowFrame(shape, random, 8, 30, { hood: true, icicles: true });
    },
  },
  "window-arched": {
    step: 0.85,
    low: [-23, -0.6, -11],
    high: [23, 8, 46],
    seed: 15067,
    snow: { depth: 3, seed: 7 },
    againstWall: true,
    build(shape, random) {
      windowFrame(shape, random, 7.6, 30, { arch: true });
      shutter(shape, 17.4, 14, 30, 0.17);
      for (const [z, a] of [
        [7, 0.1],
        [15, -0.14],
        [24, 0.06],
      ] as const)
        shape.block(WOOD, [0, 3.2, z], [11, 0.6, 2.2], 0.2, 0.05, [0, a, 0]);
      slats(shape);
    },
  },
  door: {
    step: 0.85,
    low: [-23, -0.6, -1],
    high: [23, 22, 72],
    seed: 54828,
    snow: { depth: 3.2, seed: 9 },
    againstWall: true,
    build(shape, random) {
      shape.block(PAINTED, [0, 0.4, 24], [9.6, 0.7, 20], 0.2, 0);
      for (const x of [-4.8, 4.8])
        for (const [z, h] of [
          [13, 6.4],
          [28, 6.8],
          [39, 2.4],
        ] as const) {
          shape.block(PAINTED, [x, 1.1, z], [3.5, 0.7, h], 0.4, 0.1);
          shape.block(PAINTED, [x, 1.8, z], [2.5, 0.5, h - 1.2], 0.4, 0.1);
        }
      shape.ball(COPPER, [1.4, 2.4, 22], 1, 0);
      shape.block(PANE, [0, 0.3, 48], [9.6, 0.6, 3.4], 0.1, 0);
      for (const x of [-5, 0, 5]) shape.rod(PAINTED, [x, 1.2, 44.6], [x, 1.2, 51.4], 0.6);
      shape.block(PAINTED, [0, 1.4, 44.4], [9.8, 1.1, 0.9], 0.3, 0);
      for (const d of [-1, 1]) {
        shape.block(TRIM, [d * 13, 2.4, 6.6], [3.6, 3.2, 4], 0.5, 0.2);
        shape.rod(TRIM, [d * 13, 2.2, 10], [d * 13, 2.2, 48], 2.9, 2.5, 0.2);
        shape.block(TRIM, [d * 13, 2.4, 50], [3.4, 3.2, 1.6], 0.5, 0.2);
      }
      shape.block(TRIM, [0, 2.6, 54.4], [17.6, 3.2, 2.8], 0.4, 0.2);
      shape.block(TRIM, [0, 3.8, 58.4], [19.4, 4.8, 1.3], 0.4, 0.3);
      for (let i = -3; i <= 3; i++) shape.block(TRIM, [i * 4.7, 4.4, 56.4], [1, 2.6, 0.9], 0.3, 0.1);
      for (const d of [-1, 1]) shape.block(TRIM, [d * 8.6, 2.6, 62.4], [9.8, 2.6, 1.1], 0.4, 0.2, [0, d * 0.32, 0]);
      shape.block(TRIM, [0, 1.4, 60.6], [12, 1.6, 2], 0.3, 0.2);
      shape.block(TRIM, [0, 6, 1.6], [17, 7.4, 2.4], 0.6, 0.2);
      shape.block(TRIM, [0, 11, -0.4], [20.5, 9.8, 1.9], 0.6, 0.2);
      icicles(shape, random, 6, -18, 18, 7.6, 57.4, 8);
    },
  },
  shopfront: {
    step: 0.95,
    low: [-23.5, -0.6, -1],
    high: [23.5, 17, 52],
    seed: 95000,
    snow: { depth: 3.6, seed: 12 },
    againstWall: true,
    build(shape, random) {
      shape.block(PANE, [0, 0.4, 23], [19, 0.6, 12.6], 0.1, 0);
      shape.block(PAINTED, [0, 1.4, 5.4], [20.6, 1.9, 5.4], 0.3, 0);
      for (const x of [-13.4, 0, 13.4]) {
        shape.block(PAINTED, [x, 3, 5.4], [5.6, 0.8, 3.6], 0.5, 0.1);
      }
      for (const x of [-19.6, -6.5, 6.5, 19.6])
        shape.rod(PAINTED, [x, 1.7, 9], [x, 1.7, 37], Math.abs(x) > 10 ? 1.7 : 0.8);
      for (const z of [11, 28, 36]) shape.block(PAINTED, [0, 1.6, z], [20.4, 1.2, 0.8], 0.3, 0.1);
      shape.block(PAINTED, [0, 2.6, 41], [21.6, 2.8, 3.8], 0.4, 0.2);
      shape.block(PAINTED, [0, 5.6, 45.4], [22.4, 6, 0.9], 0.3, 0.2);
      for (const x of [-20, 20]) shape.block(PAINTED, [x, 4, 41.4], [1.5, 3.6, 3.4], 0.8, 0.4);
      shape.block(TRIM, [0, 4, 0], [21.6, 4.6, 1.6], 0.5, 0.2);
      icicles(shape, random, 9, -21, 21, 11, 44.6, 10);
    },
  },
  cornice: {
    step: 1.05,
    low: [-HALF_BAY - 1.4, -1, -24],
    high: [HALF_BAY + 1.4, 13, 9],
    seed: 25126,
    snow: { depth: 4.4, seed: 3 },
    againstWall: true,
    build(shape, random) {
      const L = HALF_BAY + 4;
      shape.block(TRIM, [0, 0.4, -9.4], [L, 1.6, 1.1], 0.4, 0.2);
      shape.block(TRIM, [0, 0, -4.4], [L, 1.5, 4.4], 0.2, 0.2);
      shape.block(TRIM, [0, 3.4, 0.4], [L, 4.6, 1.4], 0.5, 0.4);
      shape.block(TRIM, [0, 4.8, 3], [L, 6, 1.6], 0.6, 0.5);
      for (let i = 0; i < 8; i++)
        shape.block(TRIM, [-HALF_BAY + ((i + 0.5) * BAY) / 8, 3, -2.3], [1.35, 2, 1.5], 0.3, 0.1);
      for (const x of [-HALF_BAY / 2, HALF_BAY / 2]) {
        shape.block(TRIM, [x, 3, -5], [1.8, 2.8, 3.6], 1, 0.5);
        shape.ball(TRIM, [x, 4.6, -3.4], [1.9, 2.6, 2.2], 0.6);
      }
      icicles(shape, random, 9, -HALF_BAY + 2, HALF_BAY - 2, 9.8, 2.2, 15);
    },
  },
  "cornice-corner": {
    step: 1.05,
    low: [-2, -2, -14],
    high: [13, 13, 10],
    seed: 79036,
    snow: { depth: 4.4, seed: 3 },
    build(shape) {
      shape.block(TRIM, [-2, -2, -4.4], [3.5, 3.5, 5.4], 0.3, 0.2);
      shape.block(TRIM, [3.4, 3.4, 0.4], [4.6, 4.6, 1.4], 0.5, 0.4);
      shape.block(TRIM, [4.8, 4.8, 3], [6, 6, 1.6], 0.6, 0.5);
      shape.rod(ICE, [9.8, 9.8, 2], [10, 10, -11], 1.2, 0.12, 0.5);
    },
  },
  "corner-stones": {
    step: 1.1,
    low: [-19, -19, -0.5],
    high: [4, 4, 52.5],
    seed: 85260,
    build(shape, random) {
      for (let i = 0; i < 7; i++) {
        const a = i % 2 ? 15 : 9,
          b = i % 2 ? 9 : 15,
          z = i * 7.43 + 3.7;
        shape.block(TRIM, [2 - a / 2, 2 - b / 2, z], [a / 2 + 0.2, b / 2 + 0.2, 3.5], 0.7, 0.1, [
          (random() - 0.5) * 0.02,
          0,
          0,
        ]);
      }
    },
  },
  dormer: {
    step: 1,
    low: [-17, -30, -4],
    high: [17, 7, 46],
    seed: 74509,
    snow: { depth: 5, seed: 15 },
    build(shape, random) {
      shape.block(SLATE, [0, -14, 13], [11.4, 15, 14], 0.4, 0.2);
      shape.block(PANE, [0, 1.3, 13], [6.8, 0.6, 11], 0.1, 0);
      for (const x of [-7.4, 0, 7.4]) shape.rod(PAINTED, [x, 2, 2], [x, 2, 24], x ? 1.2 : 0.7);
      for (const z of [2.4, 13, 23.6]) shape.rod(PAINTED, [-7.6, 2, z], [7.6, 2, z], z === 13 ? 0.6 : 1.1);
      for (const d of [-1, 1]) {
        shape.block(PAINTED, [d * 10.4, 1.2, 12.6], [2, 1.8, 13], 0.4, 0.2);
        shape.ball(PAINTED, [d * 12.6, 1, 3], [2.4, 1.6, 4], 1);
      }
      for (let i = 0; i < 9; i++) {
        const a = (Math.PI * (i + 0.5)) / 9;
        shape.block(SLATE, [-Math.cos(a) * 13.4, -12, 27 + Math.sin(a) * 9], [3.2, 17.4, 1.2], 0.4, 0.5, [
          0,
          a - Math.PI / 2,
          0,
        ]);
        shape.block(PAINTED, [-Math.cos(a) * 13, 3.4, 26.6 + Math.sin(a) * 8.6], [3.1, 2, 1.5], 0.4, 0.4, [
          0,
          a - Math.PI / 2,
          0,
        ]);
      }
      shape.block(PAINTED, [0, 1, 29], [11, 1.2, 4.4], 0.4, 0.3);
      shape.ball(PAINTED, [0, 2.6, 29.6], [3, 1.2, 2.6], 0.2);
      icicles(shape, random, 5, -13, 13, 5, 26.6, 8);
    },
  },
  chimney: {
    step: 1.15,
    low: [-15, -20, -8],
    high: [15, 20, 62],
    seed: 18119,
    snow: { depth: 4.6, seed: 18 },
    build(shape) {
      shape.block(BRICK, [0, 0, 14], [8.6, 13.6, 24], 0.5, 0.2);
      shape.block(BRICK, [0, 0, 33], [9.8, 14.8, 1.8], 0.4, 0.2);
      shape.block(BRICK, [0, 0, 36.6], [10.8, 15.8, 1.8], 0.4, 0.2);
      shape.block(TRIM, [0, 0, 40], [12, 17, 1.7], 0.6, 0.3);
      for (const y of [-8, 1, 9]) {
        shape.rod(BRICK, [0, y, 41], [0, y, 50 + (y === 1 ? 4 : 0)], 3.4, 2.7, 0.3);
        shape.rod(BRICK, [0, y, 49.4 + (y === 1 ? 4 : 0)], [0, y, 51 + (y === 1 ? 4 : 0)], 3.4, 3.4, 0.3);
      }
    },
  },
};

function icicles(
  shape: Shape,
  random: Random,
  count: number,
  fromX: number,
  toX: number,
  y: number,
  z: number,
  length: number,
): void {
  for (let i = 0; i < count; i++) {
    const x = lerp(fromX, toX, random());
    const drop = length * (0.3 + random() * 0.9);
    shape.rod(ICE, [x, y, z + 0.6], [x + (random() - 0.5) * 0.4, y + 0.1, z - drop], 0.5 + drop * 0.055, 0.12, 0.5);
  }
}

/** Panes, sashes and a stone surround with a sill. `width` is measured from the middle to one side. */
function windowFrame(
  shape: Shape,
  random: Random,
  width: number,
  height: number,
  options: { arch?: boolean; hood?: boolean; icicles?: boolean },
): void {
  const { arch, hood } = options;
  shape.block(PANE, [0, 0.4, height / 2], [width, 0.5, height / 2 + 1], 0.1, 0);
  const bar = (from: Vec3, to: Vec3, radius: number) => shape.rod(PAINTED, from, to, radius, radius, 0.1);
  for (const x of [-width + 0.7, 0, width - 0.7]) bar([x, 1.3, 0], [x, 1.3, height], x ? 0.95 : 0.8);
  for (const z of [0.8, height * 0.34, height * 0.67, height - 0.8]) {
    bar([-width, 1.3, z], [width, 1.3, z], z > 1 && z < height - 1 ? 0.6 : 0.95);
  }
  for (const side of [-1, 1]) {
    let z = -1;
    for (let i = 0; z < height; i++) {
      const stone = 5.6 + random() * 1.6,
        extra = i % 2 ? 1.5 : 0;
      shape.block(
        TRIM,
        [side * (width + 2.6 + extra * 0.5), 1.7, z + stone / 2],
        [2.7 + extra, 2.3 + random() * 0.3, stone / 2 - 0.25],
        0.5,
        0.15,
      );
      z += stone;
    }
  }
  if (arch) {
    const radius = width + 2.4;
    for (let i = 0; i < 9; i++) {
      const angle = (Math.PI * (i + 0.5)) / 9,
        key = i === 4;
      shape.block(
        TRIM,
        [-Math.cos(angle) * radius, key ? 2.9 : 1.9, height - 1 + Math.sin(angle) * radius * 0.62],
        [key ? 3 : 2.5, 2.4, key ? 4.2 : 3],
        0.5,
        0.15,
        [0, angle - Math.PI / 2, 0],
      );
    }
    shape.ball(PANE, [0, 0.3, height - 1], [width + 0.4, 0.7, width * 0.62], 0);
    bar([0, 1.3, height - 2], [0, 1.3, height + width * 0.58], 0.7);
  } else {
    const span = width + 3.4;
    for (let i = -2; i <= 2; i++) {
      const key = i === 0;
      shape.block(
        TRIM,
        [i * span * 0.4, key ? 3.1 : 2, height + (key ? 3.8 : 3.2)],
        [span * 0.2 - 0.2 + (key ? 0.5 : 0), 2.6, key ? 4.4 : 3.4],
        0.5,
        0.15,
        [0, i * 0.09, 0],
      );
    }
    if (hood) {
      shape.block(TRIM, [0, 3.6, height + 7.8], [width + 6, 3.8, 0.9], 0.4, 0.4);
      shape.block(TRIM, [0, 2.8, height + 6.9], [width + 5, 2.8, 0.7], 0.3, 0.3);
    }
  }
  shape.block(TRIM, [0, 3.2, -2.6], [width + 5.6, 3.6, 1.5], 0.5, 0.3);
  for (const side of [-1, 1]) shape.block(TRIM, [side * width * 0.8, 1.8, -5.6], [1.6, 2, 2], 0.7, 0.6);
  if (options.icicles) {
    icicles(shape, random, 5, -width - 4, width + 4, 6.2, -4, 8);
    icicles(shape, random, 4, -width, width, hood ? 6.6 : 3.6, height + (hood ? 7 : 0.6), 6);
  }
}

function shutter(shape: Shape, x: number, z: number, height: number, tilt = 0): void {
  const c = Math.cos(tilt),
    s = Math.sin(tilt),
    y = 2;
  const at = (across: number, up: number): Vec3 => [x + across * c + up * s, y + 0.7, z - across * s + up * c];
  shape.block(PAINTED, [x, y, z], [3.9, 0.6, height / 2], 0.25, 0.1, [0, tilt, 0]);
  for (const up of [-height / 2 + 1, 0, height / 2 - 1])
    shape.rod(PAINTED, at(-3.6, up), at(3.6, up), 0.75, 0.75, 0.1);
  for (const across of [-3.4, 3.4]) {
    shape.rod(PAINTED, at(across, -height / 2 + 0.8), at(across, height / 2 - 0.8), 0.7, 0.7, 0.1);
  }
}

function slats(shape: Shape): void {
  shape.detail = (x, _y, z, distance, material) =>
    material === PAINTED && Math.abs(x) > 12.5 ? distance + Math.sin(z * 2.9) * 0.22 : distance;
}
