import { type Material, material } from "../core/materials.ts";
import type { Vec3 } from "../core/matrix.ts";
import type { MeshData, ModelLight, Part, Piece } from "../core/model-pack.ts";
import { seededRandom } from "../core/random.ts";
import { BAY } from "../core/units.ts";
import { type House, roofName } from "./house.ts";
import { noise } from "./noise.ts";
import { SLATE, SNOW, TAR } from "./palette.ts";
import { ball, box, rod } from "./parts.ts";
import type { Season } from "./season.ts";
import { DOOR, WINDOW } from "./plex-pieces.ts";

/** One house with a flat on each floor. `content/models/triplexes.json` holds the styles, and `docs/reference/montreal.md` the sources. */
export interface TriplexRecipe {
  /** Bays along the street and into the block. One bay covers one ground square. */
  readonly bays: readonly [number, number];
  /** Three in a triplex and two in a duplex. */
  readonly storeys: 2 | 3;
  readonly wall: "brick" | "greystone";
  readonly wallColour: string;
  /** Doors, window frames and cornice, as a colour. */
  readonly paint: string;
  readonly crown: "cornice" | "parapet";
  readonly stairs: "curved" | "straight";
  /** Puts the doors and stairs on the other side. */
  readonly mirrored?: boolean;
  /** Decides which windows are lit, and where snow lies. */
  readonly seed: number;
}

const PLINTH = 22; // The ground floor lies a few steps above the street.
const STOREY = 98; // 2.7 m, a little less than in real houses, so that they hide less of the street
const PARAPET = 24;
const BALCONY = { depth: 50, thickness: 5, rail: 31 } as const;
const STAIR_WIDTH = 38;
const RISE = 7;
const GUARD_GAP = 7; // between two bars of a railing
const GALLERY_DEPTH = 46;

const PLINTH_STONE = material("ashlar", "#5a5c60", { snow: 0.4 });
const COPING = material("stone", "#777a7d", { snow: 1.2 });
const IRON = material("iron", "#23272d");
const GALLERY = material("wood", "#5f5a50", { snow: 0.2 });
const GALLERY_FLOOR = material("wood", "#56503f", { snow: 0.9 });
const GALLERY_ROOF = material("wood", "#4b4a47", { snow: 1.3 });
const TREAD = material("wood", "#4a4f52", { snow: 0.9 });
const FLOOR = material("wood", "#5b5a55", { snow: 0.9 });
const SETTLED_SNOW = material("snow", "#9ca2a5");
const TRIM: Vec3 = [0.2, 0.198, 0.195];

/** Where a point lies on the front: along the street, out from the wall, and up. */
type OnFront = (along: number, out: number, up: number) => Vec3;

/** Lays out a triplex with one corner at the origin. Its front looks towards +y. */
export function buildTriplex(name: string, recipe: TriplexRecipe, season: Season = "winter"): House {
  const { bays: [wide, deep], storeys } = recipe, width = wide * BAY, depth = deep * BAY, height = PLINTH + storeys * STOREY;
  const random = seededRandom(recipe.seed * 613 + 11);
  const front: OnFront = (along, out, up) => [recipe.mirrored ? width - along : along, depth + out, up];
  const wall = material(recipe.wall === "brick" ? "brick" : "ashlar", recipe.wallColour, { snow: 0.5 });
  const paint = material("wood", recipe.paint).colour;
  const pieces: Piece[] = [], lights: ModelLight[] = [];
  const add = (mesh: string, at: Vec3, options: Partial<Piece> = {}) =>
    pieces.push({
      mesh, at, turn: 0, scale: 1, wall: TRIM, paint, seed: Math.floor(random() * 90), lit: false, shadow: false, ...options,
    });
  const parts: Part[] = [
    box([width / 2, depth / 2, 0], [width, depth, height + (recipe.crown === "parapet" ? 0 : 4)], wall),
    box([width / 2, depth / 2, 0], [width + 2.4, depth + 2.4, PLINTH - 4], PLINTH_STONE),
    ...parapet(width, depth, height, wall),
  ];

  // Doors stand at one end, on the balconies. In a triplex, the top flat has its own door on the first balcony.
  const doorAt = (wide - 0.75) * BAY, balconyFrom = (wide - 2.75) * BAY, balconyTo = width - 6;
  for (let storey = 0; storey < storeys; storey++) {
    const floor = PLINTH + storey * STOREY, doors = storey === 1 && storeys === 3 ? [doorAt, doorAt - BAY] : [doorAt];
    for (const along of doors) add("plex-door", front(along, 0, floor), { lit: random() < 0.3 });
    const windows = [0.95, 2.45];
    if (doors.length === 1) windows.push(wide - 2);
    for (const bay of windows) {
      const lit = random() < 0.3;
      add("plex-window", front(bay * BAY, 0, floor + 24), { lit });
      if (lit) lights.push({ kind: "window", at: front(bay * BAY, 18, floor + 24 + WINDOW.height / 2) });
    }
    if (storey > 0) parts.push(...balcony(front, balconyFrom, balconyTo, floor, storey === 1));
  }
  parts.push(...stoop(front, doorAt));
  const { parts: stairs, solids } = recipe.stairs === "curved"
    ? curvedStairs(front, balconyFrom, PLINTH + STOREY) : straightStairs(front, balconyFrom, PLINTH + STOREY);
  parts.push(...stairs);

  if (recipe.crown === "cornice") {
    for (let bay = 0; bay < wide; bay++) add("plex-cornice", [(bay + 0.5) * BAY, depth, height + PARAPET - 12], { shadow: true });
  } else {
    parts.push(box([width / 2, depth - 4, height + PARAPET], [70, 8, 22], wall), box([width / 2, depth - 4, height + PARAPET + 22], [76, 13, 4], COPING));
    add("plex-medallion", [width / 2, depth, height + PARAPET - 6]);
    parts.push(box([width / 2, depth + 1, height - 6], [width, 6, 5], COPING));
  }
  const back = backOfHouse(wide, storeys);
  parts.push(...back.parts);
  for (const { mesh, at } of back.pieces) add(mesh, at, { turn: Math.PI, lit: random() < 0.25 });
  add("chimney", [width * 0.3, depth * 0.35, height + 10], { shadow: true });
  add(roofName(name), [0, 0, 0], { shadow: true });
  const roof = (step: number) => flatRoof(width, depth, height, recipe.seed, step, season);
  return { model: { parts, pieces, lights, footprint: recipe.bays, solids: [...solids, ...back.solids] }, roof: { fine: roof(9), rough: roof(24) } };
}

function parapet(width: number, depth: number, height: number, wall: Material): Part[] {
  const sides: readonly (readonly [Vec3, readonly [number, number]])[] = [
    [[width / 2, depth - 4, 0], [width, 8]], [[width / 2, 4, 0], [width, 8]],
    [[4, depth / 2, 0], [8, depth - 16]], [[width - 4, depth / 2, 0], [8, depth - 16]],
  ];
  return sides.flatMap(([[x, y], [wide, deep]]) => [
    box([x, y, height], [wide, deep, PARAPET], wall), box([x, y, height + PARAPET], [wide + 4, deep + 4, 4], COPING),
  ]);
}

/** Bars and a handrail from one point to another. */
function railing(from: Vec3, to: Vec3, gap = GUARD_GAP, made: Material = IRON): Part[] {
  const count = Math.max(Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / gap), 1);
  const raised = ([x, y, z]: Vec3, up: number): Vec3 => [x, y, z + up];
  const parts = [
    rod(raised(from, BALCONY.rail), raised(to, BALCONY.rail), 1.3, 1.3, made), rod(raised(from, 3), raised(to, 3), 0.8, 0.8, made),
  ];
  for (let i = 0; i <= count; i++) {
    const share = i / count, foot = from.map((value, axis) => value + (to[axis]! - value) * share) as unknown as Vec3;
    const isPost = i === 0 || i === count;
    parts.push(rod(foot, raised(foot, BALCONY.rail + (isPost ? 3 : 0)), isPost ? 1.4 : 0.55, isPost ? 1.4 : 0.55, made));
  }
  return parts;
}

/** Windows, back doors, and wooden galleries on posts, one above the other. The back looks towards -y. */
function backOfHouse(wide: number, storeys: number) {
  const depth = GALLERY_DEPTH, from = 0.4 * BAY, to = (wide - 1.4) * BAY, parts: Part[] = [], pieces: { mesh: string; at: Vec3 }[] = [];
  for (let storey = 0; storey < storeys; storey++) {
    const floor = PLINTH + storey * STOREY;
    pieces.push({ mesh: "plex-door", at: [1.6 * BAY, 0, floor] });
    for (const bay of [3, wide - 0.8]) pieces.push({ mesh: "plex-window", at: [bay * BAY, 0, floor + 24] });
    const out = -depth + 2, middle = (from + to) / 2;
    parts.push(box([middle, -depth / 2, floor - 5], [to - from, depth, 5], GALLERY_FLOOR));
    if (storey > 0) for (const [a, b] of [[[from, out], [to, out]], [[from, -1], [from, out]], [[to, -1], [to, out]]] as const) {
      parts.push(...railing([...a, floor], [...b, floor], 13, GALLERY));
    }
  }
  const eaves = PLINTH + storeys * STOREY - 12;
  parts.push(box([(from + to) / 2, -depth / 2 - 2, eaves], [to - from + 8, depth + 6, 4], GALLERY_ROOF));
  for (const x of [from, (from + to) / 2, to]) parts.push(box([x, -depth + 2, 0], [5, 5, eaves], GALLERY));
  const count = Math.ceil((to - from) / depth);
  const solids = Array.from({ length: count }, (_, i): Vec3 => [from + ((i + 0.5) / count) * (to - from), -depth / 2, depth / 2]);
  return { parts, pieces, solids };
}

function balcony(front: OnFront, from: number, to: number, floor: number, hasStairs: boolean): Part[] {
  const { depth, thickness } = BALCONY, middle = (from + to) / 2, length = to - from;
  const parts = [
    box(front(middle, depth / 2, floor - thickness), [length, depth, thickness], FLOOR),
    box(front(middle, depth, floor - thickness - 3), [length + 3, 3, thickness + 3], IRON),
    ...railing(front(from, depth - 1, floor), front(to, depth - 1, floor)),
    ...railing(front(to, 1, floor), front(to, depth - 1, floor)),
  ];
  if (!hasStairs) parts.push(...railing(front(from, 1, floor), front(from, depth - 1, floor)));
  for (const along of [from + 6, to - 6]) {
    parts.push(rod(front(along, 0, floor - 34), front(along, depth - 10, floor - thickness), 1.8, 1.8, IRON));
  }
  return parts;
}

/** A few steps up to the door on the ground floor. */
function stoop(front: OnFront, along: number): Part[] {
  return [0, 1, 2].map((step) => box(front(along, 9 + step * 9, 0), [2 * DOOR.half + 14, 18 + step * 18, PLINTH - step * RISE], COPING));
}

interface Step {
  readonly along: number;
  readonly out: number;
  /** The way up, in radians. At 0 it goes along the front, and at a quarter turn out from it. */
  readonly heading: number;
}

/** Stairs up to the left end of the balcony, over a path that gives the place of each step from 0 at the foot to 1. */
function stairs(front: OnFront, top: number, path: (share: number) => Step): { parts: Part[]; solids: Vec3[] } {
  const count = Math.round(top / RISE), rise = top / count, parts: Part[] = [], solids: Vec3[] = [];
  const edge = ({ along, out, heading }: Step, side: number, up: number) =>
    front(along - Math.sin(heading) * side, out + Math.cos(heading) * side, up);
  for (let i = 0; i < count; i++) {
    const step = path((i + 0.5) / count), next = path(Math.min((i + 1.5) / count, 1)), up = (i + 1) * rise;
    const [x, y] = edge(step, 0, 0), [ax, ay] = edge(step, 1, 0), yaw = Math.atan2(ay - y, ax - x) - Math.PI / 2;
    parts.push(
      box([x, y, up - 2], [10.5, STAIR_WIDTH, 2], TREAD, [yaw, 0, 0]),
      ball([x, y, up + 0.2], [4.2, STAIR_WIDTH * 0.36, 1.3], SETTLED_SNOW),
    );
    for (const side of [-1, 1]) {
      const here = edge(step, (side * STAIR_WIDTH) / 2, up), there = edge(next, (side * STAIR_WIDTH) / 2, Math.min(up + rise, top));
      const raise = ([a, b, c]: Vec3, by: number): Vec3 => [a, b, c + by];
      parts.push(rod(raise(here, -4), raise(there, -4), 2, 2, IRON), rod(raise(here, BALCONY.rail), raise(there, BALCONY.rail), 1.3, 1.3, IRON));
      parts.push(rod(here, raise(here, BALCONY.rail), i === 0 ? 1.8 : 0.6, i === 0 ? 1.8 : 0.6, IRON));
    }
    if (i % 3 === 0) solids.push([x, y, STAIR_WIDTH / 2]);
  }
  return { parts, solids };
}

/** From the street straight towards the house, then a quarter turn onto the balcony. */
function curvedStairs(front: OnFront, balconyFrom: number, top: number) {
  const bend = 34, landing = BALCONY.depth / 2, straight = 72, turn = (bend * Math.PI) / 2, left = balconyFrom - bend;
  return stairs(front, top, (share) => {
    const walked = share * (straight + turn);
    if (walked < straight) return { along: left, out: landing + bend + straight - walked, heading: -Math.PI / 2 };
    const angle = (walked - straight) / bend;
    return { along: balconyFrom - bend * Math.cos(angle), out: landing + bend - bend * Math.sin(angle), heading: angle - Math.PI / 2 };
  });
}

/** Along the front of the house. */
function straightStairs(front: OnFront, balconyFrom: number, top: number) {
  const length = Math.min(130, balconyFrom - 6);
  return stairs(front, top, (share) => ({ along: balconyFrom - (1 - share) * length, out: BALCONY.depth / 2 + 4, heading: 0 }));
}

/** A flat tarred roof. In winter, snow lies on it, blown into drifts along the parapet. */
function flatRoof(width: number, depth: number, height: number, seed: number, step: number, season: Season): MeshData {
  const columns = Math.ceil((width - 12) / step), rows = Math.ceil((depth - 12) / step);
  const surface = (x: number, y: number) => {
    if (season === "summer") return height + 5 + noise(x * 0.03, y * 0.03 + seed, 3) * 1.5;
    const edge = Math.min(x - 6, width - 6 - x, y - 6, depth - 6 - y);
    return height + 4 + noise(x * 0.02 + seed * 5, y * 0.02, 3) * 9 + noise(x * 0.09, y * 0.09 + seed, 6) * 2 + 9 * Math.exp(-edge / 14);
  };
  const positions: number[] = [], normals: number[] = [], materials: number[] = [], indices: number[] = [];
  for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
    const x = 6 + ((width - 12) * column) / columns, y = 6 + ((depth - 12) * row) / rows;
    const dx = (surface(x + 2, y) - surface(x - 2, y)) / 4, dy = (surface(x, y + 2) - surface(x, y - 2)) / 4;
    const length = Math.hypot(dx, dy, 1);
    positions.push(x, y, surface(x, y));
    normals.push((-dx / length) * 127, (-dy / length) * 127, 127 / length);
    materials.push(season === "summer" ? TAR : surface(x, y) < height + 5.5 ? SLATE : SNOW);
    if (row === rows || column === columns) continue;
    const a = row * (columns + 1) + column, b = a + columns + 1;
    indices.push(a, a + 1, b, a + 1, b + 1, b);
  }
  return {
    positions: new Float32Array(positions), normals: new Int8Array(normals), materials: new Uint8Array(materials),
    shade: new Uint8Array(materials.length).fill(235), indices: new Uint32Array(indices),
  };
}

