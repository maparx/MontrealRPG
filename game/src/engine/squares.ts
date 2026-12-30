import type { Placement } from "../core/place.ts";
import type { Camera } from "./look.ts";
import { type View, createViewTest, groundInView } from "./view.ts";

/** Metres along each side of a square of the map. Everything that stands in one is loaded and removed together. */
export const SQUARE = 15;

// Distances from the point that the camera looks at, as a multiple of the distance of the camera.
const NEEDED = 1.3; // reaches past the picture, for tall houses and shadows that fall into it
const SOON = 2;
const KEPT = 2.6;

// Metres around the part of the map that shows in the picture.
const BESIDE = 6;
const KEPT_BESIDE = 20;

export interface Square {
  readonly key: string;
  readonly column: number;
  readonly row: number;
  readonly placements: readonly NumberedPlacement[];
}

export interface NumberedPlacement extends Placement {
  /** Its place in the list of the whole map. */
  readonly number: number;
}

export function divideIntoSquares(placements: readonly Placement[]): Square[] {
  const squares = new Map<string, Square & { readonly placements: NumberedPlacement[] }>();
  placements.forEach((placement, number) => {
    const column = Math.floor(placement.at[0] / SQUARE), row = Math.floor(placement.at[1] / SQUARE), key = `${column},${row}`;
    let square = squares.get(key);
    if (!square) squares.set(key, (square = { key, column, row, placements: [] }));
    square.placements.push({ ...placement, number });
  });
  return [...squares.values()];
}

export interface SquarePlan {
  /** Squares that the picture needs now. */
  readonly needed: readonly Square[];
  /** Squares that the picture may need soon, the nearest first. */
  readonly soon: readonly Square[];
  /** Other squares that show in the distance, the nearest first. */
  readonly distant: readonly Square[];
  /** Whether a loaded square is so far away that it can go. It is larger than `soon`, so that no square comes and goes. */
  readonly isFar: (square: Square) => boolean;
}

/** `sight` is how many metres ahead things are drawn. */
export function planSquares(
  squares: readonly Square[], { target: [x, y, z], distance }: Camera, view: View, sight: number,
): SquarePlan {
  const away = ({ column, row }: Square) => {
    const gap = (value: number, first: number) => Math.max(first * SQUARE - value, value - (first + 1) * SQUARE, 0);
    return Math.hypot(gap(x, column), gap(y, row)) / distance;
  };
  const isSeen = createViewTest(view.matrix), { low, high } = groundInView(view, z, z, sight);
  const shows = ({ column, row }: Square, margin: number) =>
    (column + 1) * SQUARE >= low[0] - margin && column * SQUARE <= high[0] + margin &&
    (row + 1) * SQUARE >= low[1] - margin && row * SQUARE <= high[1] + margin &&
    isSeen([(column + 0.5) * SQUARE, (row + 0.5) * SQUARE, z], SQUARE + margin);
  return {
    needed: squares.filter((square) => away(square) <= NEEDED),
    soon: squares.filter((square) => away(square) > NEEDED && away(square) <= SOON).sort((a, b) => away(a) - away(b)),
    distant: squares.filter((square) => away(square) > SOON && shows(square, BESIDE)).sort((a, b) => away(a) - away(b)),
    isFar: (square) => away(square) > KEPT && !shows(square, KEPT_BESIDE),
  };
}
