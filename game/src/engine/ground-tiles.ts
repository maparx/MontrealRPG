import { clamp } from "../core/numbers.ts";
import type { GroundGrid } from "../core/place.ts";
import type { Terrain } from "../core/terrain.ts";
import { CELL } from "../core/units.ts";
import { FARTHEST, type View, createGroundSearch, createViewTest } from "./view.ts";

export const TILE = 8; // Ground squares along each side of one of the smallest painted tiles.
const AHEAD = 2.5; // Metres around the picture in which tiles are painted before they are needed.

const REACH = 0.72; // Tiles from the middle of a tile to its corner, and a little for the height of the stones.

const SPREAD = 3; // Ground squares around a change that look different, because paving and snow follow the walls.

/** Each level has tiles twice as wide as the one before. Large tiles hold the same number of pixels, for ground far away. */
export const TOP_LEVEL = 6;
const SHARP = 0.4; // A tile is divided while its width is more than this share of its distance.
const ROOM_FOR_LARGEST = 4; // The largest tiles around the camera stay painted, and stand in for others.

/** Column, row and level. */
export type TilePlace = readonly [number, number, number];

export interface TilePlan {
  /** The tiles that cover the ground in the picture, the nearest first. */
  readonly visible: readonly TilePlace[];
  /** Tiles that come into view if the camera moves on, the nearest first, and then the largest tiles. */
  readonly soon: readonly TilePlace[];
}

/** The land, with the lowest and highest point of each tile, so that tiles on a hill are found as well. */
export interface TiledLand {
  /** The lowest and highest point of a tile, in metres. Outside the map, the height of the edge goes on. */
  readonly rangeOf: (tile: TilePlace) => readonly [number, number];
}

/** Metres along each side of a tile. */
export const widthOf = (level: number) => TILE * CELL * 2 ** level;

export const parentOf = ([column, row, level]: TilePlace): TilePlace => [Math.floor(column / 2), Math.floor(row / 2), level + 1];

export function measureTiles({ width, depth, heights }: Terrain): TiledLand {
  const ranges = new Map<string, readonly [number, number]>();
  const measure = ([column, row, level]: TilePlace): readonly [number, number] => {
    const squares = TILE * 2 ** level, corner = (at: number, last: number) => clamp(at * squares, 0, last);
    let low = Infinity, high = -Infinity;
    for (let y = corner(row, depth); y <= corner(row + 1, depth); y++) {
      for (let x = corner(column, width); x <= corner(column + 1, width); x++) {
        const height = heights[y * (width + 1) + x]!;
        low = Math.min(low, height);
        high = Math.max(high, height);
      }
    }
    return [low, high];
  };
  const rangeOf = (tile: TilePlace) => {
    const key = String(tile);
    let range = ranges.get(key);
    if (!range) ranges.set(key, (range = measure(tile)));
    return range;
  };
  return { rangeOf };
}

interface Seen {
  readonly tile: TilePlace;
  /** Metres from the camera to the nearest point of the tile. */
  readonly away: number;
  /** The width of the tile for each metre of distance. */
  readonly coarseness: number;
}

/** Decides which tiles a view needs, up to `reach` metres ahead. `most` is how many fit in memory. */
export function planTiles(view: View, land: TiledLand, most: number, reach = FARTHEST): TilePlan {
  const largest = findLargest(view, reach), room = most - ROOM_FOR_LARGEST;
  const visible = divide(view, land, largest, room, reach, 0), shown = new Set(visible.map(({ tile }) => String(tile)));
  const around = divide(view, land, largest, most, reach, AHEAD).filter(({ tile }) => !shown.has(String(tile)));
  const soon = around.slice(0, Math.max(room - visible.length, 0)).map(({ tile }) => tile);
  const planned = new Set([...shown, ...soon.map(String)]);
  const { eye: [x, y] } = view, width = widthOf(TOP_LEVEL);
  const middleAway = ([column, row]: TilePlace) => Math.hypot((column + 0.5) * width - x, (row + 0.5) * width - y);
  const base = largest.filter((tile) => !planned.has(String(tile))).sort((a, b) => middleAway(a) - middleAway(b));
  return { visible: visible.map(({ tile }) => tile), soon: [...soon, ...base.slice(0, ROOM_FOR_LARGEST)] };
}

/** The largest tiles that lie within reach, seen or not. */
function findLargest({ eye }: View, reach: number): TilePlace[] {
  const range = (axis: 0 | 1) => [-reach, reach].map((way) => Math.floor((eye[axis] + way) / widthOf(TOP_LEVEL))) as [number, number];
  const [left, right] = range(0), [bottom, top] = range(1), tiles: TilePlace[] = [];
  for (let y = bottom; y <= top; y++) for (let x = left; x <= right; x++) tiles.push([x, y, TOP_LEVEL]);
  return tiles;
}

/** Divides the largest tiles until each is sharp enough for its distance, or until there are `most`. The nearest come first. */
function divide(
  view: View, land: TiledLand, largest: readonly TilePlace[], most: number, reach: number, margin: number,
): Seen[] {
  const isSeen = createViewTest(view.matrix), findGround = createGroundSearch(view, reach), { eye } = view;
  const look = (tile: TilePlace): Seen[] => {
    const [column, row, level] = tile, width = widthOf(level), [lowest, highest] = land.rangeOf(tile), rise = (highest - lowest) / 2;
    const low = [column * width, row * width] as const;
    if (!isSeen([low[0] + width / 2, low[1] + width / 2, lowest + rise], Math.hypot(width * REACH, rise) + margin)) return [];
    const box = findGround(lowest, highest);
    const overlaps = (axis: 0 | 1) => low[axis] <= box.high[axis] + margin && low[axis] + width >= box.low[axis] - margin;
    if (!overlaps(0) || !overlaps(1)) return [];
    const gap = (value: number, from: number, to: number) => Math.max(from - value, value - to, 0);
    const away = Math.hypot(gap(eye[0], low[0], low[0] + width), gap(eye[1], low[1], low[1] + width), gap(eye[2], lowest, highest));
    return [{ tile, away, coarseness: width / Math.max(away, 1) }];
  };
  const done: Seen[] = [], open = largest.flatMap(look);
  while (open.length > 0) {
    // The coarsest goes first, so that a lack of memory is spread over the whole picture.
    const next = open.reduce((a, b) => (b.coarseness > a.coarseness ? b : a));
    open.splice(open.indexOf(next), 1);
    const [column, row, level] = next.tile;
    if (level > 0 && next.coarseness > SHARP) {
      const parts = [[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([x, y]) => look([column * 2 + x!, row * 2 + y!, level - 1]));
      if (open.length + done.length + parts.length <= most) {
        open.push(...parts);
        continue;
      }
    }
    done.push(next);
  }
  return done.sort((a, b) => a.away - b.away);
}

/** The smallest tiles, as "column,row", that look different after a change of the map. Both maps have the same size. */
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
