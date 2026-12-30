import type { Vec3 } from "./matrix.ts";
import { type Terrain, landAt, steepnessOf } from "./terrain.ts";
import { CELL } from "./units.ts";

/** What the ground is made of. Each one uses a pattern that the engine can draw, with its own settings. */
export interface GroundSurface {
  readonly pattern: string;
  /** Multiplies the colours of the pattern. */
  readonly tint: Vec3;
  /** 0 keeps snow off, 1 lets it settle. */
  readonly holdsSnow: number;
  /** Added to the amount of snow in the weather. */
  readonly extraSnow: number;
  /** How wet and muddy the low places get, from 0 to 1. */
  readonly wetness: number;
  /** Keeps a straight line where it meets other surfaces. */
  readonly hardEdge: boolean;
  /** Lays paving, a kerb and a gutter along the buildings. */
  readonly pavement: boolean;
  /** Fallen leaves: their colour, and how many there are from 0 to 1. */
  readonly litter?: readonly [number, number, number, number];
  /** Metres above the land at which a body stands. Without it, the body stands on the painted stones and snow. */
  readonly lift?: number;
}

const QUARTER = Math.PI / 2;

export interface Placement {
  readonly model: string;
  /** Metres along x and y to the origin of the model. */
  readonly at: readonly [number, number];
  /** Radians, counterclockwise on the map. */
  readonly turn: number;
}

/** Still water with a level surface. It fills the land below its level inside the area. */
export interface Water {
  /** Metres: the corner with the lowest x and y, and the size along x and y. */
  readonly at: readonly [number, number];
  readonly size: readonly [number, number];
  /** Metres. */
  readonly level: number;
}

export interface ScatterRule {
  readonly models: readonly string[];
  /** `wall` is next to a building, `wild` is one of the listed surfaces, `open` is the rest. */
  readonly where: "wall" | "wild" | "open";
  readonly perSquare: number;
}

export interface PlaceFile {
  readonly ground: {
    /** One letter for each surface. */
    readonly legend: Readonly<Record<string, string>>;
    /** The surface beyond the edge of the map. */
    readonly outside: string;
    /** One letter per ground square. The first row is the top of the map, where y is highest. */
    readonly rows: readonly string[];
    /** The height of each corner of the squares in centimetres, with the top of the map first. Without it, the map is flat. */
    readonly heights?: readonly (readonly number[])[];
  };
  readonly water?: readonly Water[];
  /** `at` is the spot of a small thing, and for a building the corner of its ground with the lowest x and y. */
  readonly models: readonly { readonly model: string; readonly at: readonly [number, number]; readonly turn?: number }[];
  readonly scatter: {
    readonly seed: number;
    readonly wildSurfaces: readonly string[];
    readonly rules: readonly ScatterRule[];
  };
}

/** The ground as a grid of squares. Square 0 has its corner at the origin. */
export interface GroundGrid extends Terrain {
  /** Names of the surfaces, in the order of the numbers in `surface`. */
  readonly surfaces: readonly string[];
  readonly surface: Uint8Array;
  /** 1 where a building stands. */
  readonly blocked: Uint8Array;
  readonly outside: number;
}

/**
 * Where a building's own origin comes to lie, so that it covers the ground from the corner `at` with the lowest x and y.
 * Buildings stand square to the map, so they turn by whole quarters.
 */
export function standBuilding([wide, deep]: readonly [number, number], [x, y]: readonly [number, number], turn: number): {
  readonly origin: readonly [number, number]; readonly size: readonly [number, number]; readonly turn: number;
} {
  const quarters = Math.round(turn / QUARTER), side = ((quarters % 4) + 4) % 4;
  if (Math.abs(turn - quarters * QUARTER) > 0.001) throw new RangeError("A building can only turn by whole quarters");
  const [dx, dy] = ([[0, 0], [deep, 0], [wide, deep], [0, wide]] as const)[side]!;
  return { origin: [x + dx * CELL, y + dy * CELL], size: side % 2 === 0 ? [wide, deep] : [deep, wide], turn: side * QUARTER };
}

/** Turns the letters of a map into numbers, and marks the squares that buildings cover. */
export function readGround(
  file: PlaceFile, footprintOf: (model: string) => readonly [number, number] | undefined,
): GroundGrid {
  const { legend, outside, rows } = file.ground;
  const surfaces = [...new Set([...Object.values(legend), outside])];
  const width = rows[0]?.length ?? 0, depth = rows.length;
  if (width === 0) throw new RangeError("The map is empty");
  const heights = readHeights(file.ground.heights, width, depth);
  const surface = new Uint8Array(width * depth), blocked = new Uint8Array(width * depth);
  rows.forEach((row, fromTop) => {
    if (row.length !== width) throw new RangeError(`Map row ${fromTop + 1} has ${row.length} squares instead of ${width}`);
    [...row].forEach((letter, x) => {
      const name = legend[letter];
      if (name === undefined) throw new RangeError(`The legend has no letter "${letter}"`);
      surface[(depth - 1 - fromTop) * width + x] = surfaces.indexOf(name);
    });
  });
  for (const { model, at, turn = 0 } of file.models) {
    const footprint = footprintOf(model);
    if (!footprint) continue;
    const { size } = standBuilding(footprint, at, turn);
    const left = at[0] / CELL, bottom = at[1] / CELL;
    if (!Number.isInteger(left) || !Number.isInteger(bottom)) {
      throw new RangeError(`"${model}" must stand on a multiple of ${CELL} metres`);
    }
    for (let y = bottom; y < bottom + size[1]; y++) for (let x = left; x < left + size[0]; x++) {
      if (x < 0 || y < 0 || x >= width || y >= depth) throw new RangeError(`"${model}" reaches past the edge of the map`);
      if (steepnessOf({ width, depth, heights }, x, y) > 0) throw new RangeError(`"${model}" must stand on level ground`);
      blocked[y * width + x] = 1;
    }
  }
  return { width, depth, heights, surfaces, surface, blocked, outside: surfaces.indexOf(outside) };
}

function readHeights(rows: PlaceFile["ground"]["heights"], width: number, depth: number): Float32Array {
  const heights = new Float32Array((width + 1) * (depth + 1));
  if (!rows) return heights;
  if (rows.length !== depth + 1 || rows.some((row) => row.length !== width + 1)) {
    throw new RangeError(`A map of ${width} by ${depth} squares needs ${width + 1} by ${depth + 1} heights`);
  }
  rows.forEach((row, fromTop) => heights.set(row.map((value) => value / 100), (depth - fromTop) * (width + 1)));
  return heights;
}

/** What stops a body. `steepest` is in metres per metre, and `deepestWade` in metres. */
export interface WalkLimits {
  readonly steepest: number;
  readonly deepestWade: number;
}

/** Also blocks the squares that are too steep to walk on, or too deep under water. */
export function blockWildLand(
  grid: GroundGrid, water: readonly Water[], { steepest, deepestWade }: WalkLimits,
): GroundGrid {
  const blocks = (value: number, i: number) => {
    const column = i % grid.width, row = Math.floor(i / grid.width);
    const x = (column + 0.5) * CELL, y = (row + 0.5) * CELL;
    return value === 1 || steepnessOf(grid, column, row) > steepest ||
      water.some(({ at, size, level }) => x > at[0] && x < at[0] + size[0] && y > at[1] && y < at[1] + size[1] &&
        level - landAt(grid, x, y) > deepestWade);
  };
  return { ...grid, blocked: grid.blocked.map((value, i) => (blocks(value, i) ? 1 : 0)) };
}

/** Whether something stands at this point, or it lies outside the map. */
export function isBlocked(grid: GroundGrid, x: number, y: number): boolean {
  const column = Math.floor(x / CELL), row = Math.floor(y / CELL);
  if (column < 0 || row < 0 || column >= grid.width || row >= grid.depth) return true;
  return grid.blocked[row * grid.width + column] === 1;
}

export function surfaceAt(grid: GroundGrid, x: number, y: number): string {
  const column = Math.floor(x / CELL), row = Math.floor(y / CELL);
  const inside = column >= 0 && row >= 0 && column < grid.width && row < grid.depth;
  return grid.surfaces[inside ? grid.surface[row * grid.width + column]! : grid.outside]!;
}
