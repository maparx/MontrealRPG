import houses from "../../content/models/houses.json" with { type: "json" };
import type { PlaceFile } from "../core/place.ts";
import { type Random, pick, seededRandom } from "../core/random.ts";
import { CELL } from "../core/units.ts";

// Lays out 500 by 500 metres of streets with the houses that we have, to prove that a large map works.

export const TEST_AREA_SIZE = 400; // ground squares along each side
const BLOCK = 32; // ground squares from one street to the next
const ROAD = 5, PAVEMENT = 2;
const EDGE = 8; // ground squares without houses around the map

type Models = { model: string; at: [number, number]; turn?: number }[];

export function makeTestArea(scatter: PlaceFile["scatter"], seed = 5): PlaceFile {
  const random = seededRandom(seed), size = TEST_AREA_SIZE, models: Models = [];
  const isRoad = (at: number) => at % BLOCK < ROAD;
  const isPavement = (at: number) => at % BLOCK < ROAD + PAVEMENT || at % BLOCK >= BLOCK - PAVEMENT;
  const rows = Array.from({ length: size }, (_, fromTop) => Array.from({ length: size }, (_, x) => {
    const y = size - 1 - fromTop;
    return isRoad(x) || isRoad(y) ? "c" : isPavement(x) || isPavement(y) ? "f" : "s";
  }).join(""));
  for (let y = 0; y + BLOCK <= size; y += BLOCK) for (let x = 0; x + BLOCK <= size; x += BLOCK) fillBlock(models, x, y, random);
  return { ground: { legend: { c: "cobble", f: "flagstone", s: "snowy-soil" }, outside: "snowy-soil", rows }, models, scatter };
}

/** Houses stand along the upper street of a block. The rest is a yard with trees. */
function fillBlock(models: Models, left: number, bottom: number, random: Random): void {
  const sizes = houses as unknown as Readonly<Record<string, { readonly bays: readonly [number, number] }>>;
  const add = (model: string, x: number, y: number, turn = 0) => models.push({ model, at: [x * CELL, y * CELL], turn });
  const first = left + ROAD + PAVEMENT, last = left + BLOCK - PAVEMENT, top = bottom + BLOCK - PAVEMENT;
  const inside = (value: number) => value >= EDGE && value < TEST_AREA_SIZE - EDGE;
  let x = first;
  while (inside(x)) {
    const model = pick(random, ["row-house", "row-house", "corner-house", "end-house"]), [width, depth] = sizes[model]!.bays;
    if (x + width > last) break;
    if (inside(top - depth)) add(model, x, top - depth);
    x += width + (random() < 0.25 ? 2 : 0);
  }
  for (const along of [first + 2, first + 12]) {
    add("street-lamp", along, bottom + ROAD + 0.6);
    add("street-lamp", left + ROAD + 0.6, bottom + along - left);
  }
  for (let i = 0; i < 4; i++) add("tree", first + 2 + random() * 18, bottom + ROAD + PAVEMENT + 2 + random() * 8, random() * 6);
  for (const model of ["bench", "barrel", "barrel", "crate"]) {
    add(model, first + random() * 20, bottom + ROAD + PAVEMENT + random() * 0.8, random() * 6);
  }
}
