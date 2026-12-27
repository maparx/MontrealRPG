import { expect, test } from "vitest";
import { createSight } from "../src/core/sight.ts";

const isHidden = createSight([{ low: [5, 5, 0], high: [10, 8, 9] }]);

test("a building hides what is behind it, and nothing else", () => {
  const eye = [20, 20, 18] as const;
  expect(isHidden([6, 4, 1], eye)).toBe(true); // behind
  expect(isHidden([12, 10, 1], eye)).toBe(false); // in front
  expect(isHidden([14, 4, 1], eye)).toBe(false); // beside
  expect(isHidden([-15, -15, 1], eye)).toBe(false); // so far behind that the sight passes over the roof
  expect(isHidden([6, 4, 1], [6, 20, 1])).toBe(true); // exactly along an axis
  expect(isHidden([4, 4, 1], [4, 20, 1])).toBe(false);
});
