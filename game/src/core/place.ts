import type { Vec3 } from "./matrix.ts";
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
}

export interface Placement {
  readonly model: string;
  /** Metres along x and y. */
  readonly at: readonly [number, number];
  /** Radians, counterclockwise on the map. */
  readonly turn: number;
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
  };
  readonly models: readonly { readonly model: string; readonly at: readonly [number, number]; readonly turn?: number }[];
  readonly scatter: {
    readonly seed: number;
    readonly wildSurfaces: readonly string[];
    readonly rules: readonly ScatterRule[];
  };
}

/** The ground as a grid of squares. Square 0 has its corner at the origin. */
export interface GroundGrid {
  readonly width: number;
  readonly depth: number;
  /** Names of the surfaces, in the order of the numbers in `surface`. */
  readonly surfaces: readonly string[];
  readonly surface: Uint8Array;
  /** 1 where a building stands. */
  readonly blocked: Uint8Array;
  readonly outside: number;
}

/** Turns the letters of a map into numbers, and marks the squares that buildings cover. */
export function readGround(
  file: PlaceFile, footprintOf: (model: string) => readonly [number, number] | undefined,
): GroundGrid {
  const { legend, outside, rows } = file.ground;
  const surfaces = [...new Set([...Object.values(legend), outside])];
  const width = rows[0]?.length ?? 0, depth = rows.length;
  if (width === 0) throw new RangeError("The map is empty");
  const surface = new Uint8Array(width * depth), blocked = new Uint8Array(width * depth);
  rows.forEach((row, fromTop) => {
    if (row.length !== width) throw new RangeError(`Map row ${fromTop + 1} has ${row.length} squares instead of ${width}`);
    [...row].forEach((letter, x) => {
      const name = legend[letter];
      if (name === undefined) throw new RangeError(`The legend has no letter "${letter}"`);
      surface[(depth - 1 - fromTop) * width + x] = surfaces.indexOf(name);
    });
  });
  for (const { model, at } of file.models) {
    const footprint = footprintOf(model);
    if (!footprint) continue;
    const left = at[0] / CELL, bottom = at[1] / CELL;
    if (!Number.isInteger(left) || !Number.isInteger(bottom)) {
      throw new RangeError(`"${model}" must stand on a multiple of ${CELL} metres`);
    }
    for (let y = bottom; y < bottom + footprint[1]; y++) for (let x = left; x < left + footprint[0]; x++) {
      if (x < 0 || y < 0 || x >= width || y >= depth) throw new RangeError(`"${model}" reaches past the edge of the map`);
      blocked[y * width + x] = 1;
    }
  }
  return { width, depth, surfaces, surface, blocked, outside: surfaces.indexOf(outside) };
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
