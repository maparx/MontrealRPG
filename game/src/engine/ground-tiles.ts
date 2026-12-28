import { clamp } from "../core/numbers.ts";
import type { GroundGrid } from "../core/place.ts";
import type { Terrain } from "../core/terrain.ts";
import { CELL } from "../core/units.ts";
import { type View, createViewTest, groundInView } from "./view.ts";

export const TILE = 8; // Ground squares along each side of a painted tile.
const OUTSIDE = 3; // Tiles painted past the edge of the map.
const AHEAD = 2.5; // Metres around the picture in which tiles are painted before they are needed.

const REACH = 0.72; // Tiles from the middle of a tile to its corner, and a little for the height of the stones.

const SPREAD = 3; // Ground squares around a change that look different, because paving and snow follow the walls.

/** Column and row. */
export type TilePlace = readonly [number, number];

export interface TilePlan {
  /** The tiles to draw. When they do not all fit in memory, these are the ones nearest to the camera. */
  readonly visible: readonly TilePlace[];
  /** Tiles that come into view if the camera moves on, the nearest first. */
  readonly soon: readonly TilePlace[];
}

/** The land, with the lowest and highest point of each tile, so that tiles on a hill are found as well. */
export interface TiledLand {
  readonly width: number;
  readonly depth: number;
  readonly lowest: number;
  readonly highest: number;
  /** The lowest and highest point of a tile, in metres. */
  readonly rangeOf: (column: number, row: number) => readonly [number, number];
}

export function measureTiles({ width, depth, heights }: Terrain): TiledLand {
  const ranges = new Map<number, readonly [number, number]>(), columns = Math.ceil(width / TILE), rows = Math.ceil(depth / TILE);
  let lowest = Infinity, highest = -Infinity;
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    let low = Infinity, high = -Infinity;
    for (let y = row * TILE; y <= Math.min((row + 1) * TILE, depth); y++) {
      for (let x = column * TILE; x <= Math.min((column + 1) * TILE, width); x++) {
        const height = heights[y * (width + 1) + x]!;
        low = Math.min(low, height);
        high = Math.max(high, height);
      }
    }
    ranges.set(row * columns + column, [low, high]);
    lowest = Math.min(lowest, low);
    highest = Math.max(highest, high);
  }
  // Outside the map, the height of the edge goes on.
  const rangeOf = (column: number, row: number) =>
    ranges.get(clamp(row, 0, rows - 1) * columns + clamp(column, 0, columns - 1))!;
  return { width, depth, lowest, highest, rangeOf };
}

/** Decides which tiles a view needs. `most` is how many fit in memory. */
export function planTiles(view: View, land: TiledLand, most: number): TilePlan {
  const { low, high } = groundInView(view, land.lowest, land.highest), length = TILE * CELL;
  const isSeen = createViewTest(view.matrix);
  const range = (axis: 0 | 1, squares: number) => [
    Math.max(Math.floor((low[axis] - AHEAD) / length), -OUTSIDE),
    Math.min(Math.floor((high[axis] + AHEAD) / length), Math.ceil(squares / TILE) + OUTSIDE - 1),
  ] as const;
  const [left, right] = range(0, land.width), [bottom, top] = range(1, land.depth);
  const visible: { readonly tile: TilePlace; readonly away: number }[] = [], soon: typeof visible = [];
  for (let y = bottom; y <= top; y++) for (let x = left; x <= right; x++) {
    const [lowest, highest] = land.rangeOf(x, y), rise = (highest - lowest) / 2;
    const middle = [(x + 0.5) * length, (y + 0.5) * length, lowest + rise] as const;
    const radius = Math.hypot(length * REACH, rise);
    if (!isSeen(middle, radius + AHEAD)) continue;
    const box = groundInView(view, lowest, highest);
    const overlaps = (axis: 0 | 1, at: number) => at * length <= box.high[axis] && (at + 1) * length >= box.low[axis];
    const entry = { tile: [x, y] as const, away: Math.hypot(middle[0] - view.eye[0], middle[1] - view.eye[1]) };
    if (overlaps(0, x) && overlaps(1, y) && isSeen(middle, radius)) visible.push(entry);
    else soon.push(entry);
  }
  const nearest = (entries: typeof visible, count: number) =>
    entries.sort((a, b) => a.away - b.away).slice(0, Math.max(count, 0)).map(({ tile }) => tile);
  return { visible: nearest(visible, most), soon: nearest(soon, most - visible.length) };
}

/** The tiles, as "column,row", that look different after a change of the map. Both maps have the same size. */
export function findChangedTiles(before: GroundGrid, after: GroundGrid): Set<string> {
  const changed = new Set<string>(), tileOf = (square: number) => Math.floor(square / TILE);
  after.surface.forEach((value, i) => {
    if (value === before.surface[i] && after.blocked[i] === before.blocked[i]) return;
    const x = i % after.width, y = Math.floor(i / after.width);
    for (let row = tileOf(y - SPREAD); row <= tileOf(y + SPREAD); row++) {
      for (let column = tileOf(x - SPREAD); column <= tileOf(x + SPREAD); column++) changed.add(`${column},${row}`);
    }
  });
  return changed;
}
