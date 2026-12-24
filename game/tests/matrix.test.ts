import { expect, test } from "vitest";
import { invert, lookAt, multiply, normalize, perspective, project } from "../src/core/matrix.ts";

const view = multiply(perspective(0.6, 16 / 9, 0.1, 200), lookAt([9, 9, 13], [1, 2, 0]));

test("the camera target is in the middle of the picture", () => {
  const [x, y, depth] = project(view, [1, 2, 0]);
  expect(x).toBeCloseTo(0);
  expect(y).toBeCloseTo(0);
  expect(Math.abs(depth)).toBeLessThan(1);
});

test("a higher point is drawn higher", () => {
  expect(project(view, [1, 2, 2])[1]).toBeGreaterThan(0);
});

test("a camera looking north sees east on the right", () => {
  const north = multiply(perspective(0.6, 1, 0.1, 200), lookAt([0, -5, 5], [0, 0, 0]));
  expect(project(north, [1, 0, 0])[0]).toBeGreaterThan(0);
});

test("the inverse of the camera leads from the picture back to the world", () => {
  const point = project(invert(view), project(view, [3, -4, 1]));
  [3, -4, 1].forEach((value, axis) => expect(point[axis]).toBeCloseTo(value));
});

test("a matrix that flattens the world cannot be inverted", () => {
  expect(() => invert(Array(16).fill(0))).toThrow(RangeError);
});

test("a vector without length has no direction", () => {
  expect(() => normalize([0, 0, 0])).toThrow(RangeError);
});
