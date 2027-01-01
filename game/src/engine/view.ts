import { type Mat4, type Vec3, add, dot, invert, lookAt, multiply, normalize, orthographic, perspective, project, subtract } from "../core/matrix.ts";
import { meetLand } from "../core/terrain.ts";
import type { Camera } from "./look.ts";

/** Metres. Nothing farther away is drawn. */
export const FARTHEST = 1000;

/** What the camera sees in one frame. */
export interface View {
  readonly matrix: Mat4;
  readonly inverse: Mat4;
  readonly eye: Vec3;
  /** The direction of sight. */
  readonly ahead: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  /** How much a metre at distance 1 covers of the picture, across and up. */
  readonly scale: readonly [number, number];
}

export function createView({ target, distance, pitch, yaw, fieldOfView }: Camera, aspect: number): View {
  const flat = Math.cos(pitch);
  const eye = add(target, [flat * Math.cos(yaw), flat * Math.sin(yaw), Math.sin(pitch)], distance);
  const lens = perspective(fieldOfView, aspect, 0.15 * distance, FARTHEST);
  const pose = lookAt(eye, target);
  const matrix = multiply(lens, pose);
  return {
    matrix, eye, ahead: normalize(subtract(target, eye)),
    inverse: invert(matrix),
    right: [pose[0]!, pose[4]!, pose[8]!],
    up: [pose[1]!, pose[5]!, pose[9]!],
    scale: [lens[0]! / 2, lens[5]! / 2],
  };
}

const LONGEST_SHADOWS = 50; // metres from the middle to each side of the square with shadows, for a view along the ground

/** Where the ground needs shadows: around the target, and farther ahead the lower the camera looks. */
export function placeSunShadows(
  { ahead: [x, y, z] }: View, { target, distance }: Camera,
): { readonly at: readonly [number, number]; readonly half: number } {
  const near = distance * 0.725, half = Math.max(near, LONGEST_SHADOWS * (1 + z) ** 4), flat = Math.hypot(x, y) || 1;
  const shift = (half - near) / flat;
  return { at: [target[0] - 1.5 + x * shift, target[1] - 1.5 + y * shift], half };
}

/** The scene as the sun sees it: a square around the target, `half` metres from the middle to each side. */
export function createSunView(direction: Vec3, target: Vec3, half: number, pixels: number): Mat4 {
  const pose = [...lookAt(add(target, normalize(direction), 30), target)];
  // Move in whole shadow pixels, so shadows do not shimmer when the camera moves.
  const pixel = (half * 2) / pixels;
  pose[12] = Math.round(pose[12]! / pixel) * pixel;
  pose[13] = Math.round(pose[13]! / pixel) * pixel;
  return multiply(orthographic(half, 1, 75), pose);
}

export interface Ball {
  readonly centre: Vec3;
  readonly radius: number;
  /** Means everything that does not touch the ball. */
  readonly isHole?: boolean;
}

/** Creates a quick test that tells whether a ball touches the part of the world that the matrix shows, and another ball. */
export function createViewTest(matrix: Mat4, within?: Ball): (centre: Vec3, radius: number) => boolean {
  const planes = new Float64Array(24);
  let at = 0;
  for (let axis = 0; axis < 3; axis++) for (const side of [1, -1]) {
    const plane = [0, 1, 2, 3].map((column) => matrix[column * 4 + 3]! + side * matrix[column * 4 + axis]!);
    const length = Math.hypot(plane[0]!, plane[1]!, plane[2]!);
    for (const value of plane) planes[at++] = value / length;
  }
  return (centre, radius) => {
    const x = centre[0], y = centre[1], z = centre[2];
    if (within && (Math.hypot(x - within.centre[0], y - within.centre[1], z - within.centre[2]) > radius + within.radius) !== (within.isHole ?? false)) return false;
    for (let i = 0; i < 24; i += 4) {
      if (planes[i]! * x + planes[i + 1]! * y + planes[i + 2]! * z + planes[i + 3]! < -radius) return false;
    }
    return true;
  };
}

/** The same for a single ball. */
export function isInView(matrix: Mat4, centre: Vec3, radius: number): boolean {
  return createViewTest(matrix)(centre, radius);
}

/** The point where the ground shows at a point of the picture that goes from -1 to 1. Metres. */
export function pointOnGround(
  view: View, [x, y]: readonly [number, number], heightAt: (x: number, y: number) => number = () => 0,
): readonly [number, number] | undefined {
  const far = project(view.inverse, [x, y, 1]), line: Vec3 = [far[0] - view.eye[0], far[1] - view.eye[1], far[2] - view.eye[2]];
  return meetLand(heightAt, view.eye, normalize(line), Math.hypot(...line));
}

/** The box around all points in the picture that lie between two heights and at most `reach` ahead. All in metres. */
export function groundInView(view: View, lowest = 0, highest = 0, reach = FARTHEST): Box {
  return createGroundSearch(view, reach)(lowest, highest);
}

interface Box {
  readonly low: readonly [number, number];
  readonly high: readonly [number, number];
}

/** The same for many heights in one view. */
export function createGroundSearch(view: View, reach: number): (lowest: number, highest: number) => Box {
  const { eye } = view, lines = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => {
    const line = subtract(project(view.inverse, [sx!, sy!, 0.5]), eye);
    return { line, most: reach / dot(line, view.ahead) }; // where a line of sight above the horizon ends
  });
  return (lowest, highest) => {
    const low: [number, number] = [Infinity, Infinity], high: [number, number] = [-Infinity, -Infinity];
    for (const { line, most } of lines) for (const height of [lowest, highest]) {
      const share = (height - eye[2]) / line[2], length = share >= 0 && share < most ? share : most;
      for (const axis of [0, 1] as const) {
        const value = eye[axis] + line[axis] * length;
        low[axis] = Math.min(low[axis], value);
        high[axis] = Math.max(high[axis], value);
      }
    }
    return { low, high };
  };
}
