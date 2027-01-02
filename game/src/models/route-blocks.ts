import { material } from "../core/materials.ts";
import type { Vec3 } from "../core/matrix.ts";
import type { Model, Part } from "../core/model-pack.ts";
import { seededRandom } from "../core/random.ts";
import { CELL, UNITS_PER_METRE as M } from "../core/units.ts";
import { ball, box, rock, rod } from "./parts.ts";

// Plain shapes for the first version of the route of the chapter. They show where things stand and how large they are.
// Finished pieces replace them one place at a time.

const CONCRETE = material("limestone", "#6c6b66"), DARK_CONCRETE = material("limestone", "#45454a"), TILE = material("ashlar", "#8a5a2c");
const STEEL = material("iron", "#5b5f66"), RUST = material("iron", "#5a4034"), SLEEPER = material("wood", "#3a2f27"), EDGE = material("flat", "#a39468");
const CAR = material("flat", "#7d8a92"), WINDOW = material("pane", "#1b2530"), BONE = material("limestone", "#9a927f"), HOLE = material("flat", "#0b0b0d");
const HOUSE = material("limestone", "#34363c");
const COLD = material("glow", "#dfe8ff", { glow: 1.8 }), WARM = material("glow", "#ffb45a", { glow: 2.4 });

const plain = (parts: Part[], more: Partial<Model> = {}): Model => ({ parts, pieces: [], lights: [], ...more });
/** A box in metres. `foot` is the middle of its lower face. */
const block = (foot: Vec3, size: Vec3, paint: Parameters<typeof box>[2]) => box(foot.map((value) => value * M) as unknown as Vec3, size.map((value) => value * M) as unknown as Vec3, paint);

/** Metres along x that one piece of wall, track or edge covers. */
export const SPAN = 5;

/** A wall along x that looks towards y. */
const wall = (stripe: boolean): Model => plain([
  block([SPAN / 2, 0, -0.2], [SPAN, 0.3, 3.9], stripe ? CONCRETE : DARK_CONCRETE),
  ...[0.2, SPAN / 2].map((x) => block([x, 0.2, -0.2], [0.35, 0.25, 4], DARK_CONCRETE)),
  ...(stripe ? [block([SPAN / 2, 0.17, 1.5], [SPAN, 0.08, 0.9], TILE)] : []),
]);

function niches(): Model {
  const parts = [block([SPAN / 2, 0, -0.2], [SPAN, 0.5, 3.4], BONE)];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 2; i++) parts.push(block([1.3 + i * 2.4, 0.24, 0.35 + row * 0.95], [1.9, 0.06, 0.6], HOLE));
  return plain(parts);
}

const track = (): Model => plain([
  ...[0.4, 1.25, 2.1, 2.9, 3.75, 4.6].map((x) => block([x, 0, -0.06], [0.24, 2.5, 0.16], SLEEPER)),
  ...[-0.72, 0.72].map((y) => block([SPAN / 2, y, 0.1], [SPAN, 0.09, 0.14], STEEL)),
]);

/** Rails that end in the air. */
const brokenTrack = (): Model => plain([
  ...[0.4, 1.25].map((x) => block([x, 0, -0.06], [0.24, 2.5, 0.16], SLEEPER)),
  rod([0, -0.72 * M, 0.17 * M], [2.6 * M, -0.8 * M, 0.5 * M], 2, 2, RUST), rod([0, 0.72 * M, 0.17 * M], [1.9 * M, 1 * M, 0.15 * M], 2, 2, RUST),
]);

/** A rail car of no real network. It covers 10 by 2 ground squares. */
function railCar(): Model {
  const long = 10 * CELL, wide = 2 * CELL, parts = [block([long / 2, wide / 2, 0.35], [long - 0.2, wide - 0.1, 2.3], CAR), block([long / 2, wide / 2, 0], [long - 1, wide - 0.6, 0.4], RUST)];
  for (let i = 0; i < 5; i++) for (const y of [0.04, wide - 0.04]) parts.push(block([1.7 + i * 2.3, y, 1.25], [1.5, 0.06, 0.8], WINDOW));
  return plain(parts, { footprint: [10, 2] });
}

function rubble(): Model {
  const random = seededRandom(91);
  return plain(Array.from({ length: 9 }, (_, i) => rock([(random() - 0.5) * 1.7 * M, (random() - 0.5) * 1.7 * M, -4], [(0.5 + random() * 0.5) * M, (0.4 + random() * 0.5) * M, (0.4 + random() * 0.7) * M], DARK_CONCRETE, [random() * 6, 0, random() * 0.5], i)));
}

/** A steel tower in the shape of a cross, with lamps along its edges. Metres: the real one is 31.4 m high, and its arms reach 11 m across. */
function crossTower(scale: number, paint: typeof COLD): Model {
  const parts: Part[] = [], beam = (from: Vec3, to: Vec3, thick: number) =>
    parts.push(rod(from.map((value) => value * scale * M) as unknown as Vec3, to.map((value) => value * scale * M) as unknown as Vec3, thick * scale * M, thick * scale * M, STEEL));
  const high = 31.4, arm = 5.5, half = (z: number) => (z < 20 ? 2.2 - (z / 20) * 1.1 : 1.1), levels = [0, 4, 8, 12, 16, 20, 23.6, 27.5, high];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const, at = (i: number, z: number): Vec3 => [corners[i % 4]![0] * half(z), corners[i % 4]![1] * half(z), z];
  levels.forEach((z, level) => corners.forEach((_, i) => {
    beam(at(i, z), at(i + 1, z), 0.07);
    const below = levels[level - 1];
    if (below !== undefined) {
      beam(at(i, below), at(i, z), 0.14);
      beam(at(i, below), at(i + 1, z), 0.06);
    }
    parts.push(ball(at(i, z).map((value) => value * scale * M) as unknown as Vec3, 0.2 * scale * M, paint));
  }));
  for (const side of [-1, 1]) for (const [y, z] of [[-1.1, 20], [1.1, 20], [-1.1, 23.6], [1.1, 23.6]] as const) {
    beam([side * 1.1, y, z], [side * arm, y, z], 0.12);
    beam([side * 1.1, y, z], [side * arm, y, z === 20 ? 23.6 : 20], 0.06);
    for (const x of [3.3, arm]) parts.push(ball([side * x * scale * M, y * scale * M, z * scale * M], 0.2 * scale * M, paint));
  }
  return plain(parts, { solids: corners.map(([x, y]) => [x * 2.2 * scale * M, y * 2.2 * scale * M, 0.5 * scale * M]) });
}

/** Small houses with lit windows, which look far away. */
function farHouses(seed: number): Model {
  const random = seededRandom(seed), parts: Part[] = [];
  for (let i = 0; i < 4; i++) {
    const wide = 1.6 + random() * 1.2, high = 1.4 + random() ** 2 * 4, x = (i - 1.5) * 3.1;
    parts.push(block([x, 0, -1], [wide, 2, high + 1], HOUSE));
    // The windows look towards the camera, which is always on the side of the highest x and y.
    for (let z = 0.3; z < high - 0.3; z += 0.55) for (const side of [-0.3, 0, 0.3]) if (random() < 0.7) parts.push(block([x + side * wide, 1.02, z], [0.2, 0.04, 0.28], WARM));
  }
  return plain(parts);
}

const lampOn = (high: number, paint: typeof COLD, kind: Model["lights"][number]["kind"]): Model =>
  plain([rod([0, 0, 0], [0, 0, high * M], 1.6, 1.2, STEEL), ball([0, 0, high * M], [7, 7, 3.4], paint)], { lights: [{ kind, at: [0, 0, high * M] }] });

/** Plain shapes that a scene can place by name. */
export const ROUTE_BLOCKS: Readonly<Record<string, Model>> = {
  "tunnel-wall": wall(false), "station-wall": wall(true), "niche-wall": niches(), "track": track(), "broken-track": brokenTrack(), "rail-car": railCar(),
  "rubble": rubble(), "platform-edge": plain([block([SPAN / 2, 0, 0], [SPAN, 0.4, 0.07], EDGE)]),
  "cross-tower": crossTower(1, COLD), "far-cross": crossTower(0.35, STEEL),
  ...Object.fromEntries([1, 2, 3].map((seed) => [`far-houses-${seed}`, farHouses(seed)])),
  "parapet": plain([block([SPAN / 2, 0, 0], [SPAN, 0.45, 0.95], CONCRETE)]),
  "column": plain([block([0, 0, 0], [0.55, 0.55, 3.3], CONCRETE)]),
  "work-lamp": lampOn(1.9, COLD, "work-lamp"), "low-candles": plain([-5, 0, 6].map((x, i) => rod([x, i * 3 - 3, 0], [x, i * 3 - 3, 5 + i * 2], 1.6, 1.4, WARM)), { lights: [{ kind: "candle", at: [0, 0, 12] }] }),
  "dark-lamp": plain([rod([0, 0, 0], [0, 0, 1.9 * M], 1.6, 1.2, STEEL), ball([0, 0, 1.9 * M], [7, 7, 3.4], STEEL)]),
};
