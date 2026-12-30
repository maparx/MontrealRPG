import { TAU } from "../core/numbers.ts";
import type { Random } from "../core/random.ts";
import { CARVED, DARK_STONE, ROSE_STONE } from "./palette.ts";
import type { PieceRecipe } from "./piece.ts";
import type { Shape } from "./sculpt.ts";

// Invented graves and the angel of the first look. The lettering is worn away on purpose: nobody real lies here. Every
// piece stands on z = 0 and looks along y.

const at = (x: number, y: number, z: number) => [x, y, z] as const;

export const GRAVE_PIECES: Readonly<Record<string, PieceRecipe>> = {
  "angel-pedestal": {
    step: 1, low: [-27, -27, -7], high: [27, 27, 52], seed: 41,
    build(shape, random) {
      shape.block(DARK_STONE, [0, 0, 1], [25, 25, 6], 1.1, 0.1);
      shape.block(CARVED, [0, 0, 10], [20, 20, 4], 1, 0.2);
      shape.block(CARVED, [0, 0, 15], [18, 18, 2], 1.4, 0.5);
      shape.block(CARVED, [0, 0, 30], [15.6, 15.6, 15], 0.7, 0.2);
      shape.block(CARVED, [0, 0, 45], [18, 18, 1.8], 0.9, 0.5);
      shape.block(CARVED, [0, 0, 48.4], [19.6, 19.6, 2], 0.8, 0.2);
      for (const turn of [0, Math.PI / 2]) panel(shape, turn, 15.6, 30, 11, 11);
      lettering(shape, random, 15.2, 35, 8, 4);
    },
  },
  angel: {
    step: 0.72, low: [-36, -19, -1], high: [36, 19, 83], seed: 42,
    build(shape, random) {
      robe(shape, random);
      upperBody(shape);
      head(shape);
      for (const side of [-1, 1]) wing(shape, random, side);
    },
  },
  // A tablet with a round top and a cross in a sunken ring.
  "headstone-1": {
    step: 0.85, low: [-18, -10, -6], high: [18, 10, 45], seed: 43,
    build(shape, random) {
      foot(shape, 15, 8, 5);
      shape.block(CARVED, [0, 0, 17], [11.4, 3.4, 13], 0.7, 0.2);
      disc(shape, CARVED, 0, 0, 30, 11.4, 3.4);
      ring(shape, CARVED, 0, 3.6, 30, 7.4, 1);
      cross(shape, CARVED, 0, 3.4, 30, 5, 1.2);
      lettering(shape, random, 3.3, 20, 8, 4);
    },
  },
  // Two stones side by side under one pointed gable, for a couple.
  "headstone-2": {
    step: 0.85, low: [-23, -11, -6], high: [23, 11, 44], seed: 44,
    build(shape, random) {
      foot(shape, 20, 9, 5);
      shape.block(DARK_STONE, [0, 0, 16], [15.6, 4, 12], 0.7, 0.2);
      for (const side of [-1, 1]) {
        shape.block(DARK_STONE, [side * 7.6, 0, 29.4], [10, 5, 2.6], 0.8, 0.3, [0, side * 0.42, 0]);
        shape.rod(DARK_STONE, [side * 14.4, 3.4, 5], [side * 14.4, 3.4, 25], 1.5, 1.4, 0.3);
        shape.block(DARK_STONE, [side * 6.6, 3.8, 15], [5.4, 0.9, 8], 0.5, 0.2);
      }
      for (let i = -3; i <= 3; i++) shape.block(DARK_STONE, [i * 4, 0, 26 + (3 - Math.abs(i)) * 1], [2.2, 3.6, 3.4], 0.2, 0.2);
      leaves(shape, random, DARK_STONE, 0, 4, 29, 3.4, 8);
    },
  },
  // Polished pink stone with shoulders and a wreath, as many stood here around 1900.
  "headstone-3": {
    step: 0.85, low: [-20, -10, -6], high: [20, 10, 54], seed: 45,
    build(shape, random) {
      foot(shape, 17, 8.6, 6);
      shape.block(ROSE_STONE, [0, 0, 22], [12.6, 4, 17], 0.6, 0.2);
      for (const side of [-1, 1]) {
        shape.block(ROSE_STONE, [side * 10, 0, 39], [3.6, 4.6, 2.2], 1.3, 0.4);
        shape.ball(ROSE_STONE, [side * 9.6, 0, 42.4], [2.4, 2.4, 2.4], 0.5);
      }
      shape.block(ROSE_STONE, [0, 0, 40], [6.4, 4, 5], 0.6, 0.6);
      disc(shape, ROSE_STONE, 0, 0, 44, 6.4, 4);
      leaves(shape, random, ROSE_STONE, 0, 4.2, 40, 5.4, 16);
      lettering(shape, random, 3.9, 30, 9, 5);
    },
  },
  "headstone-4": {
    step: 0.85, low: [-19, -13, -6], high: [19, 13, 72], seed: 46,
    build(shape, random) {
      steps(shape, CARVED);
      shape.block(CARVED, [0, 0, 42], [3.2, 2.8, 27], 0.7, 0.2);
      shape.block(CARVED, [0, 0, 55], [13.4, 2.8, 3.2], 0.7, 0.3);
      // The three free ends open like buds.
      for (const [x, z] of [[-13.4, 55], [13.4, 55], [0, 68]] as const) shape.ball(CARVED, [x, 0, z], [3.6, 3, 3.6], 0.8);
      leaves(shape, random, CARVED, 0, 2.8, 55, 5, 12);
    },
  },
  "headstone-5": {
    step: 0.85, low: [-20, -13, -6], high: [20, 13, 74], seed: 47,
    build(shape) {
      steps(shape, DARK_STONE);
      shape.block(DARK_STONE, [0, 0, 40], [4.4, 3.2, 26], 0.7, 0.2);
      shape.block(DARK_STONE, [0, 0, 55], [14, 3.2, 3.6], 0.7, 0.3);
      shape.block(DARK_STONE, [0, 0, 66], [3.8, 3.2, 5], 0.7, 0.3);
      ring(shape, DARK_STONE, 0, 0, 55, 9.4, 2.1);
      shape.ball(DARK_STONE, [0, 3, 55], 2.6, 0.5);
      // A plait runs up the shaft.
      for (const phase of [0, Math.PI]) {
        const points = Array.from({ length: 15 }, (_, i) => at(Math.sin(i * 0.9 + phase) * 2.2, 3.4, 18 + i * 2.2));
        shape.chain(DARK_STONE, points, points.map(() => 0.8), 0.2);
      }
    },
  },
  "headstone-6": {
    step: 0.95, low: [-17, -17, -6], high: [17, 17, 100], seed: 48,
    build(shape, random) {
      shape.block(DARK_STONE, [0, 0, 0], [15, 15, 5], 0.9, 0.1);
      shape.block(ROSE_STONE, [0, 0, 16], [10.6, 10.6, 12], 0.7, 0.2);
      shape.block(ROSE_STONE, [0, 0, 29], [12.4, 12.4, 1.8], 0.8, 0.4);
      // The needle narrows in steps too small to see.
      for (let i = 0; i < 9; i++) shape.block(ROSE_STONE, [0, 0, 34 + i * 6], [8 - i * 0.44, 8 - i * 0.44, 4], 0.4, 1.2);
      for (let i = 0; i < 4; i++) shape.block(ROSE_STONE, [0, 0, 86 + i * 2], [4 - i, 4 - i, 1.6], 0.3, 1);
      lettering(shape, random, 10.4, 22, 7, 4);
      leaves(shape, random, ROSE_STONE, 0, 7.6, 46, 4, 10);
    },
  },
};

function foot(shape: Shape, wide: number, deep: number, high: number): void {
  shape.block(DARK_STONE, [0, 0, high / 2 - 2.5], [wide, deep, high / 2 + 2.5], 1.2, 0.1);
}

function steps(shape: Shape, material: number): void {
  for (let i = 0; i < 3; i++) shape.block(material, [0, 0, i * 5], [16 - i * 3.6, 10.6 - i * 2.2, 5], 0.9, 0.1);
}

function disc(shape: Shape, material: number, x: number, y: number, z: number, size: number, deep: number): void {
  for (let i = 0; i < 10; i++) shape.block(material, [x, y, z], [size * 0.2, deep, size], 0.7, 0.1, [0, (i / 10) * Math.PI, 0]);
}

function ring(shape: Shape, material: number, x: number, y: number, z: number, size: number, thick: number): void {
  const points = Array.from({ length: 21 }, (_, i) => at(x + Math.cos((i / 20) * TAU) * size, y, z + Math.sin((i / 20) * TAU) * size));
  shape.chain(material, points, points.map(() => thick), 0.2);
}

function cross(shape: Shape, material: number, x: number, y: number, z: number, size: number, thick: number): void {
  shape.block(material, [x, y, z - size * 0.15], [thick, 1.2, size], 0.4, 0.2);
  shape.block(material, [x, y, z + size * 0.25], [size * 0.68, 1.2, thick], 0.4, 0.2);
}

/** A sunken field on all four sides of a block, two sides for each turn. */
function panel(shape: Shape, turn: number, out: number, z: number, wide: number, high: number): void {
  for (const side of [-1, 1]) {
    const c = Math.cos(turn), s = Math.sin(turn);
    shape.block(CARVED, [-s * out * side, c * out * side, z], [wide, 0.8, high], 0.4, 0.1, [turn, 0, 0], true);
  }
}

/** Rows of shallow marks that were letters once. */
function lettering(shape: Shape, random: Random, y: number, top: number, half: number, rows: number): void {
  for (let row = 0; row < rows; row++) {
    const wide = half * (row === 0 ? 0.95 : 0.5 + random() * 0.4), high = row === 0 ? 1.3 : 0.9;
    for (let x = -wide; x < wide - 1; x += 2.2 + random() * 0.8) {
      shape.block(CARVED, [x + 0.8, y + 0.5, top - row * 4], [0.8, 0.9, high], 0.2, 0.1, [0, 0, 0], true);
    }
  }
}

function leaves(shape: Shape, random: Random, material: number, x: number, y: number, z: number, size: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * TAU, lean = (i % 2 === 0 ? 1 : -1) * 0.6, from = at(x + Math.cos(angle) * size, y, z + Math.sin(angle) * size);
    shape.rod(material, from, [from[0] - Math.sin(angle + lean) * 2.8, y + 0.6 + random() * 0.5, from[2] + Math.cos(angle + lean) * 2.8], 1.3, 0.5, 0.4);
  }
}

function robe(shape: Shape, random: Random): void {
  shape.chain(CARVED, [[0, 0, 2], [0, -0.5, 20], [0, 0, 36], [0, 0.4, 46]], [12.4, 10.4, 8.6, 6.4], 2.4);
  // Heavy folds fall from the belt and spread on the pedestal.
  for (let i = 0; i < 15; i++) {
    const angle = (i / 15) * TAU + random() * 0.2, c = Math.cos(angle), s = Math.sin(angle), out = 13.2 + random() * 2.4;
    shape.chain(CARVED, [[c * 5.6, s * 5, 46], [c * 9.4, s * 8.8, 30], [c * 11.6, s * 11, 14], [c * out, s * out, 1.6]], [1, 1.7, 2.1, 2.5], 0.9);
  }
  ring3(shape, 6.4, 45.6, 1.2);
  shape.chain(CARVED, [[2, 6.6, 45], [3.4, 8.8, 36], [2.6, 10.4, 25]], [1.2, 1.1, 1.4], 0.3);
}

/** A cord around the waist. */
function ring3(shape: Shape, size: number, z: number, thick: number): void {
  const points = Array.from({ length: 15 }, (_, i) => at(Math.cos((i / 14) * TAU) * size, Math.sin((i / 14) * TAU) * size * 0.94, z));
  shape.chain(CARVED, points, points.map(() => thick), 0.3);
}

/** The arms meet in front of the chest, with wide sleeves that hang from the wrists. */
function upperBody(shape: Shape): void {
  shape.ball(CARVED, [0, 0.4, 53], [8.8, 6.2, 8.6], 2);
  for (const side of [-1, 1]) {
    shape.ball(CARVED, [side * 7.8, 0, 58.6], [4.6, 4.2, 4], 2);
    shape.chain(CARVED, [[side * 8.4, 0, 58], [side * 10.8, 2.6, 49.4], [side * 1.8, 9.8, 52.4]], [3.2, 3.1, 1.7], 1);
    shape.chain(CARVED, [[side * 9.6, 4, 48], [side * 6.4, 7.6, 48.4]], [2.8, 2.5], 1);
    for (let i = 0; i < 3; i++) shape.rod(CARVED, [side * (9.6 - i * 2), 4 + i * 1.6, 47], [side * (9.8 - i * 2.2), 4.6 + i * 1.6, 37 + i * 2], 2.2, 1, 0.7);
    shape.chain(CARVED, [[side * 0.9, 10.2, 52.6], [side * 0.8, 10.8, 56], [side * 0.5, 10.6, 60.4]], [1.5, 1.4, 0.7], 0.3);
    // Folds of the shawl over the shoulders.
    for (let i = 0; i < 3; i++) shape.chain(CARVED, [[side * (7.6 - i * 1.8), -2, 61 - i * 0.4], [side * (6 - i * 1.4), 5, 56 - i], [side * (1.8 - i * 0.4), 6.6, 49 - i]], [1.1, 1.2, 0.9], 0.6);
  }
}

/** The face is lifted to the sky, so that a camera above sees it. Hair falls back in waves on both sides. */
function head(shape: Shape): void {
  const lift = 0.62, c = Math.cos(lift), s = Math.sin(lift), middle = 69;
  /** Turns a point of a head that looks straight ahead. */
  const up = (x: number, y: number, z: number) => at(x, 2 + y * c - (z - middle) * s, middle + y * s + (z - middle) * c);
  shape.rod(CARVED, [0, 0.4, 58], [0, 2, 66], 3.2, 2.9, 1.4);
  shape.ball(CARVED, up(0, 0, 70.4), [5, 5, 5], 0.6);
  shape.ball(CARVED, up(0, 1.8, 68), [4, 4.2, 4.4], 1);
  shape.ball(CARVED, up(0, 4.2, 64.8), [1.9, 1.7, 1.6], 1.2);
  shape.rod(CARVED, up(0, 5.4, 70.6), up(0, 7, 67.8), 0.6, 0.95, 0.5);
  shape.rod(CARVED, up(-1.1, 5.7, 66.1), up(1.1, 5.7, 66.1), 0.5, 0.5, 0.3);
  for (const side of [-1, 1]) {
    shape.rod(CARVED, up(side * 0.8, 5.5, 71), up(side * 2.8, 4.5, 70.7), 0.4, 0.3, 0.5);
    shape.ball(CARVED, up(side * 1.8, 5, 69.4), [0.95, 0.75, 0.7], 0.2);
    // The hair parts in the middle and runs behind the ears to the shoulders.
    for (let i = 0; i < 5; i++) {
      const back = 2.2 - i * 1.7;
      shape.chain(CARVED, [up(side * 0.5, back + 0.6, 75), up(side * 4.2, back - 0.4, 72.6), up(side * 5, back - 2, 68), at(side * (5.6 + (i % 2)), -1.5 - i * 0.5, 61 - i * 0.6)], [1, 1.35, 1.5, 0.9], 0.35);
    }
  }
}

/** A half-open wing: a strong upper edge and three rows of feathers that hang from it. */
function wing(shape: Shape, random: Random, side: number): void {
  const edge = [[4, -5.4, 54], [9, -8.4, 66], [16, -10, 76], [23, -10, 77], [28.6, -9, 71]] as const;
  shape.chain(CARVED, edge.map(([x, y, z]) => at(side * x, y, z)), [2.6, 2.9, 2.9, 2.5, 1.6], 1);
  const along = (share: number) => {
    const place = share * (edge.length - 1), i = Math.min(edge.length - 2, Math.floor(place)), t = place - i;
    return edge[i]!.map((value, axis) => value + (edge[i + 1]![axis]! - value) * t) as [number, number, number];
  };
  for (const [count, long, thick, front] of [[14, 1, 1.75, 0], [12, 0.62, 1.6, 1.7], [10, 0.34, 1.5, 3.2]] as const) {
    for (let i = 0; i < count; i++) {
      const share = 0.12 + (i / (count - 1)) * 0.88, [x, y, z] = along(share);
      // Feathers near the body hang straight down, and the outer ones sweep outwards.
      const drop = (34 + 20 * Math.sin(share * Math.PI * 0.8)) * long + random() * 1.5, sweep = (share - 0.35) * 9 * long;
      shape.chain(CARVED, [[side * x, y + front, z - 1], [side * (x + sweep * 0.5), y + front + 0.8, z - drop * 0.55], [side * (x + sweep * 0.7), y + front + 0.2, z - drop]],
        [thick, thick * 1.25, thick * 0.95], 0.12);
    }
  }
}
