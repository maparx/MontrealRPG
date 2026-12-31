import { expect, test } from "vitest";
import numbers from "../content/balance/crossing.json";
import { type Crossing, NOT_CROSSING, stepCrossing } from "../src/rules/crossing.ts";

const spot = { at: [10, 10] as const, reach: 1 };
const step = (before: Crossing, x: number, seconds = 1 / 60) => stepCrossing(before, spot, [x, 10], seconds, numbers);

test("the crossing begins within reach of the spot and ends after its length", () => {
  expect(step(NOT_CROSSING, 12)).toEqual(NOT_CROSSING);
  let now = step(NOT_CROSSING, 10.5), seconds = 0;
  expect(now.passed).toBe(0);
  while (now.passed !== undefined && seconds < 10) {
    now = step(now, 10.5);
    seconds += 1 / 60;
  }
  expect(seconds).toBeCloseTo(numbers.length, 1);
});

test("a hero who stays does not cross back, and one who leaves and returns does", () => {
  let now = step(step(NOT_CROSSING, 10), 10, numbers.length);
  expect(now).toEqual({ isSpent: true });
  now = step(now, 10);
  expect(now.passed).toBeUndefined();
  now = step(now, 10 + numbers.leave - 0.1);
  expect(step(now, 10).passed).toBeUndefined();
  now = step(now, 10 + numbers.leave + 0.1);
  expect(step(now, 10).passed).toBe(0);
});

test("the spot is out of reach once the hero has left it", () => {
  expect(numbers.leave).toBeGreaterThan(spot.reach);
});
