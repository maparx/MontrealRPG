import { expect, test } from "vitest";
import fightNumbers from "../content/balance/fight.json";
import houses from "../content/models/houses.json";
import { type PlaceFile, blockWildLand, readGround } from "../src/core/place.ts";
import { landAt, meetLand } from "../src/core/terrain.ts";
import { CELL } from "../src/core/units.ts";
import { measureTiles, planTiles } from "../src/engine/ground-tiles.ts";
import type { Camera } from "../src/engine/look.ts";
import { createView, pointOnGround } from "../src/engine/view.ts";
import type { Spot } from "../src/rules/obstacles.ts";
import { type Walker, stepWalker } from "../src/rules/walker.ts";
import { makeTestArea } from "../src/tools/make-test-area.ts";

const ground = { legend: { s: "soil" }, outside: "soil", rows: ["ss", "ss"] };
const scatter = { seed: 1, wildSurfaces: [], rules: [] };
// The land rises 1 m along y in the upper row of squares.
const slope: PlaceFile = { ground: { ...ground, heights: [[100, 100, 100], [0, 0, 0], [0, 0, 0]] }, models: [], scatter };

const file = makeTestArea(scatter);
const sizes: Readonly<Record<string, { readonly bays: readonly number[] }>> = houses;
const area = readGround(file, (model) => sizes[model]?.bays as [number, number] | undefined);
const walkable = blockWildLand(area, file.water!, fightNumbers);
const stairs = file.models.filter(({ model }) => model === "stone-stairs");

function walk(from: Spot, direction: Spot, seconds: number): Spot {
  let walker: Walker = { at: from, turn: 0, speed: 0, walked: 0 };
  for (let i = 0; i < seconds * 60; i++) {
    walker = stepWalker(walker, { direction }, 1 / 60, { grid: walkable, round: [] }, fightNumbers.hero);
  }
  return walker.at;
}

test("the land rises evenly between the corners of a square, and goes on outside the map", () => {
  const grid = readGround(slope, () => undefined);
  expect(landAt(grid, 1, 0.5)).toBe(0);
  expect(landAt(grid, 1, 1.5 * CELL)).toBeCloseTo(0.5);
  expect(landAt(grid, 1, 2 * CELL)).toBeCloseTo(1);
  expect(landAt(grid, -50, 99)).toBeCloseTo(1);
});

test("a map with the wrong number of heights, or a house on a slope, is refused", () => {
  expect(() => readGround({ ...slope, ground: { ...slope.ground, heights: [[0]] } }, () => undefined)).toThrow("heights");
  const withHouse = (y: number) => ({ ...slope, models: [{ model: "house", at: [0, y] as const }] });
  expect(() => readGround(withHouse(CELL), () => [1, 1])).toThrow("level ground");
  expect(() => readGround(withHouse(0), () => [1, 1])).not.toThrow();
});

test("only land that is too steep stops a body", () => {
  const grid = readGround(slope, () => undefined);
  expect([...blockWildLand(grid, [], { steepest: 0.79, deepestWade: 1 }).blocked]).toEqual([0, 0, 1, 1]);
  expect([...blockWildLand(grid, [], { steepest: 0.81, deepestWade: 1 }).blocked]).toEqual([0, 0, 0, 0]);
});

test("a body wades through shallow water, and deep water stops it", () => {
  const grid = readGround(slope, () => undefined), water = [{ at: [0, 0], size: [CELL, 2 * CELL], level: 0.8 }] as const;
  expect([...blockWildLand(grid, water, { steepest: 1, deepestWade: 0.9 }).blocked]).toEqual([0, 0, 0, 0]);
  expect([...blockWildLand(grid, water, { steepest: 1, deepestWade: 0.4 }).blocked]).toEqual([1, 0, 0, 0]);
});

test("the hero cannot cross a pond, but can step into it", () => {
  expect(file.water!.length).toBe(36);
  for (const { at: [x, y], size: [width, depth], level } of file.water!) {
    const stopped = walk([x + width / 2, y - 1], [0, 1], 6);
    expect(stopped[1]).toBeLessThan(y + depth / 2);
    expect(landAt(area, ...stopped)).toBeLessThan(level);
  }
});

test("a line of sight stops at the first hill", () => {
  const hill = (x: number) => (Math.abs(x - 10) < 1 ? 5 : 0);
  expect(meetLand(hill, [0, 0, 8], [Math.SQRT1_2, 0, -Math.SQRT1_2], 40)![0]).toBeCloseTo(8, 3);
  expect(meetLand(hill, [0, 0, 8], [Math.SQRT1_2, 0, Math.SQRT1_2], 40)).toBeUndefined();
});

test("the hero climbs every flight of stairs, and the bank beside it stops them", () => {
  expect(stairs.length).toBe(144);
  for (const { at: [x, y] } of stairs) {
    const top = walk([x, y + 1], [0, -1], 1.65);
    expect(landAt(area, ...top) - landAt(area, x, y + 1)).toBeCloseTo(2.5);
    expect(walk([x + 2 * CELL + 0.1, y + 1], [0, -1], 3)[1]).toBeGreaterThan(y - 3 * CELL);
  }
});

test("the avenues lead from the highest street to the lowest", () => {
  const top = walk([2.5 * CELL, 1], [0, 1], 120);
  expect(top[1]).toBeGreaterThan(470);
  expect(landAt(area, 2.5 * CELL, 1) - landAt(area, ...top)).toBeGreaterThan(28);
});

test("all ground in the picture is planned on the slopes as well", () => {
  const tiles = measureTiles(area);
  for (const [x, y] of [[203, 203], [203, 217], [100, 225], [22, 460]] as const) {
    const camera: Camera = { target: [x, y, landAt(area, x, y) + 0.6], distance: 23, pitch: 0.93, yaw: Math.PI / 4, fieldOfView: 0.5 };
    const view = createView(camera, 16 / 9), planned = new Set(planTiles(view, tiles, 22).visible.map(String));
    for (let right = -1; right <= 1; right += 0.1) for (let up = -1; up <= 1; up += 0.1) {
      const [px, py] = pointOnGround(view, [right, up], (a, b) => landAt(area, a, b))!;
      expect(planned).toContain(`${Math.floor(px / CELL / 8)},${Math.floor(py / CELL / 8)},0`);
    }
  }
});
