import { TAU } from "../core/numbers.ts";
import type { Random } from "../core/random.ts";
import { CARVED, DARK_STONE, DOOR_BRONZE, HOLLOW } from "./palette.ts";
import type { PieceRecipe } from "./piece.ts";
import type { Shape } from "./sculpt.ts";

// The stones of an invented family vault, as they were built around 1880. x runs along the wall, y points out of it, and
// z points up. `cemetery.ts` puts them together.

/** Sizes of the vault in model units: from side to side, from back to front, and the heights of its base and walls. */
export const VAULT = { wide: 271, deep: 226, base: 24, wall: 114, inset: 14, porch: 176 };
const FRONT = VAULT.wide - 2 * VAULT.inset, SIDE = VAULT.porch - 12, DOOR = { half: 21, high: 84 };
const HALF_ROOF = 141, RISE = 56, SLOPE = Math.atan(RISE / HALF_ROOF);

export const CEMETERY_PIECES: Readonly<Record<string, PieceRecipe>> = {
  "vault-base": {
    step: 1.5, low: [-3, -3, -9], high: [VAULT.wide + 3, VAULT.deep + 3, 26], seed: 1,
    build(shape, random) {
      const { wide, deep } = VAULT;
      // Three steps. Each is made of long slabs that have settled a little.
      for (const [step, back] of [0, 8, 16].entries()) {
        const top = [8, 16, 24][step]!, edge = step * 5, count = 4;
        for (let i = 0; i < count; i++) {
          const from = edge + ((wide - 2 * edge) * i) / count, half = (wide - 2 * edge) / count / 2;
          shape.block(DARK_STONE, [from + half, (deep - back) / 2 + edge / 2, top - 8 - random() * 0.5],
            [half - 0.35, (deep - back) / 2 - edge / 2, 8], 1.1, 0.1, [(random() - 0.5) * 0.004, 0, 0]);
        }
      }
    },
  },
  "vault-front": {
    step: 1, low: [-4, -7, -1], high: [FRONT + 4, 15, VAULT.wall + 2], seed: 21,
    build(shape, random) {
      const middle = FRONT / 2, gap = DOOR.half + 6;
      courses(shape, random, 0, middle - gap, VAULT.wall);
      courses(shape, random, middle + gap, FRONT, VAULT.wall);
      courses(shape, random, middle - gap, middle + gap, VAULT.wall, DOOR.high + 6);
      // The door stands in a frame with a heavy lintel on two brackets.
      for (const side of [-1, 1]) {
        shape.block(CARVED, [middle + side * (DOOR.half + 4), 3, DOOR.high / 2], [4, 5, DOOR.high / 2], 0.8, 0.2);
        shape.block(CARVED, [middle + side * (DOOR.half + 8), 5, DOOR.high + 2], [2.6, 5, 7], 1.4, 0.8);
      }
      shape.block(CARVED, [middle, 3, DOOR.high + 4], [DOOR.half + 9, 5.6, 4], 0.7, 0.2);
      shape.block(CARVED, [middle, 6, DOOR.high + 11], [DOOR.half + 14, 8, 2.4], 0.9, 0.3);
      for (let i = 0; i < 9; i++) shape.ball(CARVED, [middle - 20 + i * 5, 8.8, DOOR.high + 4], 1.5, 0.5);
    },
  },
  "vault-side": {
    step: 1.1, low: [-4, -7, -1], high: [SIDE + 4, 8, VAULT.wall + 2], seed: 22,
    build(shape, random) {
      courses(shape, random, 0, SIDE, VAULT.wall);
      // A sunken panel with a stone wreath breaks the long wall.
      const middle = SIDE / 2, z = 66;
      shape.block(CARVED, [middle, 3.6, z], [27, 2.4, 27], 0.8, 0.2);
      wreath(shape, random, middle, 6, z, 17);
    },
  },
  "vault-door": {
    step: 0.7, low: [-DOOR.half - 1, -5, -1], high: [DOOR.half + 1, 7, DOOR.high + 1], seed: 23,
    build(shape) {
      shape.block(HOLLOW, [0, -3, DOOR.high / 2], [DOOR.half, 1, DOOR.high / 2], 0.2, 0);
      for (const side of [-1, 1]) {
        const middle = side * 10.4;
        for (const [x, z, half, high] of [[middle, 2.6, 9.8, 2.6], [middle, 34, 9.8, 2], [middle, DOOR.high - 2.6, 9.8, 2.6]] as const) {
          shape.block(DOOR_BRONZE, [x, 0, z], [half, 1.8, high], 0.4, 0.3);
        }
        for (const x of [side * 1.7, side * 19]) shape.block(DOOR_BRONZE, [x, 0, DOOR.high / 2], [1.5, 1.8, DOOR.high / 2], 0.4, 0.3);
        shape.block(DOOR_BRONZE, [middle, -0.8, 18], [8, 1, 15], 0.3, 0.2);
        shape.block(DOOR_BRONZE, [middle, 0.4, 18], [5, 1, 11], 0.8, 0.4);
        // Bars above, with a ring at the middle of each.
        for (let i = -1; i <= 1; i++) shape.rod(DOOR_BRONZE, [middle + i * 4.4, 0, 35], [middle + i * 4.4, 0, DOOR.high - 4], 0.8);
        ring(shape, DOOR_BRONZE, middle, 0, 58, 6.2, 0.9);
        ring(shape, DOOR_BRONZE, side * 4.6, 2.8, 31, 2.8, 0.7);
        for (const z of [2.6, 34, DOOR.high - 2.6]) for (let i = -1; i <= 1; i++) shape.ball(DOOR_BRONZE, [middle + i * 6.4, 1.9, z], 1.1, 0.3);
      }
    },
  },
  "vault-column": {
    step: 0.9, low: [-14, -14, -1], high: [14, 14, VAULT.wall + 1], seed: 24,
    build(shape) {
      const top = VAULT.wall;
      shape.block(CARVED, [0, 0, 2.6], [12, 12, 2.8], 0.7, 0.2);
      shape.rod(CARVED, [0, 0, 6.4], [0, 0, 8], 9.6, 9.2, 0.8);
      shape.rod(CARVED, [0, 0, 8], [0, 0, 46], 8.4, 8.2, 1);
      shape.rod(CARVED, [0, 0, 46], [0, 0, top - 12], 8.2, 6.9, 0.2);
      shape.rod(CARVED, [0, 0, top - 14], [0, 0, top - 13], 7.6, 7.6, 0.5);
      shape.rod(CARVED, [0, 0, top - 9], [0, 0, top - 6], 7.4, 10.4, 0.8);
      shape.block(CARVED, [0, 0, top - 2.4], [12, 12, 2.6], 0.6, 0.2);
      shape.detail = (x, y, z, distance) =>
        z > 12 && z < top - 17 ? distance + Math.max(0, Math.cos(Math.atan2(y, x) * 16)) * 0.85 : distance;
    },
  },
  "vault-gable": {
    step: 1, low: [-146, -8, -1], high: [146, 40, 118], seed: 25,
    build(shape, random) {
      // Beam, frieze, a row of small blocks and the ledge above them.
      for (const side of [-1, 1]) shape.block(CARVED, [side * 67.2, 14, 5], [67, 17, 5], 0.7, 0.1);
      shape.block(CARVED, [0, 13.4, 14.6], [132, 15.6, 5.4], 0.6, 0.1);
      for (let x = -130; x <= 130; x += 8.67) shape.block(CARVED, [x, 30, 21.6], [2.7, 3.4, 2.2], 0.4, 0.1);
      shape.block(CARVED, [0, 14, 25.6], [139, 21.4, 2.2], 0.7, 0.2);
      shape.block(CARVED, [0, 14, 29], [HALF_ROOF, 23, 1.8], 0.9, 0.3);
      for (let i = -11; i <= 11; i++) {
        const high = RISE * (1 - Math.abs(i * 12) / HALF_ROOF);
        shape.block(DARK_STONE, [i * 12, 14, 29 + high / 2], [6.2, 16, high / 2], 0.1, 0);
      }
      for (const side of [-1, 1]) {
        shape.block(CARVED, [side * HALF_ROOF / 2, 13, 31 + RISE / 2], [76, 21, 2.6], 0.7, 0.2, [0, side * SLOPE, 0]);
        shape.block(CARVED, [side * HALF_ROOF / 2, 13, 35.4 + RISE / 2], [77, 23, 2.2], 0.9, 0.3, [0, side * SLOPE, 0]);
        // A curled leaf on each corner.
        for (let i = -2; i <= 2; i++) shape.rod(CARVED, [side * 137, 28, 33], [side * (137 + i * 3), 28, 48 - Math.abs(i) * 3.4], 2.6, 1.7, 0.6);
        shape.block(CARVED, [side * 137, 28, 33], [6, 6, 3], 0.6, 0.4);
      }
      wingedHourglass(shape, random);
      const foot = 37 + RISE;
      shape.block(CARVED, [0, 24, foot], [8, 8, 4], 0.7, 0.4);
      shape.block(CARVED, [0, 24, foot + 13], [2.6, 2.6, 13], 0.7, 0.3);
      shape.block(CARVED, [0, 24, foot + 17], [8.4, 2.6, 2.6], 0.7, 0.3);
    },
  },
  "vault-roof": {
    step: 1.6, low: [-147, -4, -2], high: [147, 178, RISE + 12], seed: 26,
    build(shape, random) {
      // Heavy slabs overlap like shingles, so rain runs off. Some have slipped a little.
      const courses = 5, long = 176, across = 4;
      for (const side of [-1, 1]) for (let row = 0; row < courses; row++) for (let column = 0; column < across; column++) {
        const share = (row + 0.5) / courses, size = long / across, slip = (random() - 0.5) * 1.2;
        shape.block(DARK_STONE, [side * share * HALF_ROOF, (column + 0.5) * size, RISE * (1 - share) + 1 + slip * 0.3],
          [HALF_ROOF / courses / 2 + 4, size / 2 - 0.4, 2.6], 1, 0.1, [(random() - 0.5) * 0.02, side * (SLOPE + 0.05), 0]);
      }
      for (let i = 0; i < 6; i++) shape.block(CARVED, [0, (i + 0.5) * (long / 6), RISE + 3], [7, long / 12 - 0.4, 4], 2.4, 0.3);
    },
  },
  "vault-urn": {
    step: 0.8, low: [-12, -12, -1], high: [12, 12, 56], seed: 27,
    build(shape, random) {
      shape.block(CARVED, [0, 0, 9], [9, 9, 9], 0.8, 0.2);
      shape.block(CARVED, [0, 0, 18.6], [10.4, 10.4, 1.5], 0.6, 0.3);
      shape.rod(CARVED, [0, 0, 21], [0, 0, 26], 5.4, 2.6, 0.8);
      shape.ball(CARVED, [0, 0, 36], [9, 9, 9.6], 1.4);
      shape.rod(CARVED, [0, 0, 43], [0, 0, 47], 5.4, 7, 0.8);
      shape.ball(CARVED, [0, 0, 49], [6, 6, 3.4], 0.6);
      shape.ball(CARVED, [0, 0, 53], 1.8, 0.6);
      // A cloth lies over one shoulder, as on many graves of the time.
      for (let i = 0; i < 6; i++) {
        const angle = 0.2 + i * 0.32, r = 9.4;
        shape.chain(CARVED, [[Math.cos(angle) * 4, Math.sin(angle) * 4, 50], [Math.cos(angle) * r, Math.sin(angle) * r, 40],
          [Math.cos(angle) * r, Math.sin(angle) * r, 27 - random() * 5]], [1.8, 1.9, 1.3], 1);
      }
    },
  },
};

/** Courses of cut blocks between two points along the wall, from a height up to the top. */
function courses(shape: Shape, random: Random, from: number, to: number, top: number, bottom = 0): void {
  const rows = 7, high = VAULT.wall / rows;
  for (let row = 0; row < rows; row++) {
    const low = Math.max(bottom, row * high), up = Math.min(top, (row + 1) * high);
    if (up - low < 2) continue;
    const count = Math.max(1, Math.round((to - from) / 40)), size = (to - from) / count, shift = row % 2 === 0 ? 0 : size / 2;
    for (let i = 0; i <= count; i++) {
      const a = Math.max(from, from + i * size - shift), b = Math.min(to, from + (i + 1) * size - shift);
      if (b - a < 2) continue;
      // The lowest course stands out as a foot.
      const out = (row === 0 ? 2.4 : 0) + random() * 0.7;
      shape.block(CARVED, [(a + b) / 2, -1.5 + out / 2, (low + up) / 2], [(b - a) / 2 - 0.25, 4 + out / 2, (up - low) / 2 - 0.25], 1.1, 0.05);
    }
  }
}

function ring(shape: Shape, material: number, x: number, y: number, z: number, size: number, thick: number): void {
  const points = Array.from({ length: 13 }, (_, i) => [x + Math.cos((i / 12) * TAU) * size, y, z + Math.sin((i / 12) * TAU) * size] as const);
  shape.chain(material, points, points.map(() => thick), 0.2);
}

function wreath(shape: Shape, random: Random, x: number, y: number, z: number, size: number): void {
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * TAU, lean = (i % 2 === 0 ? 1 : -1) * 0.5, r = size + (i % 2 === 0 ? 1.8 : -1.8);
    const at = [x + Math.cos(angle) * r, y + random() * 0.6, z + Math.sin(angle) * r] as const;
    shape.rod(CARVED, at, [at[0] - Math.sin(angle + lean) * 5, at[1] + 1, at[2] + Math.cos(angle + lean) * 5], 1.9, 0.7, 0.5);
  }
}

/** The sign of this vault: time that flies. It has to be recognized in both worlds, so it is large and simple. */
function wingedHourglass(shape: Shape, random: Random): void {
  const y = 32, foot = 32, high = 33, neck = foot + high / 2;
  for (const z of [foot + 1, foot + high]) shape.block(CARVED, [0, y, z], [11, 5, 1.8], 0.7, 0.3);
  shape.rod(CARVED, [0, y, foot + 4], [0, y, neck], 7.6, 1.6, 0.6);
  shape.rod(CARVED, [0, y, neck], [0, y, foot + high - 3], 1.6, 7.6, 0.6);
  for (const side of [-1, 1]) {
    shape.rod(CARVED, [side * 9.4, y + 1, foot], [side * 9.4, y + 1, foot + high], 1.2, 1.2, 0.3);
    // Long feathers reach outwards and shorter ones lie over them.
    for (let i = 0; i < 7; i++) {
      const long = 78 - i * 8.6, tip = 44 - i * 1.8 + random(), lift = 52 - i * 2.6;
      shape.chain(CARVED, [[side * 10, y, 51 - i * 2], [side * long * 0.45, y + 1, lift], [side * long, y, tip]], [3.2, 2.9, 1.2], 0.3);
    }
    for (let i = 0; i < 5; i++) {
      const long = 40 - i * 5;
      shape.chain(CARVED, [[side * 10, y + 2.6, 51 - i * 2.4], [side * long, y + 2.6, 50 - i * 3.2]], [2.6, 1.5], 0.3);
    }
  }
}
