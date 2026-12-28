import block from "../../content/maps/plateau-block.json" with { type: "json" };
import obstacleSizes from "../../content/models/obstacles.json" with { type: "json" };
import triplexes from "../../content/models/triplexes.json" with { type: "json" };
import type { PlayableFile } from "../app/street.ts";
import { clamp } from "../core/numbers.ts";
import { type PlaceFile, standBuilding } from "../core/place.ts";
import { pick, seededRandom } from "../core/random.ts";
import { CELL, UNITS_PER_METRE } from "../core/units.ts";
import { type TriplexRecipe, buildTriplex } from "../models/triplex.ts";

// Lays out one block of rue Fabre as it may have looked around 1910. The city's open data gives where each lot lies, how
// wide it is, how many storeys its house has, and where the trees stand. See `docs/reference/montreal.md`.

/** A lot as `scripts/import_city_block.py` writes it. `at` is in metres along the street, and across it from its middle. */
export interface Lot {
  readonly at: readonly number[];
  /** Square metres. Without it, the house is divided into condominiums. */
  readonly area: number | null;
  readonly storeys: number | null;
  readonly flats: number;
}

/** A house in ground squares, with its first square counted from the start of the street. */
export interface PlacedHouse {
  readonly lot: Lot;
  readonly first: number;
  readonly wide: number;
  readonly storeys: 2 | 3;
}

const LOT_DEPTH = 31.3; // metres, the same for nearly every lot of the block
const USUAL_WIDTH = 7.7; // metres
const SHRINK = (6 * CELL) / USUAL_WIDTH; // makes the usual lot exactly 6 ground squares wide
const NARROWEST = 6, WIDEST = 8, SMALLEST_GAP = 4; // ground squares

// From the middle of the street outwards, in ground squares. The houses are 18.75 m apart, and 18.3 m in the city.
const HALF_ROAD = 2.5, PAVEMENT = 2, GARDEN = 3, HOUSE = 8, YARD = 14, LANE = 3, EDGE = 9;
const FRONT = HALF_ROAD + PAVEMENT + GARDEN;
const BALCONIES = 1.45, BRANCHES = 2.2; // metres that they reach, from the front of a house and from a trunk
const CROSSING = 7, END = PAVEMENT + CROSSING + PAVEMENT + EDGE; // the streets at both ends
const LAMP_EVERY = 18; // ground squares

/** Sets the houses of one side of the street wall to wall, except where the city shows a wide gap. */
export function placeHouses(lots: readonly Lot[]): PlacedHouse[] {
  const houses: PlacedHouse[] = [];
  let end = -Infinity;
  for (const lot of [...lots].sort((a, b) => a.at[0]! - b.at[0]!)) {
    const metres = lot.area === null ? USUAL_WIDTH : lot.area / LOT_DEPTH;
    const wide = clamp(Math.round((metres * SHRINK) / CELL), NARROWEST, WIDEST);
    const wanted = Math.round((lot.at[0]! * SHRINK) / CELL - wide / 2), first = wanted - end < SMALLEST_GAP ? end : wanted;
    const storeys = (lot.storeys ?? lot.flats) >= 3 ? 3 : 2;
    houses.push({ lot, first, wide, storeys });
    end = first + wide;
  }
  return houses;
}

export function makePlateauBlock(scatter: PlaceFile["scatter"], seed = 1910): PlayableFile {
  const random = seededRandom(seed), recipes = triplexes as unknown as Readonly<Record<string, TriplexRecipe>>;
  const sides = [-1, 1].map((side) => ({ side, houses: placeHouses(block.lots.filter(({ at }) => Math.sign(at[1]!) === side)) }));
  const starts = sides.map(({ houses }) => houses[0]!.first), ends = sides.map(({ houses }) => houses.at(-1)!.first + houses.at(-1)!.wide);
  const start = Math.min(...starts), length = Math.max(...ends) - start, width = length + 2 * END;
  const middle = EDGE + HOUSE + FRONT, depth = Math.ceil(middle + FRONT + HOUSE + YARD + LANE + EDGE);
  const models: { model: string; at: [number, number]; turn?: number }[] = [];
  const round: { x: number; y: number; radius: number }[] = []; // what trees keep clear of, in metres
  const add = (model: string, x: number, y: number, turn = 0) => {
    const radius = (obstacleSizes as Readonly<Record<string, number>>)[model];
    if (radius !== undefined) round.push({ x: x * CELL, y: y * CELL, radius });
    models.push({ model, at: [x * CELL, y * CELL].map((value) => Math.round(value * 100) / 100) as [number, number], turn });
  };

  for (const { side, houses } of sides) {
    let before = "";
    for (const { first, wide, storeys: real } of houses) {
      // Houses on the side of the camera would hide the street, so they get two storeys at most.
      const storeys = side < 0 ? real : 2;
      const fitting = Object.keys(recipes).filter((name) => recipes[name]!.bays[0] === wide && recipes[name]!.storeys === storeys);
      const others = fitting.filter((name) => name !== before), model = pick(random, others.length > 0 ? others : fitting);
      const left = END + first - start, turn = side < 0 ? 0 : Math.PI;
      const at = [left, side < 0 ? middle - FRONT - HOUSE : middle + FRONT] as const;
      before = model;
      add(model, ...at, turn);
      const { origin, turn: exact } = standBuilding(recipes[model]!.bays, [at[0] * CELL, at[1] * CELL], turn), c = Math.cos(exact);
      for (const solid of buildTriplex(model, recipes[model]!).model.solids!) {
        const [x, y, radius] = solid.map((value) => value / UNITS_PER_METRE) as [number, number, number];
        round.push({ x: origin[0] + x * c, y: origin[1] + y * c, radius });
      }
      if (side > 0) addYard(left, wide);
    }
  }

  function addYard(left: number, wide: number): void {
    const back = middle + FRONT + HOUSE, lane = back + YARD;
    for (let y = back + 3; y < lane; y += 2) add("yard-fence", left, y);
    add("shed", left + (random() < 0.5 ? 1 : wide - 4), lane - 3);
    if (random() < 0.4) add("tree", left + wide / 2, back + 5 + random() * 4, random() * 6);
    if (random() < 0.5) add(pick(random, ["barrel", "crate"]), left + 1 + random() * (wide - 2), back + 3 + random() * 6, random() * 6);
  }

  for (const side of [-1, 1]) for (let along = side < 0 ? 6 : 6 + LAMP_EVERY / 2; along < length; along += LAMP_EVERY) {
    add("street-lamp", END + along, middle + side * (HALF_ROAD + 0.5));
  }
  for (const { at: [along, across] } of block.trees) {
    // The trees in the front gardens would grow through the balconies, so only those along the road stay.
    if (Math.abs(across!) > FRONT * CELL - BALCONIES - BRANCHES) continue;
    const y = middle * CELL + across!, wanted = (along! * SHRINK) + (END - start) * CELL;
    // Trees of today can stand where the stairs of our houses are, so they step aside.
    const x = [0, 1, -1, 2, -2, 3, -3].map((by) => wanted + by)
      .find((x) => round.every((other) => Math.hypot(x - other.x, y - other.y) > other.radius + 0.75));
    if (x !== undefined) add("tree", x / CELL, y / CELL, random() * 6);
  }
  for (let x = 6; x < width; x += 9 + random() * 8) {
    if (isStreet(x)) continue;
    add("tree", x, depth - 1 - random() * (EDGE - 3), random() * 6);
  }

  function isStreet(x: number): boolean {
    const fromEnd = Math.min(x, width - x);
    return fromEnd > EDGE - 1 && fromEnd < END + 1;
  }
  const letter = (x: number, y: number) => {
    const fromEnd = Math.min(x, width - 1 - x) - EDGE, across = Math.abs(y + 0.5 - middle);
    if (across < HALF_ROAD || (fromEnd >= PAVEMENT && fromEnd < PAVEMENT + CROSSING)) return "c";
    if (across < HALF_ROAD + PAVEMENT || (fromEnd >= 0 && fromEnd < END - EDGE)) return "f";
    const intoLane = y - (middle + FRONT + HOUSE + YARD);
    return intoLane >= 0 && intoLane < LANE && fromEnd > 0 ? "g" : "s";
  };
  const rows = Array.from({ length: depth }, (_, fromTop) =>
    Array.from({ length: width }, (_, x) => letter(x, depth - 1 - fromTop)).join(""));
  return {
    ground: { legend: { c: "cobble", f: "flagstone", g: "gravel", s: "snowy-soil" }, outside: "snowy-soil", rows },
    models, scatter, look: "winter-evening",
    hero: { figure: "warrior", at: [(END + length / 2) * CELL, (middle - 1.5) * CELL], turn: -Math.PI / 2 },
  };
}
