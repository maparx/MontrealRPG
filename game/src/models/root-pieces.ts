import type { Vec3 } from "../core/matrix.ts";
import { TAU } from "../core/numbers.ts";
import type { Random } from "../core/random.ts";
import { UNITS_PER_METRE as M } from "../core/units.ts";
import { noise } from "./noise.ts";
import { ASH, ROOT } from "./palette.ts";
import type { PieceRecipe } from "./piece.ts";
import type { Shape } from "./sculpt.ts";

// The roots of L'Envers. They are thick where they leave the ground and thin where they meet, so that they frame the
// path without hiding the hero.

/** Half the width of an arch, in metres. */
export const ARCH_HALF = 4.5;

const arch = (seed: number): PieceRecipe => ({
  step: 1.7, low: [-(ARCH_HALF + 2.6) * M, -2.6 * M, -0.35 * M], high: [(ARCH_HALF + 2.6) * M, 2.6 * M, 5.6 * M], seed,
  snow: { depth: 2.2, seed, material: ASH },
  build(shape, random) {
    shape.blend = 2.4;
    for (const side of [-1, 1]) for (let strand = 0; strand < 6; strand++) {
      const high = 3.5 + random() * 1.5, thick = strand < 2 ? 0.3 + random() * 0.08 : 0.11 + random() * 0.09;
      // The fingers of both sides pass each other in the middle.
      const past = 0.1 + random() * 1.1, twist = random() * TAU, foot = (random() - 0.5) * 1.7, count = 15;
      const points = Array.from({ length: count }, (_, i): Vec3 => {
        const share = i / (count - 1), rise = Math.sin(share * Math.PI * 0.56) ** 0.75;
        const wind = 0.16 + 0.3 * share, turn = twist + share * 8;
        return [
          side * (ARCH_HALF - share ** 1.7 * (ARCH_HALF + past) + Math.cos(turn) * wind * 0.7) * M,
          (foot * (1 - share * 0.75) + Math.sin(turn) * wind) * M,
          (rise * high - 0.3 - share ** 5 * 0.3) * M,
        ];
      });
      shape.chain(ROOT, points, points.map((_, i) => Math.max(0.04, thick * (1.25 - 1.18 * (i / (count - 1)) ** 0.8)) * M), 2.4);
      // Thin hairs hang from the upper half.
      for (let i = 7; i < count - 1; i++) if (random() < 0.3) hair(shape, random, points[i]!, (0.3 + random() ** 2 * 1.1) * M);
    }
    for (const side of [-1, 1]) for (let i = 0; i < 6; i++) crawl(shape, random, [side * ARCH_HALF * M, 0, 0.12 * M], (i / 6) * TAU + random() * 0.6, 1.2 + random() * 1, 0.2);
    shape.detail = ridges;
  },
});

/** Roots that creep over the ground from one point. */
const sprawl = (seed: number): PieceRecipe => ({
  step: 1.5, low: [-2.5 * M, -2.5 * M, -0.4 * M], high: [2.5 * M, 2.5 * M, 0.9 * M], seed,
  snow: { depth: 1.8, seed, material: ASH },
  build(shape, random) {
    shape.blend = 2;
    for (let i = 0; i < 5; i++) crawl(shape, random, [0, 0, 0.05 * M], (i / 5) * TAU + random() * 0.9, 1.3 + random() * 0.9, 0.14 + random() * 0.05);
    shape.detail = ridges;
  },
});

/** A piece of a hedge that nobody can push through. Its roots leave the ground, tangle and dive back in. */
const hedge = (seed: number): PieceRecipe => ({
  step: 1.7, low: [-1.6 * M, -0.9 * M, -0.5 * M], high: [1.6 * M, 0.9 * M, 2.5 * M], seed,
  snow: { depth: 2, seed, material: ASH },
  build(shape, random) {
    shape.blend = 2.2;
    for (let strand = 0; strand < 9; strand++) {
      const from = (random() - 0.5) * 1.8, to = from + (random() < 0.5 ? -1 : 1) * (0.5 + random() * 0.9), high = 0.9 + random() * 1.25;
      const thick = strand < 4 ? 0.15 + random() * 0.06 : 0.07 + random() * 0.05, deep = (random() - 0.5) * 0.7, twist = random() * TAU;
      const points = Array.from({ length: 11 }, (_, i): Vec3 => {
        const share = i / 10, turn = twist + share * 7;
        return [
          Math.min(Math.max(from + (to - from) * share + Math.cos(turn) * 0.16, -1.35), 1.35) * M,
          (deep * (1 - share * 0.6) + Math.sin(turn) * 0.16) * M, (Math.sin(share * Math.PI) ** 0.8 * high - 0.25) * M,
        ];
      });
      shape.chain(ROOT, points, points.map((_, i) => thick * (1.15 - 0.5 * (i / 10)) * M), 2.2);
    }
    for (let i = 0; i < 4; i++) crawl(shape, random, [(random() - 0.5) * 1.6 * M, 0, 0.1 * M], (i % 2 ? 1 : -1) * (Math.PI / 2) + random() - 0.5, 0.8, 0.13);
    shape.detail = ridges;
  },
});

export const ROOT_PIECES: Readonly<Record<string, PieceRecipe>> = {
  "root-arch-1": arch(61), "root-arch-2": arch(62), "root-arch-3": arch(63), "root-sprawl-1": sprawl(71), "root-sprawl-2": sprawl(72),
  "root-hedge-1": hedge(91), "root-hedge-2": hedge(92), "root-hedge-3": hedge(93),
};

/** Bark only ever adds to a root, because taking away would cut the thin ends into pieces. */
const ridges = (x: number, y: number, z: number, distance: number) =>
  distance - noise(x * 0.3, y * 0.3, z * 0.12) * 1.5 - noise(x * 0.8, y * 0.8, z * 0.3) * 0.6;

function hair(shape: Shape, random: Random, [x, y, z]: Vec3, long: number): void {
  const bend = () => (random() - 0.5) * 0.6 * long;
  shape.chain(ROOT, [[x, y, z], [x + bend(), y + bend(), z - long * 0.5], [x + bend(), y + bend(), z - long]], [1.3, 0.9, 0.6], 0.8);
}

/** One root that dips in and out of the ground. Its length and thickness are in metres. */
function crawl(shape: Shape, random: Random, [x, y, z]: Vec3, angle: number, long: number, thick: number): void {
  const points: Vec3[] = [], twist = random() * TAU;
  for (let i = 0; i <= 7; i++) {
    const share = i / 7, turn = angle + Math.sin(share * 5 + twist) * 0.35, out = share * long * M;
    points.push([x + Math.cos(turn) * out, y + Math.sin(turn) * out, z * (1 - share) + (Math.sin(share * 9 + twist) * 0.05 - share * 0.09) * M]);
  }
  shape.chain(ROOT, points, points.map((_, i) => thick * (1 - 0.75 * (i / 7)) * M), 2.2);
}
