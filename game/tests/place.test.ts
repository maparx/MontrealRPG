import { expect, test } from "vitest";
import surfaces from "../content/ground/surfaces.json";
import corner from "../content/places/street-corner.json";
import { type PlaceFile, isBlocked, readGround, surfaceAt } from "../src/core/place.ts";
import { scatter } from "../src/core/scatter.ts";
import { CELL } from "../src/core/units.ts";

const file: PlaceFile = {
  ground: { legend: { c: "cobble", s: "soil" }, outside: "soil", rows: ["ssss", "ssss", "cccc"] },
  models: [{ model: "house", at: [2 * CELL, CELL] }, { model: "lamp", at: [0.3, 0.3] }],
  scatter: {
    seed: 5,
    wildSurfaces: ["soil"],
    rules: [{ models: ["straw"], where: "open", perSquare: 20 }, { models: ["stone"], where: "wall", perSquare: 20 }],
  },
};
const footprint = (model: string) => (model === "house" ? ([2, 1] as const) : undefined);
const grid = readGround(file, footprint);

test("the first row of a map is its top edge", () => {
  expect(surfaceAt(grid, 0.1, 0.1)).toBe("cobble");
  expect(surfaceAt(grid, 0.1, 2.5 * CELL)).toBe("soil");
});

test("a building blocks exactly the squares it covers", () => {
  expect([...grid.blocked]).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0]);
});

test("everything outside the map is blocked and made of the outside surface", () => {
  expect(isBlocked(grid, -0.1, 0)).toBe(true);
  expect(surfaceAt(grid, 99, 0)).toBe("soil");
});

test("mistakes in a map are refused", () => {
  const withRows = (rows: string[]) => ({ ...file, ground: { ...file.ground, rows } });
  const withHouse = (at: [number, number]) => ({ ...file, models: [{ model: "house", at }] });
  expect(() => readGround(withRows(["ss", "s"]), footprint)).toThrow("row 2");
  expect(() => readGround(withRows(["sx"]), footprint)).toThrow('"x"');
  expect(() => readGround(withRows([]), footprint)).toThrow("empty");
  expect(() => readGround(withHouse([1, 0]), footprint)).toThrow("multiple");
  expect(() => readGround(withHouse([3 * CELL, 0]), footprint)).toThrow("edge");
});

test("scattered things repeat, stay off buildings, and follow their rule", () => {
  const things = scatter(grid, file.scatter);
  expect(things).toEqual(scatter(grid, file.scatter));
  expect(things.some(({ model }) => model === "stone")).toBe(true);
  for (const { model, at } of things) {
    expect(isBlocked(grid, ...at)).toBe(false);
    if (model === "straw") expect(surfaceAt(grid, ...at)).toBe("cobble");
  }
});

test("the street corner only uses surfaces that exist", () => {
  const place = corner as unknown as PlaceFile;
  for (const name of [...Object.values(place.ground.legend), place.ground.outside]) expect(surfaces).toHaveProperty(name);
});
