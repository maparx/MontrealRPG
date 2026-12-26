import { type Mat4, type Vec3, add, invert, lookAt, multiply, normalize, orthographic, perspective, project } from "../core/matrix.ts";
import type { Camera } from "./look.ts";

/** What the camera sees in one frame. */
export interface View {
  readonly matrix: Mat4;
  readonly inverse: Mat4;
  readonly eye: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  /** How much a metre at distance 1 covers of the picture, across and up. */
  readonly scale: readonly [number, number];
}

export function createView({ target, distance, pitch, yaw, fieldOfView }: Camera, aspect: number): View {
  const flat = Math.cos(pitch);
  const eye = add(target, [flat * Math.cos(yaw), flat * Math.sin(yaw), Math.sin(pitch)], distance);
  const lens = perspective(fieldOfView, aspect, 0.15 * distance, 6 * distance);
  const pose = lookAt(eye, target);
  const matrix = multiply(lens, pose);
  return {
    matrix, eye,
    inverse: invert(matrix),
    right: [pose[0]!, pose[4]!, pose[8]!],
    up: [pose[1]!, pose[5]!, pose[9]!],
    scale: [lens[0]! / 2, lens[5]! / 2],
  };
}

/** The scene as the sun sees it: a square around the target, `half` metres from the middle to each side. */
export function createSunView(direction: Vec3, target: Vec3, half: number, pixels: number): Mat4 {
  const centre: Vec3 = [target[0], target[1], 0];
  const pose = [...lookAt(add(centre, normalize(direction), 30), centre)];
  // Move in whole shadow pixels, so shadows do not shimmer when the camera moves.
  const pixel = (half * 2) / pixels;
  pose[12] = Math.round(pose[12]! / pixel) * pixel;
  pose[13] = Math.round(pose[13]! / pixel) * pixel;
  return multiply(orthographic(half, 1, 75), pose);
}

/** Whether a ball touches the part of the world that the matrix shows. */
export function isInView(matrix: Mat4, [x, y, z]: Vec3, radius: number): boolean {
  for (let axis = 0; axis < 3; axis++) for (const side of [1, -1]) {
    const plane = [0, 1, 2, 3].map((column) => matrix[column * 4 + 3]! + side * matrix[column * 4 + axis]!);
    const [a, b, c, d] = plane as [number, number, number, number];
    if (a * x + b * y + c * z + d < -radius * Math.hypot(a, b, c)) return false;
  }
  return true;
}

/** The point at a height above the ground, in metres, under a point of the picture that goes from -1 to 1. */
export function pointOnGround(
  view: View, [x, y]: readonly [number, number], height = 0,
): readonly [number, number] | undefined {
  const far = project(view.inverse, [x, y, 0.5]), drop = view.eye[2] - far[2];
  if (drop <= 0) return undefined; // the sky
  const [groundX, groundY] = add(view.eye, [far[0] - view.eye[0], far[1] - view.eye[1], 0], (view.eye[2] - height) / drop);
  return [groundX, groundY];
}

/** The box of ground, at height 0, that shows in the picture. */
export function groundInView(view: View): { low: readonly [number, number]; high: readonly [number, number] } {
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => {
    const far = project(view.inverse, [sx!, sy!, 0.5]);
    const share = view.eye[2] / (view.eye[2] - far[2]);
    return add(view.eye, [far[0] - view.eye[0], far[1] - view.eye[1], 0], share);
  });
  const xs = corners.map((corner) => corner[0]), ys = corners.map((corner) => corner[1]);
  return { low: [Math.min(...xs), Math.min(...ys)], high: [Math.max(...xs), Math.max(...ys)] };
}
