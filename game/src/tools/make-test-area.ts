import houses from "../../content/models/houses.json" with { type: "json" };
import type { PlaceFile, Water } from "../core/place.ts";
import { clamp } from "../core/numbers.ts";
import { type Random, pick, seededRandom } from "../core/random.ts";
import { CELL } from "../core/units.ts";

// Lays out 500 by 500 metres of streets with the houses that we have, to prove that a large map works.

export const TEST_AREA_SIZE = 400; // ground squares along each side
const BLOCK = 32; // ground squares from one street to the next
const ROAD = 5, PAVEMENT = 2;
// The land falls towards the camera, so that the player sees stairs from the front.
const DROP = 2.5; // metres from one street to the next, down a slope in the avenues and down a bank in the yards
const SLOPE = [ROAD + PAVEMENT, 22] as const; // where the avenues fall, in ground squares of a block
const STAIRS = 4, STAIRS_WIDTH = 2; // ground squares
const EDGE = 8; // ground squares without houses around the map

// Some yards have a pond, with a glass pavilion next to it.
const POND = { at: [15, 12.5], size: [5, 3.7], depth: 0.95 } as const; // ground squares and metres
const PAVILION = [23, 12] as const;
const hasPond = (left: number, bottom: number) => ((left * 3 + bottom) / BLOCK) % 4 === 0;

/** 0 in the middle of the pond of a block, and 1 on its edge. */
const fromPond = (x: number, y: number) => Math.hypot((x - POND.at[0]) / POND.size[0], (y - POND.at[1]) / POND.size[1]);

type Models = { model: string; at: [number, number]; turn?: number }[];

export function makeTestArea(scatter: PlaceFile["scatter"], seed = 5): PlaceFile {
  const random = seededRandom(seed), size = TEST_AREA_SIZE, models: Models = [];
  const isRoad = (at: number) => at % BLOCK < ROAD;
  const isPavement = (at: number) => at % BLOCK < ROAD + PAVEMENT || at % BLOCK >= BLOCK - PAVEMENT;
  const stairs = new Set<string>(), water: Water[] = [];
  const heights = Array.from({ length: size + 1 }, (_, y) => Array.from({ length: size + 1 }, (_, x) => {
    const [start, last] = SLOPE, isAvenue = isPavement(x) || isPavement(x - 1), end = isAvenue ? last : last - STAIRS + 1;
    const from = isAvenue ? start : end - 1;
    return (size - Math.floor(y / BLOCK) * BLOCK) / BLOCK * DROP - clamp((y % BLOCK - from) / (end - from), 0, 1) * DROP;
  }));
  for (let y = 0; y + BLOCK <= size; y += BLOCK) for (let x = 0; x + BLOCK <= size; x += BLOCK) {
    const left = x + ROAD + PAVEMENT + 3 + Math.floor(random() * 14), top = y + SLOPE[1] - STAIRS;
    models.push({ model: "stone-stairs", at: [(left + STAIRS_WIDTH / 2) * CELL, (top + STAIRS) * CELL], turn: Math.PI });
    for (let i = 0; i <= STAIRS; i++) for (let j = 0; j <= STAIRS_WIDTH; j++) {
      heights[top + i]![left + j] = ((size - y) / BLOCK - i / STAIRS) * DROP;
      if (i < STAIRS && j < STAIRS_WIDTH) stairs.add(`${left + j},${top + i}`);
    }
  }
  for (let y = 0; y + BLOCK <= size; y += BLOCK) for (let x = 0; x + BLOCK <= size; x += BLOCK) {
    if (!hasPond(x, y)) continue;
    models.push({ model: "glass-pavilion", at: [(x + PAVILION[0]) * CELL, (y + PAVILION[1]) * CELL] });
    const land = ((size - y) / BLOCK) * DROP, [width, depth] = POND.size;
    for (let i = 0; i < BLOCK; i++) for (let j = 0; j < BLOCK; j++) {
      if (fromPond(j, i) < 1) heights[y + i]![x + j] = land - POND.depth * Math.min((1 - fromPond(j, i) ** 2) * 1.5, 1);
    }
    const at = [(x + POND.at[0] - width) * CELL, (y + POND.at[1] - depth) * CELL] as const;
    water.push({ at, size: [2 * width * CELL, 2 * depth * CELL], level: land - 0.15 });
  }
  const isPond = (x: number, y: number) =>
    hasPond(x - (x % BLOCK), y - (y % BLOCK)) && fromPond((x % BLOCK) + 0.5, (y % BLOCK) + 0.5) < 0.9;
  const rows = Array.from({ length: size }, (_, fromTop) => Array.from({ length: size }, (_, x) => {
    const y = size - 1 - fromTop;
    if (stairs.has(`${x},${y}`)) return "t";
    if (isPond(x, y)) return "p";
    return isRoad(x) || isRoad(y) ? "c" : isPavement(x) || isPavement(y) ? "f" : "s";
  }).join(""));
  for (let y = 0; y + BLOCK <= size; y += BLOCK) for (let x = 0; x + BLOCK <= size; x += BLOCK) fillBlock(models, x, y, random);
  const legend = { c: "cobble", f: "flagstone", s: "snowy-soil", t: "steps", p: "pond-bed" };
  const centimetres = heights.reverse().map((row) => row.map((height) => Math.round(height * 100)));
  return { ground: { legend, outside: "snowy-soil", rows, heights: centimetres }, water, models, scatter };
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
  for (let i = 0; i < 4; i++) {
    const x = first + 2 + random() * 18, y = bottom + ROAD + PAVEMENT + 2 + random() * 8, turn = random() * 6;
    const isTaken = fromPond(x - left, y - bottom) < 1.3 || Math.hypot(x - left - PAVILION[0], y - bottom - PAVILION[1]) < 3;
    if (!hasPond(left, bottom) || !isTaken) add("tree", x, y, turn);
  }
  for (const model of ["bench", "barrel", "barrel", "crate"]) {
    add(model, first + random() * 20, bottom + ROAD + PAVEMENT + random() * 0.8, random() * 6);
  }
}
