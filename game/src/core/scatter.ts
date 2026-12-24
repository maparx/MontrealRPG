import { TAU } from "./numbers.ts";
import { type GroundGrid, type PlaceFile, type Placement, isBlocked, surfaceAt } from "./place.ts";
import { pick, seededRandom } from "./random.ts";
import { CELL } from "./units.ts";

/** Spreads small things over the ground, such as straw and stones. The same seed gives the same result. */
export function scatter(grid: GroundGrid, { seed, wildSurfaces, rules }: PlaceFile["scatter"]): Placement[] {
  const random = seededRandom(seed);
  const placements: Placement[] = [];
  const reach = 0.9 * CELL;
  for (const rule of rules) {
    // Try every square on average `perSquare` times, and keep the tries that land in the right kind of spot.
    const tries = Math.round(grid.width * grid.depth * rule.perSquare);
    for (let i = 0; i < tries; i++) {
      const x = random() * grid.width * CELL, y = random() * grid.depth * CELL;
      const model = pick(random, rule.models), turn = random() * TAU;
      if (isBlocked(grid, x, y)) continue;
      const byWall =
        isBlocked(grid, x + reach, y) || isBlocked(grid, x - reach, y) ||
        isBlocked(grid, x, y + reach) || isBlocked(grid, x, y - reach);
      const spot = byWall ? "wall" : wildSurfaces.includes(surfaceAt(grid, x, y)) ? "wild" : "open";
      if (spot === rule.where) placements.push({ model, at: [x, y], turn });
    }
  }
  return placements;
}
