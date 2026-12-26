import { expect, test } from "vitest";
import type { Camera } from "../src/engine/look.ts";
import { project } from "../src/core/matrix.ts";
import { createView, groundInView, isInView, pointOnGround } from "../src/engine/view.ts";

const camera: Camera = { target: [10, 20, 0], distance: 20, pitch: 0.9, yaw: 0.8, fieldOfView: 0.5 };
const view = createView(camera, 16 / 9);

test("a point of the picture leads to the ground under it", () => {
  const middle = pointOnGround(view, [0, 0])!;
  expect(middle[0]).toBeCloseTo(10, 3);
  expect(middle[1]).toBeCloseTo(20, 3);
  const [x, y] = pointOnGround(view, [0.5, -0.4])!, back = project(view.matrix, [x, y, 0]);
  expect(back[0]).toBeCloseTo(0.5, 3);
  expect(back[1]).toBeCloseTo(-0.4, 3);
  expect(pointOnGround(createView({ ...camera, pitch: 0.1 }, 16 / 9), [0, 1])).toBeUndefined();
});

test("things near the camera target are in view, and things far away are not", () => {
  expect(isInView(view.matrix, [10, 20, 0], 1)).toBe(true);
  expect(isInView(view.matrix, [100, 20, 0], 1)).toBe(false);
});

test("a large thing outside the picture still counts when its edge reaches in", () => {
  expect(isInView(view.matrix, [40, 20, 0], 1)).toBe(false);
  expect(isInView(view.matrix, [40, 20, 0], 30)).toBe(true);
});

test("the ground in view surrounds the camera target", () => {
  const { low, high } = groundInView(view);
  expect(low[0]).toBeLessThan(10);
  expect(high[0]).toBeGreaterThan(10);
  expect(low[1]).toBeLessThan(20);
  expect(high[1]).toBeGreaterThan(20);
  expect(high[0] - low[0]).toBeLessThan(60);
});
