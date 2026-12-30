import { expect, test } from "vitest";
import { CAMERA, LOW_CAMERA } from "../src/app/street.ts";
import { type TilePlace, measureTiles, planTiles, widthOf } from "../src/engine/ground-tiles.ts";
import { HIGH_DETAIL, LOW_DETAIL } from "../src/engine/look.ts";
import { divideIntoSquares, planSquares } from "../src/engine/squares.ts";
import { createView, placeSunShadows, pointOnGround } from "../src/engine/view.ts";

const SIZE = 80, land = measureTiles({ width: SIZE, depth: SIZE, heights: new Float32Array((SIZE + 1) ** 2) });
const REACH = 200, at = [50, 50, 0.6] as const;
const covers = ([column, row, level]: TilePlace, [x, y]: readonly [number, number]) =>
  Math.floor(x / widthOf(level)) === column && Math.floor(y / widthOf(level)) === row;

test.each([["phone", LOW_DETAIL], ["computer", HIGH_DETAIL]] as const)(
  "on a %s, exactly one tile covers each point of the ground up to the haze, from any height", (_, { groundSize }) => {
    const most = Math.floor(22 * 1024 / groundSize);
    for (const pitch of [0.93, 0.5, 0.25, 0.16, 0.05]) for (const yaw of [0, 0.8, 2.5, 4]) {
      const view = createView({ ...LOW_CAMERA, target: at, pitch, yaw }, 16 / 9), { visible, soon } = planTiles(view, land, most, REACH);
      expect(visible.length + soon.length).toBeLessThanOrEqual(most);
      let points = 0;
      for (let right = -1; right <= 1; right += 0.1) for (let up = -1; up <= 1; up += 0.05) {
        const point = pointOnGround(view, [right, up]);
        if (!point || Math.hypot(point[0] - view.eye[0], point[1] - view.eye[1]) > REACH) continue;
        points++;
        expect(visible.filter((tile) => covers(tile, point))).toHaveLength(1);
      }
      expect(points).toBeGreaterThan(300);
    }
  });

test("ground nearby stays as fine as it was before, and gets coarser far away", () => {
  const near = planTiles(createView({ ...CAMERA, target: at }, 16 / 9), land, 22, REACH).visible;
  expect(near.every(([, , level]) => level === 0)).toBe(true);
  const levels = planTiles(createView({ ...LOW_CAMERA, target: at }, 16 / 9), land, 44, REACH).visible.map(([, , level]) => level);
  expect(levels[0]).toBe(0);
  expect(Math.max(...levels)).toBeGreaterThan(1);
});

test("things in the distance are planned when the camera looks along the ground, and only then", () => {
  const places = Array.from({ length: 400 }, (_, i) => ({ model: "tree", at: [(i % 20) * 15 + 5, Math.floor(i / 20) * 15 + 5] as const, turn: 0 }));
  const squares = divideIntoSquares(places), target = [250, 250, 0.6] as const;
  const plan = (camera: typeof CAMERA) => planSquares(squares, { ...camera, target }, createView({ ...camera, target }, 16 / 9), 140);
  expect(plan(CAMERA).distant).toHaveLength(0);
  const { needed, soon, distant, isFar } = plan(LOW_CAMERA), planned = new Set([...needed, ...soon, ...distant]);
  // The camera stands at a higher x and y than its target, and looks towards 0, 0.
  expect(distant.length).toBeGreaterThan(15);
  expect(planned.has(squares.find(({ column, row }) => column === 10 && row === 10)!)).toBe(true);
  expect(planned.has(squares.find(({ column, row }) => column === 19 && row === 19)!)).toBe(false);
  expect(distant.filter(isFar)).toEqual([]);
});

test("shadows of the sun reach farther ahead when the camera looks along the ground", () => {
  const place = (camera: typeof CAMERA) => placeSunShadows(createView({ ...camera, target: at }, 16 / 9), { ...camera, target: at });
  expect(place(CAMERA).at.map((value) => value + 1.5)).toEqual([50, 50]);
  const low = place(LOW_CAMERA);
  expect(low.half).toBeGreaterThan(20);
  expect(Math.max(...low.at)).toBeLessThan(40);
});
