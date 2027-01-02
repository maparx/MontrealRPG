import { expect, test } from "vitest";
import numbers from "../content/balance/ways.json";
import { isOverGap } from "../src/rules/explorer.ts";
import type { Spot } from "../src/rules/obstacles.ts";
import { NOT_TRAVELLING, type Travel, type Way, arrive, stepTravel } from "../src/rules/ways.ts";

const STEP = 1 / 60, ways: Way[] = [{ at: [10, 10], reach: 1, to: "next", arrive: [50, 50], turn: 0 }];
const stay = (travel: Travel, hero: Spot, seconds: number, here = ways) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) travel = stepTravel(travel, here, hero, STEP, numbers);
  return travel;
};

test("a hero who reaches a way is taken, and the picture gets dark", () => {
  const near = stay(NOT_TRAVELLING, [20, 20], 0.1);
  expect(stay(near, [12, 10], 1).way).toBeUndefined();
  const taken = stay(near, [10.5, 10], STEP);
  expect(taken.way).toBe(ways[0]);
  expect(stay(taken, [10.5, 10], numbers.fade / 2).dark).toBeCloseTo(0.5, 1);
  expect(stay(taken, [10.5, 10], numbers.fade + 0.1).dark).toBe(1);
});

test("a hero who arrives on a way back has to leave it before it works", () => {
  const arrived = arrive({ dark: 1, isSpent: false, way: ways[0]! });
  const waiting = stay(arrived, [10, 10], 5);
  expect(waiting).toEqual({ dark: 0, isSpent: true });
  expect(stay(stay(waiting, [10, 12.2], 0.1), [10, 10], 0.1).way).toBeUndefined(); // not far enough
  expect(stay(stay(waiting, [10, 13], 0.1), [10, 10], 0.1).way).toBe(ways[0]);
});

test("a gap with a length ends at its sides", () => {
  const gap = { sides: [[0, -3], [0, 3]] as const, wide: 5 };
  expect(isOverGap(gap, [40, 0])).toBe(true);
  expect(isOverGap({ ...gap, long: 8 }, [7, 0])).toBe(true);
  expect(isOverGap({ ...gap, long: 8 }, [9, 0])).toBe(false);
});
