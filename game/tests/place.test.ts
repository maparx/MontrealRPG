import { expect, test } from "vitest";
import surfaces from "../content/ground/surfaces.json";
import corner from "../content/places/street-corner.json";
import { type PlaceFile, isBlocked, readGround, standBuilding, surfaceAt } from "../src/core/place.ts";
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

test("a building that turns by a quarter covers the turned squares", () => {
  const turned = readGround({ ...file, models: [{ model: "house", at: [3 * CELL, 0], turn: 1.5708 }] }, footprint);
  expect([...turned.blocked]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0]);
});

test.each([0, 1, 2, 3, -1])("a building turned by %i quarters stays on its ground", (quarters) => {
  const { origin, size, turn } = standBuilding([2, 1], [5, 10], (quarters * Math.PI) / 2), c = Math.cos(turn), s = Math.sin(turn);
  const corners = [[0, 0], [2, 0], [0, 1], [2, 1]].map(([x, y]) => [origin[0] + (x! * c - y! * s) * CELL, origin[1] + (x! * s + y! * c) * CELL]);
  for (const axis of [0, 1] as const) {
    const values = corners.map((corner) => corner[axis]!);
    expect(Math.min(...values)).toBeCloseTo([5, 10][axis]!);
    expect(Math.max(...values)).toBeCloseTo([5, 10][axis]! + size[axis] * CELL);
  }
});

test("everything outside the map is blocked and made of the outside surface", () => {
  expect(isBlocked(grid, -0.1, 0)).toBe(true);
  expect(surfaceAt(grid, 99, 0)).toBe("soil");
});

test("mistakes in a map are refused", () => {
  const withRows = (rows: string[]) => ({ ...file, ground: { ...file.ground, rows } });
  const withHouse = (at: [number, number], turn = 0) => ({ ...file, models: [{ model: "house", at, turn }] });
  expect(() => readGround(withRows(["ss", "s"]), footprint)).toThrow("row 2");
  expect(() => readGround(withRows(["sx"]), footprint)).toThrow('"x"');
  expect(() => readGround(withRows([]), footprint)).toThrow("empty");
  expect(() => readGround(withHouse([1, 0]), footprint)).toThrow("multiple");
  expect(() => readGround(withHouse([3 * CELL, 0]), footprint)).toThrow("edge");
  expect(() => readGround(withHouse([0, 0], 1), footprint)).toThrow("quarters");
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
