import { describe, expect, test } from "vitest";
import obstacleSizes from "../content/models/obstacles.json";
import triplexes from "../content/models/triplexes.json";
import street from "../content/places/montreal-street.json";
import { type PlaceFile, isBlocked, readGround } from "../src/core/place.ts";
import { BAY, UNITS_PER_METRE } from "../src/core/units.ts";
import { buildProps } from "../src/models/props.ts";
import { type TriplexRecipe, buildTriplex } from "../src/models/triplex.ts";

const recipes = triplexes as unknown as Record<string, TriplexRecipe>;

describe.each(Object.entries(recipes))("%s", (name, recipe) => {
  const { model } = buildTriplex(name, recipe), [wide, deep] = recipe.bays;
  const allDoors = model.pieces.filter(({ mesh }) => mesh === "plex-door"), doors = allDoors.filter(({ turn }) => turn === 0);

  test("has a door for each flat, and one more on the top balcony of a triplex", () => {
    const heights = doors.map(({ at }) => at[2] / UNITS_PER_METRE).sort((a, b) => a - b);
    expect(heights.length).toBe(recipe.storeys === 3 ? 4 : 2);
    if (recipe.storeys === 3) expect(heights[1]).toBe(heights[2]);
    expect(heights[1]! - heights[0]!).toBeGreaterThan(2.5);
  });

  test("has a back door on each floor, which looks away from the street", () => {
    const back = allDoors.filter(({ turn }) => turn !== 0);
    expect(back).toHaveLength(recipe.storeys);
    for (const { at, turn } of back) expect([at[1], turn]).toEqual([0, Math.PI]);
  });

  test("the stairs start on the ground and end at the first balcony", () => {
    const steps = model.parts.filter(({ shape, numbers }) => shape === "box" && numbers[4]! === 10.5 / 2);
    const tops = steps.map(({ numbers }) => numbers[2]! + numbers[6]!).sort((a, b) => a - b);
    expect(tops[0]! / UNITS_PER_METRE).toBeLessThan(0.25);
    expect(tops.at(-1)).toBeCloseTo(doors[1]!.at[2], 3);
  });

  test("the stairs stand in the yard, and not in front of the neighbours", () => {
    const inFront = model.solids!.filter(([, y]) => y > 0);
    expect(inFront.length).toBeGreaterThan(3);
    for (const [x, y, radius] of inFront) {
      expect(x - radius).toBeGreaterThanOrEqual(0);
      expect(x + radius).toBeLessThanOrEqual(wide * BAY);
      expect(y).toBeGreaterThan(deep * BAY);
      expect(y + radius).toBeLessThan((deep + 3.5) * BAY);
    }
  });
});

test("the Montreal street only uses models that exist, and the hero starts on free ground", () => {
  const props = buildProps(), file = street as unknown as PlaceFile;
  for (const { model } of file.models) expect({ ...props, ...recipes }).toHaveProperty(model);
  const grid = readGround(file, (model) => recipes[model]?.bays), { at } = street.hero;
  expect(isBlocked(grid, at[0]!, at[1]!)).toBe(false);
  for (const { model, at: [x, y] } of file.models) {
    if (model in obstacleSizes) expect(Math.hypot(x - at[0]!, y - at[1]!)).toBeGreaterThan(1);
  }
});
