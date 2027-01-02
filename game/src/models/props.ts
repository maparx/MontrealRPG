import { type Material, material } from "../core/materials.ts";
import type { Vec3 } from "../core/matrix.ts";
import type { Model, Part, Piece } from "../core/model-pack.ts";
import { TAU } from "../core/numbers.ts";
import { CELL, UNITS_PER_METRE } from "../core/units.ts";
import { type Random, pick, seededRandom } from "../core/random.ts";
import type { Season } from "./season.ts";
import { buildCemetery } from "./cemetery.ts";
import { ROUTE_BLOCKS } from "./route-blocks.ts";
import { ball, blade, box, rock, rod } from "./parts.ts";

const STRAW = ["#85784f", "#94845a", "#6a5f3c", "#726a49", "#5d6040"].map((hex) => material("flat", hex));
const GRASS = ["#46582e", "#525f36", "#394c29", "#625f38", "#415430"].map((hex) => material("flat", hex));
const LEAVES = ["#35492a", "#3f5230", "#2d4127", "#4a5a35", "#3d4a27"].map((hex) => material("flat", hex));
const FADED = ["#7a4a24", "#8a5723", "#5e3820", "#956c30", "#6a3524"].map((hex) => material("flat", hex));
const LOOSE_STONE = material("stone", "#5a5b5a", { snow: 0.35 });
const PLANK = material("wood", "#4c3d2d", { snow: 0.05 });
const FALLEN_SNOW = material("snow", "#9ca2a5");
const FLAME = material("glow", "#ffb040", { glow: 2.6 });
const EMBERS = ["#ff5a18", "#ff8a2a", "#c23a10"].map((hex) => material("glow", hex, { glow: 1.6 }));
const CHARCOAL = material("stone", "#1c1a19");
const IRON = material("iron", "#3a3d40");
const STEP_STONE = material("stone", "#6d6f71", { snow: 0.55 });
const GREY_BOARDS = ["#57524a", "#4f4a42", "#5f5a50"].map((hex) => material("wood", hex, { snow: 0.15 }));
const BOARD_TOP = material("wood", "#4b473f", { snow: 1.2 });
const TARRED_ROOF = material("slate", "#33363a", { snow: 1.3 });
const GLASS = material("glass", "#6f8a86");
const WALL: Vec3 = [0.2, 0.198, 0.195], PAINT: Vec3 = [0.05, 0.06, 0.055];

/** Small models that a scene can place by name. */
export function buildProps(season: Season = "winter"): Record<string, Model> {
  const models: Record<string, Model> = {
    "street-lamp": {
      ...single("lamp-post"),
      parts: [ball([0, 0, 122], [4.4, 4.4, 6.4], FLAME), ball([0, 0, 1], [15, 14, 4], FALLEN_SNOW)],
      lights: [{ kind: "lamp", at: [0, 0, 122.4] }],
    },
  };
  models["fire-basket"] = fireBasket();
  models["glass-pavilion"] = glassPavilion();
  models["stone-stairs"] = stoneStairs();
  models["shed"] = shed();
  models["yard-fence"] = yardFence();
  for (const mesh of ["barrel", "crate", "bollard", "bench", "tree"]) models[mesh] = single(mesh);
  models["bare-tree"] = single("tree");
  models["dead-lamp"] = single("lamp-post");
  Object.assign(models, buildCemetery(), ROUTE_BLOCKS);
  if (season === "summer") models["tree"] = inLeaf(models["tree"]!, LEAVES, 84);
  if (season === "autumn") models["tree"] = inLeaf(models["tree"]!, FADED, 30, true);
  const blades = season === "summer" ? GRASS : STRAW;
  for (let i = 1; i <= 6; i++) {
    const random = seededRandom(i * 101);
    models[`tall-straw-${i}`] = { parts: straw(random, blades, 9 + Math.floor(random() * 13), 24), pieces: [], lights: [] };
    models[`short-straw-${i}`] = { parts: straw(random, blades, 9 + Math.floor(random() * 13), 14), pieces: [], lights: [] };
    models[`stones-${i}`] = { parts: stones(random, 4, 11), pieces: [], lights: [] };
    models[`pebbles-${i}`] = { parts: stones(random, 2.5, 4), pieces: [], lights: [] };
    models[`plank-${i}`] = {
      parts: [box([0, 0, 0.4], [22 + random() * 30, 5 + random() * 3, 1.8], PLANK, [0, 0, random() * 0.1])],
      pieces: [],
      lights: [],
    };
  }
  return models;
}

function single(mesh: string): Model {
  const piece: Piece = {
    mesh, at: [0, 0, 0], turn: 0, scale: 1, wall: WALL, paint: PAINT, seed: 0, lit: false, shadow: true,
  };
  return { parts: [], pieces: [piece], lights: [] };
}

/** Leaves in clumps around the branches. They sway in the wind. The last leaves of autumn are small, pointed and loose. */
function inLeaf(tree: Model, colours: readonly Material[], clumps: number, isLast = false): Model {
  const random = seededRandom(23), perClump = isLast ? 20 : 15, middle: Vec3 = [3, -2, 112], reach: Vec3 = [60, 60, 48];
  const inBall = (): Vec3 => {
    const angle = random() * TAU, height = random() * 2 - 1, across = Math.sqrt(1 - height * height);
    return [Math.cos(angle) * across, Math.sin(angle) * across, height];
  };
  const parts: Part[] = [];
  for (let i = 0; i < clumps; i++) {
    const out = inBall(), distance = 0.45 + 0.55 * Math.sqrt(random());
    const clump = middle.map((value, axis) => value + out[axis]! * reach[axis]! * distance);
    for (let j = 0; j < perClump; j++) {
      const offset = inBall(), [x, y, z] = clump.map((value, axis) => value + offset[axis]! * 14 * random()) as unknown as Vec3;
      const facing = random() * TAU, half = 1.8 + random() * 1.6, length = 5 + random() * 4.5, droop = (random() - 0.65) * length;
      const dx = Math.cos(facing) * half, dy = Math.sin(facing) * half, ex = -Math.sin(facing) * length, ey = Math.cos(facing) * length;
      if (isLast) {
        const w = 1.1 + random() * 0.8, long = 1.5 + random() * 1.1, tilt = (random() - 0.5) * w * 1.6, c = Math.cos(facing), s = Math.sin(facing);
        parts.push(blade([[x, y, z], [x + c * w - s * long, y + s * w + c * long, z - long * 0.4 + tilt],
          [x - s * long * 2.2, y + c * long * 2.2, z - long * 1.3], [x - c * w - s * long, y - s * w + c * long, z - long * 0.4 - tilt]], pick(random, colours), random() * 40));
        continue;
      }
      parts.push(blade(
        [[x - dx, y - dy, z], [x + dx, y + dy, z], [x + dx * 0.4 + ex, y + dy * 0.4 + ey, z + droop], [x - dx * 0.4 + ex, y - dy * 0.4 + ey, z + droop]],
        pick(random, colours), random() * 40,
      ));
    }
  }
  return { ...tree, parts: [...tree.parts, ...parts], crown: { radius: 48, low: 64, high: 160 } };
}

/** Eight glass walls and a pointed glass roof on an iron frame, with a lamp inside. */
function glassPavilion(): Model {
  const sides = 8, radius = 1.3 * UNITS_PER_METRE, base = 14, eaves = 2.1 * UNITS_PER_METRE, top = 2.9 * UNITS_PER_METRE;
  const corner = (i: number, z: number, size = radius): Vec3 =>
    [Math.cos(((i + 0.5) / sides) * TAU) * size, Math.sin(((i + 0.5) / sides) * TAU) * size, z];
  const peak: Vec3 = [0, 0, top], tip = 6;
  const parts: Part[] = [ball([0, 0, top + 3], 4, IRON), rod([0, 0, 0], [0, 0, 46], 2, 1.4, IRON), ball([0, 0, 50], [5, 5, 6], FLAME)];
  for (let i = 0; i < sides; i++) {
    const middle = corner(i + 0.5, 0, radius * Math.cos(Math.PI / sides)), length = 2 * radius * Math.sin(Math.PI / sides);
    parts.push(box(middle, [7, length + 5, base], STEP_STONE, [((i + 1) / sides) * TAU, 0, 0]));
    parts.push(rod(corner(i, base), corner(i, eaves), 1.4, 1.4, IRON), rod(corner(i, eaves), peak, 1.1, 1.1, IRON));
    for (const z of [base + 1, (base + eaves) / 2, eaves]) parts.push(rod(corner(i, z), corner(i + 1, z), 1, 1, IRON));
    parts.push(blade([corner(i, base), corner(i + 1, base), corner(i + 1, eaves), corner(i, eaves)], GLASS, i));
    parts.push(blade([corner(i, eaves), corner(i + 1, eaves), corner(i + 1, top, tip), corner(i, top, tip)], GLASS, i + sides));
  }
  return { parts, pieces: [], lights: [{ kind: "lamp", at: [0, 0, 50] }] };
}

/** Stairs that climb 2.5 m over 5 m along y, between two low walls. The land under them rises evenly. */
function stoneStairs(): Model {
  const count = 16, width = 2.5 * UNITS_PER_METRE, length = 5 * UNITS_PER_METRE, height = 2.5 * UNITS_PER_METRE;
  const tread = length / count, rise = height / count, foot = 14, wall = 10;
  const parts = Array.from({ length: count }, (_, i) =>
    box([0, (i + 0.5) * tread, (i + 1) * rise - foot], [width - wall, tread + 1, foot], STEP_STONE));
  for (const side of [-1, 1]) {
    const size: Vec3 = [wall, Math.hypot(length, height) + 8, 30];
    parts.push(box([side * (width - wall) / 2, length / 2, height / 2 - 10], size, STEP_STONE, [0, 0, Math.atan2(height, length)]));
  }
  return { parts, pieces: [], lights: [] };
}

/** A wooden shed at the end of a yard. It covers 3 by 3 ground squares. */
function shed(): Model {
  const random = seededRandom(31), side = 3 * CELL * UNITS_PER_METRE, low = 84, high = 100, board = 9;
  const parts: Part[] = [box([side / 2, side / 2, 0], [side - 8, side - 8, low - 2], BOARD_TOP)];
  const count = Math.round((side - 4) / board), width = (side - 4) / count;
  for (let i = 0; i < count; i++) for (const [across, turn] of [[3, 0], [side - 3, 0], [3, 1], [side - 3, 1]] as const) {
    const along = 2 + (i + 0.5) * width, height = low + (turn === 0 ? (across > side / 2 ? high - low : 0) : ((high - low) * along) / side);
    const at: Vec3 = turn === 0 ? [along, across, 0] : [across, along, 0];
    parts.push(box(at, turn === 0 ? [width - 0.8, 3, height] : [3, width - 0.8, height], pick(random, GREY_BOARDS)));
  }
  parts.push(box([side / 2, side / 2, (low + high) / 2], [side + 10, Math.hypot(side, high - low) + 12, 5], TARRED_ROOF, [0, 0, Math.atan2(high - low, side)]));
  return { parts, pieces: [], lights: [], footprint: [3, 3] };
}

/** Upright boards along y, 2.5 m long and as high as a person. */
function yardFence(): Model {
  const random = seededRandom(17), length = 2 * CELL * UNITS_PER_METRE, count = 11, step = length / count;
  const parts: Part[] = [22, 44].map((z) => box([-2.4, 0, z], [2, length, 4], BOARD_TOP));
  for (let i = 0; i < count; i++) {
    const height = 54 + random() * 5, lean = (random() - 0.5) * 0.05;
    parts.push(box([0, (i + 0.5) * step - length / 2, 0], [2, step - 0.9, height], pick(random, GREY_BOARDS), [0, 0, lean]));
  }
  // Round obstacles that a body cannot slip between.
  const solids = [-3, -1, 1, 3].map((part): Vec3 => [0, (part / 8) * length, 6]);
  return { parts, pieces: [], lights: [], solids };
}

/** An iron basket of burning coals on three legs. */
function fireBasket(): Model {
  const random = seededRandom(7), bars = 12, height = 33, rim = 12.5, floor = 9;
  const around = (count: number, i: number, radius: number, z: number): Vec3 =>
    [Math.cos((i / count) * TAU) * radius, Math.sin((i / count) * TAU) * radius, z];
  const parts: Part[] = [];
  for (let i = 0; i < 3; i++) parts.push(rod(around(3, i, 13, 0), around(3, i, 9, 20), 1.2, 1.2, IRON));
  for (let i = 0; i < bars; i++) {
    parts.push(rod(around(bars, i, floor, 18), around(bars, i, rim, height), 0.8, 0.8, IRON));
    for (const [radius, z] of [[floor, 18], [rim, height]] as const) {
      parts.push(rod(around(bars, i, radius, z), around(bars, i + 1, radius, z), 1, 1, IRON));
    }
  }
  for (let i = 0; i < 26; i++) {
    const at = around(1, random(), Math.sqrt(random()) * 9, 19 + random() * 8), size = 3.5 + random() * 3;
    const coal = random() < 0.45 ? CHARCOAL : pick(random, EMBERS);
    parts.push(rock(at, [size, size, size], coal, [random() * Math.PI, 0, 0], i));
  }
  return { parts, pieces: [], lights: [{ kind: "fire", at: [0, 0, 28] }] };
}

function straw(random: Random, colours: readonly Material[], count: number, height: number): Part[] {
  return Array.from({ length: count }, () => {
    const angle = random() * TAU, distance = random() * 6, length = height * (0.55 + random() * 0.8);
    const width = 0.7 + random() * 0.7, facing = random() * TAU, lean = length * (0.25 + random() * 0.55);
    const x = Math.cos(angle) * distance, y = Math.sin(angle) * distance;
    const tipX = x + Math.cos(angle) * lean, tipY = y + Math.sin(angle) * lean;
    const dx = Math.cos(facing) * width, dy = Math.sin(facing) * width;
    return blade(
      [
        [x - dx, y - dy, -1],
        [x + dx, y + dy, -1],
        [tipX + dx * 0.15, tipY + dy * 0.15, length],
        [tipX - dx * 0.15, tipY - dy * 0.15, length],
      ],
      pick(random, colours),
      random() * 40,
    );
  });
}

function stones(random: Random, smallest: number, spread: number): Part[] {
  return Array.from({ length: 1 + Math.floor(random() * 4) }, () => {
    const size = smallest + random() * spread;
    return rock(
      [(random() - 0.5) * 22, (random() - 0.5) * 22, -size * 0.35],
      [size * (1 + random() * 0.7), size * (1 + random() * 0.5), size * (0.8 + random() * 0.5)],
      LOOSE_STONE,
      [random() * 6, (random() - 0.5) * 0.8, (random() - 0.5) * 0.8],
      Math.floor(random() * 251),
    );
  });
}
