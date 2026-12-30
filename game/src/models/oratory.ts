import type { Vec3 } from "../core/matrix.ts";
import type { MeshData, Model, Part } from "../core/model-pack.ts";
import { TAU } from "../core/numbers.ts";
import { seededRandom } from "../core/random.ts";
import { UNITS_PER_METRE as M } from "../core/units.ts";
import { material } from "../core/materials.ts";
import { ball, rod } from "./parts.ts";
import { BRONZE, DARK_GRANITE, FLOODLIT, GRANITE, LIT_WINDOW, PALE_COPPER, VERDIGRIS } from "./palette.ts";

// Saint Joseph's Oratory from afar, looking along y. All numbers here are metres of the real building, as far as sources
// give them: see `docs/reference/montreal.md`. It stands nearer than the real one and is smaller, so it looks as large.

/** Metres in the game for each metre of the real building. */
export const ORATORY_SCALE = 0.135;
/** How far the ground at the foot of the long stairs lies below the floor of the basilica, and how far in front. */
export const STAIRS = { drop: 126, from: 108, to: 345 };
/** Metres from the ground on top of the hill up to the floor of the basilica. */
const FLOOR = 34;
/** The low church in front: the heights of its roof and foot, how far in front it is, and half the width between its round ends. */
const CRYPT = { roof: -15, foot: -32, front: 100, half: 36 };
const LAMP_POST = 15.2; // to each side of the stairs
export const ORATORY_MESH = "oratory";

const HALF_DRUM = 19.5, DRUM = [38, 54], DOME_TOP = 81, LANTERN_TOP = 91, CROSS_TOP = 97;
const EIGHTH = TAU / 8;
const STONE = material("stone", "#8d8e8c"), LANTERN = material("glow", "#fff0d2", { glow: 1.6 });
const LAMP = material("glow", "#ffe0ae", { glow: 1 }), TWIG = material("bark", "#241f1d");

/** From metres of the real building to model units. */
const place = (x: number, y: number, z: number): Vec3 => [x * ORATORY_SCALE * M, y * ORATORY_SCALE * M, (z + FLOOR) * ORATORY_SCALE * M];

/** Flat faces with sharp edges. Points go around each face against the clock, seen from outside. */
class Faces {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly materials: number[] = [];
  private readonly shade: number[] = [];
  private readonly indices: number[] = [];
  private turn = 0;
  private centre: readonly [number, number] = [0, 0];

  /** Everything made inside `build` is turned around a point first. */
  around(x: number, y: number, turn: number, build: () => void): void {
    [this.centre, this.turn] = [[x, y], turn];
    build();
    [this.centre, this.turn] = [[0, 0], 0];
  }

  face(points: readonly Vec3[], paint: number, open: (z: number) => number = () => 1): void {
    const c = Math.cos(this.turn), s = Math.sin(this.turn), [cx, cy] = this.centre;
    const placed = points.map(([x, y, z]): Vec3 => [cx + x * c - y * s, cy + x * s + y * c, z]);
    const [a, b] = placed as [Vec3, Vec3], d = placed.at(-1)!;
    const u = b.map((v, i) => v - a[i]!) as unknown as Vec3, w = d.map((v, i) => v - a[i]!) as unknown as Vec3;
    const normal = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const length = Math.hypot(...normal), first = this.positions.length / 3;
    for (const point of placed) {
      this.positions.push(...place(...point));
      this.normals.push(...normal.map((value) => (value / length) * 127));
      this.materials.push(paint);
      this.shade.push(open(point[2]) * 255);
    }
    for (let i = 2; i < placed.length; i++) this.indices.push(first, first + i - 1, first + i);
  }

  block([x0, x1]: Span, [y0, y1]: Span, [z0, z1]: Span, paint: number, open?: (z: number) => number): void {
    this.face([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], paint, open);
    this.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], paint, open);
    this.face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], paint, open);
    this.face([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], paint, open);
    this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], paint, open);
  }

  /** A roof with two slopes and its ridge along y. */
  gable([x0, x1]: Span, [y0, y1]: Span, base: number, rise: number, front: number, cover: number): void {
    const middle = (x0 + x1) / 2, top = base + rise;
    this.face([[x1, y1, base], [x0, y1, base], [middle, y1, top]], front);
    this.face([[x0, y1, base], [x0, y0, base], [middle, y0, top], [middle, y1, top]], cover);
    this.face([[x1, y0, base], [x1, y1, base], [middle, y1, top], [middle, y0, top]], cover);
  }

  /** Stacks rings around a point. Each ring is a distance from the middle to a flat side, and a height. */
  rings(x: number, y: number, sides: number, rings: readonly (readonly [number, number])[], paint: number, open?: (z: number) => number): void {
    const half = TAU / sides / 2, wide = Math.tan(half);
    for (let side = 0; side < sides; side++) this.around(x, y, side * half * 2, () => {
      for (let i = 1; i < rings.length; i++) {
        const [r0, z0] = rings[i - 1]!, [r1, z1] = rings[i]!;
        const low: Vec3[] = [[r0 * wide, r0, z0], [-r0 * wide, r0, z0]], high: Vec3[] = [[-r1 * wide, r1, z1], [r1 * wide, r1, z1]];
        if (r1 < 0.01) this.face([...low, [0, 0, z1]], paint, open);
        else if (r0 > 0.01) this.face([...low, ...high], paint, open);
      }
    });
  }

  /** A window with a round top, on a wall that looks along y. */
  arch(x: number, y: number, z: number, wide: number, high: number, paint: number): void {
    const r = wide / 2, points: Vec3[] = [[x + r, y, z], [x - r, y, z]];
    for (let i = 0; i <= 6; i++) {
      const angle = Math.PI - (i / 6) * Math.PI;
      points.push([x + Math.cos(angle) * r, y, z + high - r + Math.sin(angle) * r]);
    }
    this.face(points, paint);
  }

  finish(): MeshData {
    return {
      positions: new Float32Array(this.positions), normals: new Int8Array(this.normals), materials: new Uint8Array(this.materials),
      shade: new Uint8Array(this.shade), indices: new Uint32Array(this.indices),
    };
  }
}

type Span = readonly [number, number];

/** Light from below: walls are bright at the foot and fade upwards. */
const fade = (from: number, to: number) => (z: number) => 1 - 0.85 * Math.min(1, Math.max(0, (z - from) / (to - from)));

export function buildOratoryMesh(): MeshData {
  const shape = new Faces();
  basilica(shape);
  dome(shape);
  terraces(shape);
  return shape.finish();
}

/** The cross-shaped church. The middle of its front is tall, with a porch of four columns under a large round window. */
function basilica(shape: Faces): void {
  const wall = fade(0, 40), low = -CRYPT.foot;
  shape.block([-16.5, 16.5], [-62, 36], [-low, 33], GRANITE, wall);
  shape.block([-33, 33], [-16.5, 16.5], [-low, 33], GRANITE, wall);
  shape.block([-29, 29], [-60, 35], [-low, 18], GRANITE, wall);
  shape.block([-30, 30], [-61, 36], [18, 20], FLOODLIT);
  const roof = () => {
    shape.block([-18, 18], [-41, 41.4], [31.6, 33], FLOODLIT);
    shape.gable([-18, 18], [-41, 41.4], 33, 6.2, GRANITE, BRONZE);
    shape.gable([-13, 13], [0, 41.6], 33.8, 4.4, DARK_GRANITE, BRONZE);
  };
  roof();
  shape.around(0, 0, TAU / 4, () => shape.gable([-17.5, 17.5], [-34, 34], 33, 6.2, GRANITE, BRONZE));
  shape.around(0, 0, TAU / 4, () => shape.block([-17.5, 17.5], [-34, 34], [31.6, 33], FLOODLIT));

  // The porch lies back between two piers. Its wall stays dark, so the columns stand out.
  for (const side of [-1, 1]) {
    shape.block(side < 0 ? [-16.5, -11] : [11, 16.5], [36, 40], [-1, 31.6], GRANITE, wall);
    shape.block([side * 23 - 1.4, side * 23 + 1.4], [35, 35.3], [6.4, 12.6], DARK_GRANITE);
    shape.arch(side * 23, 35.4, 7, 1.7, 5, LIT_WINDOW);
  }
  shape.face([[11, 36.2, 0], [-11, 36.2, 0], [-11, 36.2, 15], [11, 36.2, 15]], DARK_GRANITE);
  for (const x of [-5.8, 0, 5.8]) {
    shape.face([[x + 1.2, 36.4, 0], [x - 1.2, 36.4, 0], [x - 1.2, 36.4, 6.6], [x + 1.2, 36.4, 6.6]], LIT_WINDOW);
    shape.face([[x + 0.8, 36.4, 9.4], [x - 0.8, 36.4, 9.4], [x - 0.8, 36.4, 12.6], [x + 0.8, 36.4, 12.6]], LIT_WINDOW);
  }
  for (const x of [-8.7, -2.9, 2.9, 8.7]) {
    shape.block([x - 1.4, x + 1.4], [37.6, 40.4], [0, 1.2], GRANITE);
    shape.rings(x, 39, 10, [[1.1, 1.2], [1.1, 7], [0.95, 13.2], [1.5, 15]], FLOODLIT, fade(6, 30));
  }
  shape.block([-12, 12], [36, 41], [15, 17.6], GRANITE);
  shape.block([-12.8, 12.8], [36, 41.8], [17.6, 18.5], FLOODLIT);
  shape.block([-11, 11], [36, 39.4], [18.5, 31.6], GRANITE, wall);
  shape.arch(0, 39.5, 20, 19, 9.5, FLOODLIT);
  shape.arch(0, 39.6, 20, 16.4, 8.2, DARK_GRANITE);
  shape.arch(0, 39.7, 20, 12.6, 6.3, LIT_WINDOW);
  for (const x of [-2.4, 2.4]) shape.block([x - 0.45, x + 0.45], [39.6, 39.9], [20, 26], DARK_GRANITE);
}

/** The dome with eight sides on its drum, the lantern above it and the four turrets around it. */
function dome(shape: Faces): void {
  const [low, high] = DRUM as [number, number], tall = DOME_TOP - high, wall = HALF_DRUM - 0.8;
  shape.rings(0, 0, 8, [[HALF_DRUM + 1, 33], [HALF_DRUM + 1, low + 1], [wall, low + 1.6]], GRANITE);
  shape.rings(0, 0, 8, [[wall, low + 1.6], [wall, high - 4.6]], GRANITE, fade(low, high + 6));
  shape.rings(0, 0, 8, [[wall, high - 4.6], [HALF_DRUM + 0.3, high - 4], [HALF_DRUM + 0.3, high - 0.9], [HALF_DRUM + 0.9, high - 0.9], [HALF_DRUM + 0.9, high], [HALF_DRUM - 0.6, high]], FLOODLIT);
  // A curve that stays full at first and ends steep, so the dome is a little taller than half a ball.
  const curve = Array.from({ length: 13 }, (_, i): [number, number] => {
    const angle = (i / 12) * 1.38;
    return [(HALF_DRUM - 0.4) * Math.cos(angle) ** 0.96, high + (tall * Math.sin(angle)) / Math.sin(1.38)];
  });
  shape.rings(0, 0, 8, curve, VERDIGRIS, fade(high + 6, DOME_TOP + 14));
  for (let side = 0; side < 8; side++) {
    shape.around(0, 0, side * EIGHTH, () => {
      // Five narrow windows on each side, and a row of small buttresses above them.
      for (let i = -2; i <= 2; i++) shape.arch(i * 2.7, wall + 0.1, low + 3.6, 1.6, 6.6, LIT_WINDOW);
      for (let i = -3; i <= 2; i++) shape.block([i * 2.7 + 1, i * 2.7 + 1.7], [wall, wall + 0.6], [low + 1.6, high - 4.4], FLOODLIT, fade(low, high));
      for (let i = -5; i <= 4; i++) shape.block([i * 1.6 + 0.4, i * 1.6 + 1.1], [HALF_DRUM, HALF_DRUM + 0.4], [high - 3.8, high - 1.2], DARK_GRANITE);
    });
    // A rib covers each of the eight corners.
    shape.around(0, 0, (side + 0.5) * EIGHTH, () => {
      for (let i = 1; i < curve.length; i++) {
        const [r0, z0] = curve[i - 1]!, [r1, z1] = curve[i]!, corner = 1 / Math.cos(EIGHTH / 2), wide = 0.42, out = 0.7;
        const a = r0 * corner, b = r1 * corner;
        shape.face([[wide, a + out, z0], [-wide, a + out, z0], [-wide, b + out, z1], [wide, b + out, z1]], PALE_COPPER);
        for (const s of [-1, 1]) {
          const flank: Vec3[] = [[s * wide, a - 1, z0], [s * wide, a + out, z0], [s * wide, b + out, z1], [s * wide, b - 1, z1]];
          shape.face(s > 0 ? flank : flank.reverse(), VERDIGRIS, () => 0.4);
        }
      }
    });
  }
  // The lantern: eight posts around the light, under a steep cap.
  const eaves = LANTERN_TOP - 4.6;
  shape.rings(0, 0, 8, [[4.4, DOME_TOP - 0.8], [4.4, DOME_TOP + 0.5], [2.6, DOME_TOP + 0.5]], BRONZE);
  for (let i = 0; i < 8; i++) shape.around(0, 0, (i + 0.5) * EIGHTH, () => shape.block([-0.35, 0.35], [2.4, 3.1], [DOME_TOP + 0.5, eaves], BRONZE));
  shape.rings(0, 0, 8, [[3.6, eaves - 0.6], [3.6, eaves], [1.7, eaves + 1.6], [0.9, eaves + 3.4], [0, LANTERN_TOP + 0.6]], BRONZE);

  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const at = [x * 20, y * 20] as const;
    shape.rings(...at, 8, [[3.6, 0], [3.6, 33], [4, 33], [4, 34.4], [3.2, 34.4], [3.2, 41]], GRANITE, fade(24, 48));
    shape.rings(...at, 8, [[4.2, 40.6], [4.2, 41.8], [2.4, 46.4], [0, 51.5]], BRONZE);
    for (let i = 0; i < 8; i++) shape.around(...at, i * EIGHTH, () => shape.arch(0, 3.3, 35.6, 1.1, 4, LIT_WINDOW));
  }
}

/** The wide stairs in front of the church, the crypt with its terrace, and the long stairs down the hill. */
function terraces(shape: Faces): void {
  const { roof, foot, front, half } = CRYPT, bow = 18;
  // Steps rise from the terrace to the church, between two low walls.
  for (let step = 0; step < 12; step++) shape.block([-15, 15], [36, 76 - step * 2.6], [roof, roof + ((step + 1) / 12) * -roof], step % 2 === 0 ? GRANITE : FLOODLIT);
  for (const x of [-16.6, 16.6]) for (let i = 0; i < 3; i++) shape.block([x - 1.6, x + 1.6], [36, 76 - i * 11], [roof, roof + 4.4 + i * 5], GRANITE);
  shape.block([-half, half], [-62, front], [foot, roof - 1.4], GRANITE, fade(foot, 0));
  shape.block([-half - 0.8, half + 0.8], [-62, front + 0.8], [roof - 1.4, roof], FLOODLIT);
  for (const side of [-1, 1]) {
    // The ends of the crypt are round.
    shape.rings(side * half, front - bow, 20, [[bow, foot], [bow, roof - 2.6]], GRANITE, fade(foot, 0));
    shape.rings(side * half, front - bow, 20, [[bow + 0.8, roof - 2.6], [bow + 0.8, roof - 1.4], [0, roof - 1.4]], FLOODLIT);
    shape.block([side * 40 - 5, side * 40 + 5], [front, front + 1.6], [foot, foot + 10], GRANITE, fade(foot, 0));
    shape.block([side * 40 - 5.6, side * 40 + 5.6], [front, front + 2.2], [foot + 10, foot + 11], FLOODLIT);
    shape.face([[side * 40 + 1.3, front + 1.7, foot], [side * 40 - 1.3, front + 1.7, foot], [side * 40 - 1.3, front + 1.7, foot + 5.4], [side * 40 + 1.3, front + 1.7, foot + 5.4]], LIT_WINDOW);
  }
  for (let i = -2; i <= 2; i++) {
    shape.arch(i * 11.5, front + 0.1, foot, 6.4, 11.4, DARK_GRANITE);
    shape.arch(i * 11.5, front + 0.2, foot + (i === 0 ? 0 : 1.6), 4.4, i === 0 ? 10.2 : 8.6, LIT_WINDOW);
  }
  shape.block([-half - bow - 6, half + bow + 6], [-62, STAIRS.from], [-90, foot], DARK_GRANITE, fade(foot - 12, foot));
  // Three lanes of steps, in flights with landings between them, go down to the valley.
  const flights = 7, steps = 9, long = (STAIRS.to - STAIRS.from) / flights, high = (STAIRS.drop + foot) / flights;
  for (let flight = 0; flight < flights; flight++) {
    const y = STAIRS.from + flight * long, z = foot - flight * high, start = y + 0.28 * long;
    shape.block([-16, 16], [y, start], [z - 16, z], GRANITE);
    for (let step = 0; step < steps; step++) {
      const from = start + (step / steps) * 0.72 * long, top = z - ((step + 1) / steps) * high;
      shape.block([-13, 13], [from, from + (long * 0.72) / steps], [top - 14, top], step % 2 === 0 ? GRANITE : DARK_GRANITE);
    }
    for (const x of [-13.6, -4.4, 4.4, 13.6]) for (let i = 0; i < 3; i++) {
      shape.block([x - 0.6, x + 0.6], [start + i * 0.24 * long, start + (i + 1) * 0.24 * long], [z - high - 14, z - (i / 3) * high + 1.2], GRANITE);
    }
    for (const x of [-LAMP_POST, LAMP_POST]) shape.block([x - 1, x + 1], [y + 2, y + 4], [z - 14, z + 4], GRANITE);
  }
}

/** The mesh with what gives light or is too thin for a face: the lantern, the cross, the lamps and the trees of the hill. */
export function oratory(): Model {
  const small = ORATORY_SCALE * M, at = place;
  const lantern = at(0, 0, (DOME_TOP + LANTERN_TOP) / 2);
  const parts: Part[] = [
    rod(at(0, 0, DOME_TOP + 0.8), at(0, 0, LANTERN_TOP - 5), 1.9 * small, 1.9 * small, LANTERN),
    rod(at(0, 0, LANTERN_TOP), at(0, 0, CROSS_TOP), 0.32 * small, 0.32 * small, STONE),
    rod(at(-1.6, 0, CROSS_TOP - 2), at(1.6, 0, CROSS_TOP - 2), 0.32 * small, 0.32 * small, STONE),
  ];
  const { from, to, drop } = STAIRS, slope = (y: number) => CRYPT.foot - ((y - from) / (to - from)) * (drop + CRYPT.foot);
  for (let i = 0; i < 7; i++) for (const x of [-LAMP_POST, LAMP_POST]) {
    const y = from + (i * (to - from)) / 7;
    parts.push(ball(at(x, y + 3, slope(y) + 5), 1.15 * small, LAMP));
  }
  const random = seededRandom(1904);
  for (let i = 0; i < 300; i++) {
    const side = random() < 0.5 ? -1 : 1, y = -70 + random() * 400, x = side * ((y < from ? 66 : 20) + random() ** 1.4 * 160);
    parts.push(...tree(at(x, y, y < from ? -34 : slope(y) - 3), (9 + random() * 8) * small, random));
  }
  return {
    parts, lights: [{ kind: "sanctuary", at: lantern }],
    pieces: [{ mesh: ORATORY_MESH, at: [0, 0, 0], turn: 0, scale: 1, wall: [1, 1, 1], paint: [1, 1, 1], seed: 0, lit: false, shadow: true }],
  };
}

/** A small bare tree that is only seen from afar. */
function tree([x, y, z]: Vec3, high: number, random: () => number): Part[] {
  const fork: Vec3 = [x, y, z + high * 0.45], parts = [rod([x, y, z - 10], fork, high * 0.035, high * 0.025, TWIG)];
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * TAU + random(), out = high * (0.12 + random() * 0.22), up = high * (0.75 + random() * 0.3);
    parts.push(rod(fork, [x + Math.cos(angle) * out, y + Math.sin(angle) * out, z + up], high * 0.02, high * 0.008, TWIG));
  }
  return parts;
}
