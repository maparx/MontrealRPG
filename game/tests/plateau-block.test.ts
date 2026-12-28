import { expect, test } from "vitest";
import block from "../content/maps/plateau-block.json";
import obstacleSizes from "../content/models/obstacles.json";
import triplexes from "../content/models/triplexes.json";
import corner from "../content/places/street-corner.json";
import { type PlaceFile, isBlocked, readGround, standBuilding } from "../src/core/place.ts";
import { CELL, UNITS_PER_METRE } from "../src/core/units.ts";
import { buildProps } from "../src/models/props.ts";
import { sculptPiece } from "../src/models/piece.ts";
import { STREET_PIECES } from "../src/models/street-pieces.ts";
import { type TriplexRecipe, buildTriplex } from "../src/models/triplex.ts";
import { type Lot, makePlateauBlock, placeHouses } from "../src/tools/make-plateau-block.ts";

const recipes = triplexes as unknown as Record<string, TriplexRecipe>;
const houses = Object.fromEntries(Object.entries(recipes).map(([name, recipe]) => [name, buildTriplex(name, recipe).model]));
const models = { ...buildProps(), ...houses }, file = makePlateauBlock(corner.scatter as PlaceFile["scatter"]);
const grid = readGround(file, (name) => models[name]?.footprint);
const lot = (along: number, options: Partial<Lot> = {}): Lot => ({ at: [along, 25], area: 241, storeys: 3, flats: 3, ...options });

test("houses stand wall to wall, and a wide gap in the city stays open", () => {
  const placed = placeHouses([lot(7.7), lot(0), lot(40)]);
  expect(placed.map(({ wide }) => wide)).toEqual([6, 6, 6]);
  expect(placed[1]!.first).toBe(placed[0]!.first + 6);
  expect(placed[2]!.first - placed[1]!.first).toBeGreaterThan(20);
});

test("a wider lot gets a wider house, and unknown storeys follow from the number of flats", () => {
  expect(placeHouses([lot(0, { area: 308 })])[0]!.wide).toBe(8);
  expect(placeHouses([lot(0, { area: null, storeys: null, flats: 3 })])[0]).toMatchObject({ wide: 6, storeys: 3 });
  expect(placeHouses([lot(0, { storeys: null, flats: 2 })])[0]!.storeys).toBe(2);
});

test("every lot of the block has a house that is less than 4 m from its real place", () => {
  expect(file.models.filter(({ model }) => model in houses)).toHaveLength(block.lots.length);
  for (const side of [-1, 1]) {
    const lots = block.lots.filter(({ at }) => Math.sign(at[1]!) === side);
    for (const { lot: { at }, first, wide } of placeHouses(lots)) {
      expect(Math.abs((first + wide / 2) * 1.25 - at[0]! * (7.5 / 7.7))).toBeLessThan(4);
    }
  }
});

test("houses do not overlap, and the hero starts on free ground", () => {
  const covered = file.models.reduce((sum, { model }) => {
    const [wide, deep] = models[model]!.footprint ?? [0, 0];
    return sum + wide * deep;
  }, 0);
  expect(grid.blocked.reduce((sum, value) => sum + value, 0)).toBe(covered);
  expect(isBlocked(grid, ...file.hero.at)).toBe(false);
});

test("trees and lamps stand clear of houses and stairs", () => {
  const solids = file.models.flatMap(({ model, at, turn = 0 }) => {
    if (!(model in houses)) return [];
    const { origin, turn: exact } = standBuilding(houses[model]!.footprint!, at, turn), c = Math.cos(exact);
    return houses[model]!.solids!.map((solid) => solid.map((value) => value / UNITS_PER_METRE))
      .map(([x, y, radius]) => ({ x: origin[0] + x! * c, y: origin[1] + y! * c, radius: radius! }));
  });
  for (const { model, at: [x, y] } of file.models) {
    if (model !== "tree" && model !== "street-lamp") continue;
    expect(isBlocked(grid, x, y)).toBe(false);
    for (const solid of solids) expect(Math.hypot(solid.x - x, solid.y - y)).toBeGreaterThan(solid.radius + obstacleSizes[model]);
  }
});

test("no branch reaches a house, its balconies or its galleries", () => {
  const { positions } = sculptPiece(STREET_PIECES["tree"]!, "rough");
  let reach = 0;
  for (let i = 0; i < positions.length; i += 3) reach = Math.max(reach, Math.hypot(positions[i]!, positions[i + 1]!) / UNITS_PER_METRE);
  const trees = file.models.filter(({ model }) => model === "tree"), balcony = 1.45; // metres, with its railing
  expect(trees.length).toBeGreaterThan(40);
  for (const { model, at, turn = 0 } of file.models) {
    if (!(model in houses)) continue;
    const { size: [wide, deep] } = standBuilding(houses[model]!.footprint!, at, turn);
    for (const { at: [x, y] } of trees) {
      const away = [Math.max(at[0] - x, x - at[0] - wide * CELL, 0), Math.max(at[1] - balcony - y, y - at[1] - deep * CELL - balcony, 0)] as const;
      expect(Math.hypot(...away), `tree at ${x}, ${y}`).toBeGreaterThan(reach);
    }
  }
});
