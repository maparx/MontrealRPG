import { CELL } from "../core/units.ts";
import { type View, groundInView, isInView } from "./view.ts";

export const TILE = 8; // Ground squares along each side of a painted tile.
const OUTSIDE = 3; // Tiles painted past the edge of the map.
const AHEAD = 2.5; // Metres around the picture in which tiles are painted before they are needed.

const REACH = 0.72; // Tiles from the middle of a tile to its corner, and a little for the height of the stones.

/** Column and row. */
export type TilePlace = readonly [number, number];

export interface TilePlan {
  /** The tiles to draw. When they do not all fit in memory, these are the ones nearest to the camera. */
  readonly visible: readonly TilePlace[];
  /** Tiles that come into view if the camera moves on, the nearest first. */
  readonly soon: readonly TilePlace[];
}

/** Decides which tiles a view needs. `most` is how many fit in memory. */
export function planTiles(view: View, size: { readonly width: number; readonly depth: number }, most: number): TilePlan {
  const { low, high } = groundInView(view), length = TILE * CELL;
  const range = (axis: 0 | 1, squares: number) => [
    Math.max(Math.floor((low[axis] - AHEAD) / length), -OUTSIDE),
    Math.min(Math.floor((high[axis] + AHEAD) / length), Math.ceil(squares / TILE) + OUTSIDE - 1),
  ] as const;
  const [left, right] = range(0, size.width), [bottom, top] = range(1, size.depth);
  const overlaps = (axis: 0 | 1, at: number) => at * length <= high[axis] && (at + 1) * length >= low[axis];
  const visible: { readonly tile: TilePlace; readonly away: number }[] = [], soon: typeof visible = [];
  for (let y = bottom; y <= top; y++) for (let x = left; x <= right; x++) {
    const middle = [(x + 0.5) * length, (y + 0.5) * length, 0] as const;
    const entry = { tile: [x, y] as const, away: Math.hypot(middle[0] - view.eye[0], middle[1] - view.eye[1]) };
    if (overlaps(0, x) && overlaps(1, y) && isInView(view.matrix, middle, length * REACH)) visible.push(entry);
    else if (isInView(view.matrix, middle, length * REACH + AHEAD)) soon.push(entry);
  }
  const nearest = (entries: typeof visible, count: number) =>
    entries.sort((a, b) => a.away - b.away).slice(0, Math.max(count, 0)).map(({ tile }) => tile);
  return { visible: nearest(visible, most), soon: nearest(soon, most - visible.length) };
}
