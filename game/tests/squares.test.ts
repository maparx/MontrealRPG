import { describe, expect, test } from "vitest";
import houses from "../content/models/houses.json";
import streetCorner from "../content/places/street-corner.json";
import { CAMERA } from "../src/app/street.ts";
import { type PlaceFile, isBlocked, readGround } from "../src/core/place.ts";
import { type Square, divideIntoSquares, planSquares } from "../src/engine/squares.ts";
import { createView } from "../src/engine/view.ts";
import { TEST_AREA_SIZE, makeTestArea } from "../src/tools/make-test-area.ts";

const file = makeTestArea(streetCorner.scatter as PlaceFile["scatter"]);
const squares = divideIntoSquares(file.models.map(({ model, at, turn = 0 }) => ({ model, at, turn })));
const plan = (x: number, y: number) => {
  const camera = { ...CAMERA, target: [x, y, 0.6] as const };
  return planSquares(squares, camera, createView(camera, 16 / 9), 140);
};

describe("the squares of a large map", () => {
  test("hold every thing exactly once", () => {
    const numbers = squares.flatMap(({ placements }) => placements.map(({ number }) => number)).sort((a, b) => a - b);
    expect(numbers).toEqual(file.models.map((_, i) => i));
  });

  test("a hero who runs 400 metres never waits, and only the squares nearby stay loaded", () => {
    // Each new square takes some frames: its heights arrive first, tile by tile.
    const FRAMES_PER_SQUARE = 12;
    let loaded = new Set<Square>([...plan(50, 50).needed, ...plan(50, 50).soon]), busy = 0, most = 0;
    for (let frame = 0; frame < 100 * 60; frame++) {
      const far = 50 + (frame / 60) * 4, { needed, soon, isFar } = plan(far, 50 + (far - 50) * 0.8);
      expect(needed.filter((square) => !loaded.has(square))).toEqual([]);
      const next = soon.find((square) => !loaded.has(square));
      busy = next ? busy + 1 : 0;
      if (next && busy >= FRAMES_PER_SQUARE) {
        loaded.add(next);
        busy = 0;
      }
      loaded = new Set([...loaded].filter((square) => !isFar(square)));
      most = Math.max(most, loaded.size);
    }
    expect(squares.length).toBeGreaterThan(250);
    expect(most).toBeLessThan(100);
  });

  test("a loaded square is not thrown away while it is still wanted", () => {
    const { needed, soon, isFar } = plan(200, 200);
    expect([...needed, ...soon].filter(isFar)).toEqual([]);
  });
});

test("the test area is 500 metres wide, has houses, and its hero can start and walk down a street", () => {
  const sizes = houses as unknown as Record<string, { bays: [number, number] }>;
  const grid = readGround(file, (model) => sizes[model]?.bays);
  expect(TEST_AREA_SIZE * 1.25).toBe(500);
  expect(file.models.filter(({ model }) => model in sizes).length).toBeGreaterThan(300);
  for (let x = 1; x < 499; x++) expect(isBlocked(grid, x, 203)).toBe(false);
});
