import { material } from "../core/materials.ts";
import type { Vec3 } from "../core/matrix.ts";
import type { Model, Part, Piece } from "../core/model-pack.ts";
import { TAU } from "../core/numbers.ts";
import { type Random, pick, seededRandom } from "../core/random.ts";
import { UNITS_PER_METRE as M } from "../core/units.ts";
import { VAULT } from "./cemetery-pieces.ts";
import { oratory, oratoryWood } from "./oratory.ts";
import { ball, blade, box, rod, rods } from "./parts.ts";

// Plain shapes for the first look of L'Envers. They have the size and place of the real things, so that light, fog and
// speed can be judged before any detail is made.

const GREY = material("limestone", "#74767a"), PALE = material("limestone", "#8d8e8c"), DARK = material("limestone", "#515459");
const ROOT = material("bark", "#2e2521");

const STONE_COLOUR: Vec3 = [0.2, 0.2, 0.2];

const BREACH = material("glow", "#b9cdf0", { glow: 1.1 });

/** Ground squares that the mausoleum covers. Its door is on the side with the highest y. */
const MAUSOLEUM = [6, 5] as const;

export function buildCemetery(): Record<string, Model> {
  const models: Record<string, Model> = { mausoleum: mausoleum(), angel: angel(), oratory: oratory(), "oratory-wood": oratoryWood(), "vault-roots": vaultRoots(), "vault-garden": vaultGarden(), "grave-fence": { ...carved("grave-fence"), solids: [[8, 0, 7], [23, 0, 7], [38, 0, 7]] } };
  for (let i = 1; i <= 6; i++) models[`headstone-${i}`] = plain(headstone(i));
  for (let i = 1; i <= 3; i++) models[`root-arch-${i}`] = rootArch(i);
  return models;
}

const CANDLE = material("glow", "#ffb45a", { glow: 2.4 });
const IVY = ["#2c3a22", "#38442a", "#232f1d", "#45422a", "#4a2c20"].map((hex) => material("flat", hex));
const CEDAR = ["#28352a", "#313f2c", "#1f2b22", "#3b4430"].map((hex) => material("flat", hex));

const carved = (mesh: string): Model => ({ parts: [], pieces: [put(mesh, [0, 0, 0])], lights: [] });
const put = (mesh: string, at: Vec3, turn = 0): Piece =>
  ({ mesh, at, turn, scale: 1, wall: STONE_COLOUR, paint: STONE_COLOUR, seed: 0, lit: false, shadow: true });
const plain = (parts: Part[]): Model => ({ parts, pieces: [], lights: [] });

/** A family vault with a porch of four columns. Its left and back walls are never seen, so they are plain. */
function mausoleum(): Model {
  const { wide, deep, base, wall, inset, porch } = VAULT, top = base + wall, middle = wide / 2;
  return {
    parts: [box([middle, (porch + 8) / 2, base], [wide - 2 * inset - 4, porch - 12, wall], DARK)],
    pieces: [
      put("vault-base", [0, 0, 0]), put("vault-front", [inset, porch, base]), put("vault-door", [middle, porch, base]),
      put("vault-side", [wide - inset, porch - 2, base], -Math.PI / 2),
      ...[26, 92, 179, 245].map((x) => put("vault-column", [x, porch + 22, base])),
      put("vault-gable", [middle, porch, top]), put("vault-roof", [middle, 0, top + 30]),
      put("vault-urn", [13, deep - 14, 4]), put("vault-urn", [wide - 13, deep - 14, 4], 2.2),
    ],
    lights: [], footprint: MAUSOLEUM,
  };
}

/** What people and time have left at the vault in Montreal: candles by the door, ivy on the side wall and two small cedars. */
function vaultGarden(): Model {
  const random = seededRandom(1911), { wide, deep, porch, base, wall } = VAULT, parts: Part[] = [], pieces: Piece[] = [], lights: Model["lights"][number][] = [];
  for (const [x, y] of [[wide / 2 - 33, porch + 15], [wide / 2 + 32, porch + 17], [wide / 2 + 43, porch + 12]] as const) {
    pieces.push(put("grave-lantern", [x, y, base], x * 0.1));
    parts.push(rod([x, y, base + 2], [x, y, base + 9], 2, 1.6, CANDLE));
    if (x !== wide / 2 + 43) lights.push({ kind: "candle", at: [x, y + 2, base + 12] });
  }
  // Ivy climbs from the ground at the back corner and spreads under the roof.
  const face = wide - VAULT.inset + 5;
  for (let stem = 0; stem < 13; stem++) {
    let y = 8 + random() * 62, z = 0;
    const reach = (0.45 + random() * 0.6) * (base + wall) * (1 - y / 190), points: Vec3[] = [[face + 9, y, -2]];
    while (z < reach) {
      z += 7 + random() * 5;
      y += (random() - 0.35) * 9;
      const out = z < base ? 9 - z * 0.3 : 1;
      points.push([face + out, y, z]);
      for (let i = 0; i < 6; i++) parts.push(leaf([face + out + 1 + random() * 2.5, y + (random() - 0.5) * 17, z + (random() - 0.5) * 13], 2.1 + random() * 1.5, random));
    }
    parts.push(...rods(points, points.map((_, i) => 1.2 - (i / points.length) * 0.8), ROOT));
  }
  for (const [x, y, high] of [[wide + 20, deep - 34, 66], [-20, deep - 26, 58]] as const) cedar(parts, [x, y, 0], high, random);
  return { parts, pieces, lights };
}

/** A leaf that lies almost flat against a wall that looks along x. */
function leaf([x, y, z]: Vec3, size: number, random: Random): Part {
  const turn = (random() - 0.5) * 1.6, c = Math.cos(turn) * size, s = Math.sin(turn) * size, lift = random() * 1.8;
  return blade([[x, y - c, z + s], [x, y + c, z - s], [x + lift, y + c * 0.35 - s * 1.8, z - s * 0.35 - c * 1.8], [x + lift, y - c * 0.35 - s * 1.8, z + s * 0.35 - c * 1.8]], pick(random, IVY), 0);
}

/** A dense small evergreen in the shape of a flame. */
function cedar(parts: Part[], [x, y, z]: Vec3, high: number, random: Random): void {
  parts.push(rod([x, y, z - 2], [x, y, z + high * 0.8], 2.6, 1, ROOT));
  for (let i = 0; i < 340; i++) {
    const up = random() ** 1.25, angle = random() * TAU, r = high * 0.27 * Math.sin(Math.PI * Math.min(1, up * 0.72 + 0.28)) * (0.75 + random() * 0.35);
    const c = Math.cos(angle), s = Math.sin(angle), low = z + 2 + up * high * 0.86, half = 0.9 + random() * 0.9, long = 5 + random() * 6;
    const foot: Vec3 = [x + c * r, y + s * r, low], tip: Vec3 = [x + c * r * 1.12, y + s * r * 1.12, low + long];
    parts.push(blade([[foot[0] + s * half, foot[1] - c * half, foot[2]], [foot[0] - s * half, foot[1] + c * half, foot[2]],
      [tip[0] - s * half * 0.3, tip[1] + c * half * 0.3, tip[2]], [tip[0] + s * half * 0.3, tip[1] - c * half * 0.3, tip[2]]], pick(random, CEDAR), random() * 40));
  }
}

/** Roots that grip the vault in L'Envers. They stay clear of the door and of the carving above it. */
function vaultRoots(): Model {
  const random = seededRandom(1880), { wide, porch, base, wall } = VAULT, roof = base + wall + 38, parts: Part[] = [];
  const slope = (x: number) => roof + 58 * (1 - Math.abs(x - wide / 2) / (wide / 2));
  for (let strand = 0; strand < 11; strand++) {
    // From the roof over a side wall to the ground, where it runs on.
    const y = 6 + (strand / 11) * (porch - 20), start = wide * (0.4 + random() * 0.4), thick = 2 + random() ** 2 * 7;
    const sway = (i: number) => Math.sin(i * 0.7 + strand * 2.1) * 9 + Math.sin(i * 1.9 + strand) * 3, points: Vec3[] = [];
    for (let i = 0; i <= 8; i++) {
      const x = start + (wide + 8 - start) * (i / 8);
      points.push([x, y + sway(i), slope(x) + thick * 0.3]);
    }
    for (let i = 1; i <= 9; i++) {
      const down = i / 9, out = i < 3 ? 6 - i * 5 : i < 7 ? -8 + thick * 0.6 : -8 + (i - 6) * 17;
      points.push([wide + out + random() * 3, y + sway(i + 8) * (1 + down), (roof - 4) * (1 - Math.min(1, down * 1.25)) - (i > 7 ? 2 : 0)]);
    }
    parts.push(...rods(points, points.map((_, i) => thick * (0.35 + 0.75 * (i / points.length)) * (0.85 + random() * 0.3)), ROOT));
  }
  // Two climb the corner columns from the ground.
  for (const side of [0, 1]) {
    const x = side === 0 ? 26 : 245, points = Array.from({ length: 30 }, (_, i): Vec3 => {
      const angle = i * 0.42 + side * 2, r = 9.6 + Math.max(0, 5 - i) * 6;
      return [x + Math.cos(angle) * r, porch + 22 + Math.sin(angle) * r, base - 8 + Math.max(0, i - 3) * 4.4];
    });
    parts.push(...rods(points, points.map((_, i) => 4.2 - i * 0.11), ROOT));
  }
  // Pale light from the other side of the door falls through its bars.
  parts.push(box([wide / 2, porch - 1.4, base + 36], [40, 0.6, 46], BREACH));
  return { ...plain(parts), lights: [{ kind: "breach", at: [wide / 2, porch + 84, base + 100] }] };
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
