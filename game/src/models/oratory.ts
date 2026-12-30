import type { Vec3 } from "../core/matrix.ts";
import type { MeshData, Model, Part, Piece } from "../core/model-pack.ts";
import { TAU, clamp } from "../core/numbers.ts";
import { type Random, seededRandom } from "../core/random.ts";
import { UNITS_PER_METRE as M } from "../core/units.ts";
import { material } from "../core/materials.ts";
import { bakeShade } from "./bake-shade.ts";
import { ball, rod } from "./parts.ts";
import { BRONZE, DARK_GRANITE, DIM_WINDOW, FAR_TWIG, FIR, FLOODLIT, GRANITE, LIT_WINDOW, PALE_COPPER, VERDIGRIS, WINDOW_BAR } from "./palette.ts";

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
export const ORATORY_MESH = "oratory", WOOD_MESH = "oratory-wood";
/** The evening sun of `november-dusk.json`, as the turned building sees it. */
const SUN: Vec3 = [0.354, 0.778, 0.42];

const HALF_DRUM = 19.5, DRUM = [38, 54], DOME_TOP = 81, LANTERN_TOP = 91, CROSS_TOP = 97;
const EIGHTH = TAU / 8;
const STONE = material("stone", "#8d8e8c"), LANTERN = material("glow", "#fff0d2", { glow: 1.6 });
const LAMP = material("glow", "#ffe0ae", { glow: 1 });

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
    const parts = open ? Math.ceil((z1 - z0) / 3) : 1;
    for (let i = 0; i < parts; i++) {
      const low = z0 + ((z1 - z0) * i) / parts, high = z0 + ((z1 - z0) * (i + 1)) / parts;
      this.face([[x1, y1, low], [x0, y1, low], [x0, y1, high], [x1, y1, high]], paint, open);
      this.face([[x0, y0, low], [x1, y0, low], [x1, y0, high], [x0, y0, high]], paint, open);
      this.face([[x1, y0, low], [x1, y1, low], [x1, y1, high], [x1, y0, high]], paint, open);
      this.face([[x0, y1, low], [x0, y0, low], [x0, y0, high], [x0, y1, high]], paint, open);
    }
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
    for (let i = 0; i <= 10; i++) {
      const angle = Math.PI - (i / 10) * Math.PI;
      points.push([x + Math.cos(angle) * r, y, z + high - r + Math.sin(angle) * r]);
    }
    this.face(points, paint);
  }

  /** A window with a frame of stone that stands out, a dark gap behind it and bars across the glass. */
  window(x: number, y: number, z: number, wide: number, high: number, isRound: boolean, glass: number, stone = FLOODLIT): void {
    const out = 0.7, frame = 0.6, r = wide / 2, spring = isRound ? high - r : high;
    for (const side of [-1, 1]) this.block(span(x + side * r, x + side * (r + frame)), [y - 0.3, y + out], [z - 0.4, z + spring], stone);
    this.block([x - r - frame - 0.3, x + r + frame + 0.3], [y - 0.3, y + out + 0.4], [z - 1, z - 0.2], stone);
    if (isRound) this.ring(x, y + out, z + spring, r, r + frame, out, stone);
    else this.block([x - r - frame - 0.2, x + r + frame + 0.2], [y - 0.3, y + out + 0.2], [z + spring, z + spring + frame], stone);
    if (isRound) {
      this.arch(x, y + 0.04, z - 0.2, wide, high + 0.2, WINDOW_BAR);
      this.arch(x, y + 0.08, z, wide - 0.5, high - 0.25, glass);
    } else {
      this.face([[x + r, y + 0.04, z - 0.2], [x - r, y + 0.04, z - 0.2], [x - r, y + 0.04, z + high], [x + r, y + 0.04, z + high]], WINDOW_BAR);
      this.face([[x + r - 0.25, y + 0.08, z], [x - r + 0.25, y + 0.08, z], [x - r + 0.25, y + 0.08, z + high - 0.3], [x + r - 0.25, y + 0.08, z + high - 0.3]], glass);
    }
    const bar = 0.13, uprights = wide > 3 ? 2 : 1, rails = high > 7 ? 3 : 1;
    for (let i = 1; i <= uprights; i++) {
      const at = x - r + (wide * i) / (uprights + 1), tall = isRound ? spring + Math.sqrt(Math.max(0, r * r - (at - x) ** 2)) - 0.2 : high;
      this.block([at - bar, at + bar], [y, y + 0.2], [z, z + tall], WINDOW_BAR);
    }
    for (let i = 1; i <= rails; i++) {
      const up = z + (high * i) / (rails + 1), half = up > z + spring ? Math.sqrt(Math.max(0, r * r - (up - z - spring) ** 2)) : r;
      this.block([x - half, x + half], [y, y + 0.2], [up - bar, up + bar], WINDOW_BAR);
    }
  }

  /** Half a ring of stone around a round top, with its front at `y`. */
  ring(x: number, y: number, z: number, inner: number, outer: number, deep: number, paint = FLOODLIT): void {
    const parts = 12, point = (i: number, r: number, back: number): Vec3 =>
      [x + Math.cos((i / parts) * Math.PI) * r, y - back, z + Math.sin((i / parts) * Math.PI) * r];
    for (let i = 0; i < parts; i++) {
      this.face([point(i, inner, 0), point(i, outer, 0), point(i + 1, outer, 0), point(i + 1, inner, 0)].reverse(), paint);
      this.face([point(i, outer, 0), point(i, outer, deep), point(i + 1, outer, deep), point(i + 1, outer, 0)], paint);
      this.face([point(i, inner, deep), point(i, inner, 0), point(i + 1, inner, 0), point(i + 1, inner, deep)], paint, () => 0.3);
    }
  }

  finish(): MeshData {
    return {
      positions: new Float32Array(this.positions), normals: new Int8Array(this.normals), materials: new Uint8Array(this.materials),
      shade: new Uint8Array(this.shade), indices: new Uint32Array(this.indices),
    };
  }
}

type Span = readonly [number, number];
const span = (a: number, b: number): Span => [Math.min(a, b), Math.max(a, b)];
/** Some rooms are darker than others. */
const glassOf = (number: number) => (Math.abs(Math.sin(number * 12.9898) * 43758.5453) % 1 < 0.35 ? DIM_WINDOW : LIT_WINDOW);

/** Light from below: walls are bright at the foot, fade upwards, and end in the shadow of a ledge. */
const fade = (from: number, to: number, ledge = to + 99) => (z: number) => {
  const up = Math.min(1, Math.max(0, (z - from) / (to - from))), under = Math.min(1, Math.max(0, (ledge - z) / 4));
  return (1 - 0.7 * up) * (0.35 + 0.65 * under);
};

/** The bare shape of the building, without shade. */
export function buildOratoryShape(): MeshData {
  const shape = new Faces();
  basilica(shape);
  dome(shape);
  terraces(shape);
  return shape.finish();
}

/** The shape as the game shows it. Working out its shade takes some seconds. */
export function buildOratoryMesh(): MeshData {
  const metre = ORATORY_SCALE * M;
  return bakeShade(buildOratoryShape(), { sun: SUN, reach: 7 * metre, longest: 8 * metre, seenFrom: [0, 1, 0], except: [LIT_WINDOW, DIM_WINDOW, WINDOW_BAR] });
}

/** Metres of the real building that the wooded slopes on both sides rise above its foot. */
function slopeAt(x: number, y: number): number {
  const smooth = (value: number) => value * value * (3 - 2 * value);
  const aside = smooth(clamp((Math.abs(x) - 48) / 130, 0, 1)) * smooth(clamp((400 - Math.abs(x)) / 190, 0, 1)), back = smooth(clamp((90 - y) / 150, 0, 1));
  return aside * back * (x < 0 ? 44 : 31) + 2.5 * aside * back * Math.sin(x / 17) * Math.cos(y / 23);
}

/** The wood around the church: bare trees and firs that are only seen from afar, on slopes that rise behind it. */
export function buildOratoryWood(): MeshData {
  const shape = new Faces(), random = seededRandom(1904), { from, to, drop } = STAIRS, { foot } = CRYPT;
  const step = 14, ground = (x: number, y: number) => foot - 2 + slopeAt(x, y);
  for (const side of [-1, 1]) for (let x = 48; x < 400; x += step) for (let y = -150; y < 90; y += step) {
    const [x0, x1] = span(side * x, side * (x + step)), y1 = y + step;
    shape.face([[x0, y, ground(x0, y)], [x1, y, ground(x1, y)], [x1, y1, ground(x1, y1)], [x0, y1, ground(x0, y1)]], FIR, () => 0.7);
  }
  for (let i = 0; i < 1150; i++) {
    const side = random() < 0.5 ? -1 : 1, isBelow = i % 4 === 0, y = isBelow ? from + random() * (to - from - 60) : -130 + random() * 225;
    const x = side * ((isBelow ? 24 : y > 40 ? 62 : 56) + random() ** 1.15 * (isBelow ? 190 : 320));
    const low = isBelow ? foot - ((y - from) / (to - from)) * (drop + foot) - 3 : ground(x, y);
    if (random() < 0.36) fir(shape, [x, y, low], 11 + random() * 9, random);
    else bareTree(shape, [x, y, low], (isBelow ? 8 : 12) + random() * 7, random);
  }
  return shape.finish();
}

function fir(shape: Faces, [x, y, z]: Vec3, high: number, random: Random): void {
  const sides = 5, turn = random() * TAU;
  for (let tier = 0; tier < 3; tier++) {
    const low = z + high * (0.1 + tier * 0.26), top = z + high * (0.52 + tier * 0.24), r = high * (0.25 - tier * 0.065);
    const at = (i: number): Vec3 => [x + Math.cos(turn + (i / sides) * TAU) * r, y + Math.sin(turn + (i / sides) * TAU) * r, low - (i % 2) * 0.5];
    for (let i = 0; i < sides; i++) shape.face([at(i), at(i + 1), [x, y, top]], FIR, (height) => 0.35 + 0.65 * clamp((height - z) / high, 0, 1));
  }
}

function bareTree(shape: Faces, [x, y, z]: Vec3, high: number, random: Random): void {
  const fork = z + high * 0.35, twig = (a: Vec3, b: Vec3, wide: number) =>
    shape.face([[a[0] + wide, a[1], a[2]], [a[0] - wide, a[1], a[2]], b], FAR_TWIG);
  twig([x, y, z - 1], [x, y, z + high * 0.95], 0.42);
  for (let i = 0; i < 11; i++) {
    const angle = random() * TAU, out = high * (0.1 + random() * 0.3), foot = fork + random() * high * 0.25;
    twig([x, y, foot], [x + Math.cos(angle) * out, y + Math.sin(angle) * out, foot + high * (0.2 + random() * 0.4)], 0.24);
  }
}

/** The cross-shaped church. The middle of its front is tall, with a porch of four columns under a large round window. */
function basilica(shape: Faces): void {
  const low = CRYPT.foot, tall = fade(0, 44, 32), wing = fade(0, 40, 18);
  shape.block([-16.5, 16.5], [-62, 36], [low, 33], GRANITE, tall);
  shape.block([-33, 33], [-16.5, 16.5], [low, 33], GRANITE, tall);
  shape.block([-29, 29], [-60, 35], [low, 18], GRANITE, wing);
  shape.block([-16.5, -11], [36, 40], [-1, 31.6], GRANITE, tall);
  shape.block([11, 16.5], [36, 40], [-1, 31.6], GRANITE, tall);

  // The foot of the walls has deep level joints, and the corners have larger stones.
  for (let z = -14; z < -1; z += 2.2) {
    shape.block([-29.5, 29.5], [-60, 35.5], [z, z + 1.7], GRANITE);
    shape.block([-33.5, 33.5], [-17, 17], [z, z + 1.7], GRANITE);
  }
  for (let i = 0; i < 16; i++) {
    const z = i * 2 + 0.3, long = i % 2 === 0 ? 2.4 : 1.5;
    for (const side of [-1, 1]) {
      if (z < 30) shape.block(span(side * 16.8, side * (16.8 - long)), [38, 40.3], [z, z + 1.6], GRANITE, tall);
      if (z < 30) shape.block(span(side * 33.3, side * (33.3 - long)), [14, 16.8], [z, z + 1.6], GRANITE, tall);
      if (z < 16) shape.block(span(side * 29.3, side * (29.3 - long)), [33, 35.3], [z, z + 1.6], GRANITE, wing);
    }
  }
  // Ledges run around the walls. Small blocks carry the upper ones.
  shape.block([-29.7, 29.7], [-60.7, 35.7], [-0.6, 0.2], FLOODLIT);
  cornice(shape, 29, 35, 18);
  shape.block([-28.6, 28.6], [-60, 34.6], [19.6, 21.6], GRANITE);
  shape.around(0, 0, TAU / 4, () => cornice(shape, 16.5, 33, 31.6));
  shape.around(0, 0, TAU / 4, () => shape.gable([-18, 18], [-34.4, 34.4], 33.2, 6.2, GRANITE, BRONZE));
  cornice(shape, 16.5, 40, 31.6);
  gable(shape, 18, 41.6, 33.2, 6.4);

  // Windows of the wings and of the arms of the cross.
  for (const side of [-1, 1]) {
    shape.window(side * 23, 35, 6.6, 2.2, 5, false, glassOf(side));
    shape.window(side * 23, 35, -9.5, 1.8, 3.4, false, DIM_WINDOW);
    shape.window(side * 26.2, 16.5, 22.6, 1.8, 6.2, true, glassOf(side + 5));
  }

  // The porch lies back between two piers. Its wall stays dark, so the columns stand out.
  shape.block([-11, 11], [36, 36.2], [0, 15], DARK_GRANITE, () => 0.45);
  for (const [i, x] of [-5.8, 0, 5.8].entries()) {
    shape.window(x, 36.2, 0.4, 2.4, 6.2, false, i === 1 ? LIT_WINDOW : DIM_WINDOW, DARK_GRANITE);
    shape.window(x, 36.2, 9.4, 1.8, 3.2, false, DIM_WINDOW, DARK_GRANITE);
  }
  for (const x of [-10.4, -8, -2.9, 2.9, 8, 10.4]) column(shape, x, Math.abs(x) > 10 ? 38 : 39.2);
  shape.block([-12, 12], [36, 41], [15, 15.9], GRANITE);
  shape.block([-11.8, 11.8], [36, 40.7], [15.9, 17.6], GRANITE, () => 0.7);
  for (let x = -11.6; x < 11.6; x += 1.3) shape.block([x, x + 0.65], [40.5, 41.4], [17, 17.6], GRANITE);
  shape.block([-12.8, 12.8], [36, 42], [17.6, 18.5], FLOODLIT);
  shape.block([-11, 11], [36, 39.4], [18.5, 31.6], GRANITE, tall);

  // The round window lies deep in two rings of stone.
  shape.ring(0, 40.5, 20, 8.3, 9.6, 1.2);
  shape.ring(0, 40, 20, 7.2, 8.3, 0.8, GRANITE);
  shape.arch(0, 39.45, 20, 14.6, 7.3, DARK_GRANITE);
  shape.arch(0, 39.5, 20, 12.6, 6.3, LIT_WINDOW);
  shape.block([-9.8, 9.8], [39, 40.9], [18.9, 20], FLOODLIT);
  for (const x of [-2.4, 2.4]) shape.block([x - 0.5, x + 0.5], [39.4, 40.1], [20, 25.7], GRANITE);
  for (const x of [-4.4, 0, 4.4]) shape.block([x - 0.12, x + 0.12], [39.4, 39.7], [20, 20 + Math.sqrt(39 - x * x)], WINDOW_BAR);
  for (const up of [2.6]) shape.block([-Math.sqrt(39 - up * up), Math.sqrt(39 - up * up)], [39.4, 39.7], [20 + up - 0.12, 20 + up + 0.12], WINDOW_BAR);
}

/** A ledge around a block with its front at `front`, on a row of small blocks. */
function cornice(shape: Faces, half: number, front: number, z: number): void {
  const back = front === 33 ? -front : front === 40 ? -41 : -60;
  shape.block([-half - 0.4, half + 0.4], [back, front + 0.4], [z - 1.6, z - 1], FLOODLIT);
  for (let x = -half; x < half; x += 1.5) shape.block([x, x + 0.75], [front, front + 1.1], [z - 0.7, z], GRANITE);
  shape.block([-half - 1.2, half + 1.2], [back, front + 1.3], [z, z + 0.8], FLOODLIT);
  shape.block([-half - 1.6, half + 1.6], [back, front + 1.7], [z + 0.8, z + 1.6], FLOODLIT);
}

/** The gable of the front: a sunken field between sloping ledges. */
function gable(shape: Faces, half: number, front: number, base: number, rise: number): void {
  shape.gable([-half, half], [-41, front - 1.2], base, rise, DARK_GRANITE, BRONZE);
  const slope = (x: number) => base + rise * (1 - Math.abs(x) / half), parts = 12;
  for (const side of [-1, 1]) for (let i = 0; i < parts; i++) {
    const a = side * half * (i / parts), b = side * half * ((i + 1) / parts), [x0, x1] = span(a, b);
    shape.face([[x1, front, slope(x1) - 1.2], [x0, front, slope(x0) - 1.2], [x0, front, slope(x0) + 0.3], [x1, front, slope(x1) + 0.3]], FLOODLIT);
    shape.face([[x0, front - 1.4, slope(x0) - 1.2], [x0, front, slope(x0) - 1.2], [x1, front, slope(x1) - 1.2], [x1, front - 1.4, slope(x1) - 1.2]], GRANITE, () => 0.2);
    shape.face([[x0, front, slope(x0) + 0.3], [x0, -41, slope(x0) + 0.3], [x1, -41, slope(x1) + 0.3], [x1, front, slope(x1) + 0.3]], BRONZE);
    const middle = (x0 + x1) / 2;
    shape.block([middle - 0.4, middle + 0.4], [front - 1.3, front - 0.5], [slope(middle) - 2, slope(middle) - 1.2], GRANITE);
  }
}

/** A column on a square foot, with a leafy top that widens in two steps. */
function column(shape: Faces, x: number, y: number): void {
  shape.block([x - 1.3, x + 1.3], [y - 1.3, y + 1.3], [0, 0.9], GRANITE);
  shape.rings(x, y, 14, [[1.25, 0.9], [1.25, 1.5], [1.02, 1.8], [1.02, 6], [0.86, 12.6]], FLOODLIT, fade(6, 34));
  shape.rings(x, y, 14, [[1.05, 12.6], [1.05, 12.9], [0.9, 13], [1.2, 13.8], [1.05, 13.9], [1.5, 14.6]], FLOODLIT, () => 0.75);
  shape.block([x - 1.4, x + 1.4], [y - 1.4, y + 1.4], [14.6, 15], GRANITE);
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
      for (let i = -2; i <= 2; i++) {
        const glass = glassOf(side * 5 + i);
        shape.arch(i * 2.7, wall + 0.08, low + 3.4, 1.9, 7, WINDOW_BAR);
        shape.arch(i * 2.7, wall + 0.12, low + 3.6, 1.4, 6.5, glass);
        shape.ring(i * 2.7, wall + 0.6, low + 9.4, 0.95, 1.35, 0.6);
        shape.block([i * 2.7 - 0.1, i * 2.7 + 0.1], [wall, wall + 0.25], [low + 3.6, low + 10], WINDOW_BAR);
        shape.block([i * 2.7 - 0.8, i * 2.7 + 0.8], [wall, wall + 0.25], [low + 6.6, low + 6.85], WINDOW_BAR);
      }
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
    shape.rings(...at, 8, [[3.6, 0], [3.6, 33], [4, 33], [4, 34.4], [3.2, 34.4], [3.2, 41]], GRANITE, fade(20, 52));
    for (const z of [8, 20]) shape.rings(...at, 8, [[3.6, z], [4, z + 0.3], [4, z + 1], [3.6, z + 1.2]], FLOODLIT);
    shape.rings(...at, 8, [[4.2, 40.6], [4.2, 41.8], [2.4, 46.4], [0, 51.5]], BRONZE);
    for (let i = 0; i < 8; i++) shape.around(...at, i * EIGHTH, () => {
      shape.arch(0, 3.26, 35.4, 1.5, 4.5, WINDOW_BAR);
      shape.arch(0, 3.3, 35.6, 1, 4, glassOf(i + x + y * 3));
    });
  }
}

/** The wide stairs in front of the church, the crypt with its terrace, and the long stairs down the hill. */
function terraces(shape: Faces): void {
  const { roof, foot, front, half } = CRYPT, bow = 18;
  // Steps rise from the terrace to the church, between two low walls.
  for (let step = 0; step < 20; step++) shape.block([-15, 15], [36, 76 - step * 1.56], [roof, roof + ((step + 1) / 20) * -roof], step % 2 === 0 ? FLOODLIT : GRANITE);
  for (const x of [-16.6, 16.6]) for (let i = 0; i < 3; i++) shape.block([x - 1.6, x + 1.6], [36, 76 - i * 11], [roof, roof + 4.4 + i * 5], GRANITE);
  shape.block([-half, half], [-62, front], [foot, roof - 1.4], GRANITE, fade(foot, 0, roof - 1.4));
  for (let z = foot; z < foot + 3; z += 1.1) shape.block([-half, half], [-62, front + 0.5], [z, z + 0.8], GRANITE);
  shape.block([-half - 0.8, half + 0.8], [-62, front + 0.8], [roof - 1.4, roof], FLOODLIT);
  for (const side of [-1, 1]) {
    // The ends of the crypt are round.
    shape.rings(side * half, front - bow, 20, [[bow, foot], [bow, foot + 6], [bow, roof - 5], [bow, roof - 2.6]], GRANITE, fade(foot, 0, roof - 2));
    shape.rings(side * half, front - bow, 20, [[bow + 0.8, roof - 2.6], [bow + 0.8, roof - 1.4], [0, roof - 1.4]], FLOODLIT);
    shape.block([side * 40 - 5, side * 40 + 5], [front, front + 1.6], [foot, foot + 10], GRANITE, fade(foot, 0));
    shape.block([side * 40 - 5.6, side * 40 + 5.6], [front, front + 2.2], [foot + 10, foot + 11], FLOODLIT);
    shape.window(side * 40, front + 1.6, foot + 0.6, 2.8, 5.4, false, DIM_WINDOW);
  }
  for (let i = -2; i <= 2; i++) shape.window(i * 11.5, front + 0.5, foot + (i === 0 ? 0.6 : 2), 4.8, i === 0 ? 10 : 8.6, true, i === 1 ? DIM_WINDOW : LIT_WINDOW);
  for (let i = -3; i <= 2; i++) shape.block([i * 11.5 + 4.8, i * 11.5 + 6.7], [front, front + 0.7], [foot, roof - 3], GRANITE, fade(foot, 0, roof - 1.4));
  shape.block([-half, half], [front, front + 0.9], [roof - 3, roof - 2.3], FLOODLIT);
  // A low wall with openings runs along the edge of the terrace.
  shape.block([-half, half], [front - 0.4, front + 0.4], [roof + 1.4, roof + 1.9], GRANITE);
  for (let x = -half; x < half; x += 1.5) shape.block([x, x + (Math.round((x + half) / 1.5) % 6 === 0 ? 1.3 : 0.55)], [front - 0.3, front + 0.3], [roof, roof + 1.5], GRANITE);
  shape.block([-half - bow - 6, half + bow + 6], [-62, STAIRS.from], [-90, foot], DARK_GRANITE, fade(foot - 12, foot));
  // Three lanes of steps, in flights with landings between them, go down to the valley.
  const flights = 7, steps = 9, long = (STAIRS.to - STAIRS.from) / flights, high = (STAIRS.drop + foot) / flights;
  for (let flight = 0; flight < flights; flight++) {
    const y = STAIRS.from + flight * long, z = foot - flight * high, start = y + 0.28 * long;
    shape.block([-16, 16], [y, start], [z - 16, z], GRANITE);
    for (let step = 0; step < steps; step++) {
      const from = start + (step / steps) * 0.72 * long, top = z - ((step + 1) / steps) * high;
      shape.block([-13, 13], [from, from + (long * 0.72) / steps], [top - 14, top], step % 2 === 0 ? FLOODLIT : GRANITE);
    }
    for (const x of [-13.6, -4.4, 4.4, 13.6]) for (let i = 0; i < 3; i++) {
      shape.block([x - 0.6, x + 0.6], [start + i * 0.24 * long, start + (i + 1) * 0.24 * long], [z - high - 14, z - (i / 3) * high + 1.2], GRANITE);
    }
    for (const x of [-LAMP_POST, LAMP_POST]) shape.block([x - 1, x + 1], [y + 2, y + 4], [z - 14, z + 4], GRANITE);
  }
}

/** The mesh with what gives light or is too thin for a face: the lantern, the cross and the lamps. */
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
  return {
    parts, lights: [{ kind: "sanctuary", at: lantern }],
    pieces: [whole(ORATORY_MESH)],
  };
}

export const oratoryWood = (): Model => ({ parts: [], pieces: [whole(WOOD_MESH)], lights: [] });

const whole = (mesh: string): Piece =>
  ({ mesh, at: [0, 0, 0], turn: 0, scale: 1, wall: [1, 1, 1], paint: [1, 1, 1], seed: 0, lit: false, shadow: true });
