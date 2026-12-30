import { material } from "../core/materials.ts";
import type { Vec3 } from "../core/matrix.ts";
import type { Model, Part } from "../core/model-pack.ts";
import { TAU } from "../core/numbers.ts";
import { seededRandom } from "../core/random.ts";
import { CELL, UNITS_PER_METRE as M } from "../core/units.ts";
import { oratory } from "./oratory.ts";
import { ball, box, rod, rods } from "./parts.ts";

// Plain shapes for the first look of L'Envers. They have the size and place of the real things, so that light, fog and
// speed can be judged before any detail is made.

const GREY = material("stone", "#74767a"), PALE = material("stone", "#8d8e8c"), DARK = material("stone", "#515459");
const DOOR = material("iron", "#2f3436"), ROOT = material("bark", "#2e2521");

/** Ground squares that the mausoleum covers. Its door is on the side with the highest y. */
const MAUSOLEUM = [6, 5] as const;

export function buildCemetery(): Record<string, Model> {
  const models: Record<string, Model> = { mausoleum: mausoleum(), angel: angel(), oratory: oratory() };
  for (let i = 1; i <= 6; i++) models[`headstone-${i}`] = plain(headstone(i));
  for (let i = 1; i <= 3; i++) models[`root-arch-${i}`] = rootArch(i);
  return models;
}

const plain = (parts: Part[]): Model => ({ parts, pieces: [], lights: [] });

function mausoleum(): Model {
  const [wide, deep] = MAUSOLEUM.map((squares) => squares * CELL * M) as [number, number], middle = wide / 2;
  const wall = 3.4 * M, front = deep - 0.9 * M, base = 0.35 * M;
  const parts = [
    box([middle, deep / 2, 0], [wide - 4, deep - 4, base], DARK),
    box([middle, (front + 0.3 * M) / 2, base], [wide - 0.8 * M, front - 0.3 * M, wall], GREY),
    box([middle, deep / 2, base + wall], [wide - 0.3 * M, deep - 0.3 * M, 0.35 * M], PALE),
    box([middle, front, base], [1.3 * M, 0.12 * M, 2.4 * M], DOOR),
  ];
  // Three steps of stone stand for the gable.
  for (let i = 0; i < 3; i++) {
    parts.push(box([middle, deep / 2, base + wall + (0.35 + i * 0.4) * M], [wide * (0.8 - i * 0.24), deep - 0.6 * M, 0.42 * M], PALE));
  }
  for (const x of [0.9, 2.3, 5.2, 6.6]) {
    parts.push(rod([x * M, deep - 0.5 * M, base], [x * M, deep - 0.5 * M, base + wall], 0.22 * M, 0.19 * M, PALE));
  }
  return { ...plain(parts), footprint: MAUSOLEUM };
}

/** A standing figure with folded wings on a pedestal, 3.7 m high. It looks along y. */
function angel(): Model {
  const at = (x: number, y: number, z: number): Vec3 => [x * M, y * M, z * M];
  const parts = [
    box(at(0, 0, 0), at(1.3, 1.3, 0.3), DARK), box(at(0, 0, 0.3), at(0.95, 0.95, 1.1), GREY),
    rod(at(0, 0, 1.4), at(0, 0.03, 2.75), 0.36 * M, 0.2 * M, PALE), ball(at(0, 0.1, 3.18), 0.15 * M, PALE),
  ];
  for (const side of [-1, 1]) {
    parts.push(rod(at(side * 0.24, 0.02, 2.75), at(side * 0.12, 0.34, 2.35), 0.08 * M, 0.06 * M, PALE));
    parts.push(box(at(side * 0.36, -0.24, 1.85), at(0.42, 0.1, 1.75), PALE, [side * 0.35, 0, side * 0.12]));
  }
  return plain(parts);
}

function headstone(kind: number): Part[] {
  const random = seededRandom(kind * 77), lean = (random() - 0.5) * 0.12, tall = (0.7 + random() * 0.5) * M, wide = (0.55 + random() * 0.25) * M;
  const foot = box([0, 0, 0], [wide + 0.25 * M, 0.45 * M, 0.16 * M], DARK), stone = kind % 2 === 0 ? GREY : PALE;
  if (kind <= 3) return [foot, box([0, 0, 0.12 * M], [wide, 0.17 * M, tall], stone, [0, 0, lean])];
  if (kind <= 5) {
    const high = tall * 1.5, arm = 0.14 * M;
    return [foot, box([0, 0, 0.12 * M], [arm, arm, high], stone), box([0, 0, high * 0.68], [0.62 * M, arm, arm], stone)];
  }
  return [foot, rod([0, 0, 0.1 * M], [0, 0, 2.3 * M], 0.24 * M, 0.1 * M, stone)];
}

/** Thick roots that rise beside the path and meet above it. They span 9 m along x. */
function rootArch(seed: number): Model {
  const random = seededRandom(seed * 19), half = 4.5, parts: Part[] = [];
  for (let strand = 0; strand < 4; strand++) {
    const high = 3.1 + random() * 1.3, shift = (random() - 0.5) * 1.6, twist = random() * TAU, thick = 0.13 + random() * 0.15;
    const points = Array.from({ length: 10 }, (_, i): Vec3 => {
      const share = i / 9, angle = share * Math.PI, wave = Math.sin(share * 7 + twist) * 0.35;
      return [-Math.cos(angle) * half * M, (shift + wave) * M, (Math.sin(angle) ** 0.7 * high - 0.3 + wave * 0.3) * M];
    });
    parts.push(...rods(points, points.map((_, i) => thick * (1.7 - Math.sin((i / 9) * Math.PI)) * M), ROOT));
  }
  return { ...plain(parts), solids: [[-half * M, 0, 0.9 * M], [half * M, 0, 0.9 * M]] };
}
