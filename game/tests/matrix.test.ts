import { expect, test } from "vitest";
import { type Mat4, type Vec3, lookAt, multiply, normalize, perspective } from "../src/core/matrix.ts";

function project(matrix: Mat4, [x, y, z]: Vec3): Vec3 {
  const row = (i: number) => matrix[i]! * x + matrix[4 + i]! * y + matrix[8 + i]! * z + matrix[12 + i]!;
  return [row(0) / row(3), row(1) / row(3), row(2) / row(3)];
}

const view = multiply(perspective(0.6, 16 / 9, 0.1, 200), lookAt([9, 13, 9], [1, 0, 2]));

test("the camera target is in the middle of the picture", () => {
  const [x, y, depth] = project(view, [1, 0, 2]);
  expect(x).toBeCloseTo(0);
  expect(y).toBeCloseTo(0);
  expect(Math.abs(depth)).toBeLessThan(1);
});

test("a higher point is drawn higher", () => {
  expect(project(view, [1, 2, 2])[1]).toBeGreaterThan(0);
});

test("a camera looking north sees east on the right", () => {
  const north = multiply(perspective(0.6, 1, 0.1, 200), lookAt([0, 5, 5], [0, 0, 0]));
  expect(project(north, [1, 0, 0])[0]).toBeGreaterThan(0);
});

test("a vector without length has no direction", () => {
  expect(() => normalize([0, 0, 0])).toThrow(RangeError);
});
