import { type GroundGrid, isBlocked } from "../core/place.ts";
import { CELL } from "../core/units.ts";

/** A place on the map, in metres. */
export type Spot = readonly [number, number];

/** Everything on a map that stops a body. */
export interface Obstacles {
  /** Squares with buildings, and the edge of the map. */
  readonly grid: GroundGrid;
  /** Round things, such as barrels and lamps. */
  readonly round: readonly { readonly at: Spot; readonly radius: number }[];
}

const ROUNDS = 3; // times that a body is pushed out, for corners between two obstacles

/** Moves a round body. It slides along what is in its way, and never passes through it, however far it moves. */
export function slide(obstacles: Obstacles, from: Spot, move: Spot, radius: number): Spot {
  const parts = Math.max(Math.ceil(Math.hypot(...move) / (radius / 2)), 1);
  let at = from;
  for (let i = 0; i < parts; i++) at = pushOut(obstacles, [at[0] + move[0] / parts, at[1] + move[1] / parts], radius);
  return at;
}

function pushOut({ grid, round }: Obstacles, start: Spot, radius: number): Spot {
  let [x, y] = start;
  const push = (fromX: number, fromY: number, distance: number) => {
    const away = Math.hypot(x - fromX, y - fromY);
    if (away >= distance || away === 0) return;
    x = fromX + ((x - fromX) / away) * distance;
    y = fromY + ((y - fromY) / away) * distance;
  };
  for (let i = 0; i < ROUNDS; i++) {
    for (const other of round) push(other.at[0], other.at[1], other.radius + radius);
    for (let row = Math.floor((y - radius) / CELL); row * CELL < y + radius; row++) {
      for (let column = Math.floor((x - radius) / CELL); column * CELL < x + radius; column++) {
        if (!isBlocked(grid, (column + 0.5) * CELL, (row + 0.5) * CELL)) continue;
        // Push away from the nearest point of the square.
        const nearX = Math.min(Math.max(x, column * CELL), (column + 1) * CELL);
        const nearY = Math.min(Math.max(y, row * CELL), (row + 1) * CELL);
        push(nearX, nearY, radius);
      }
    }
  }
  return [x, y];
}
