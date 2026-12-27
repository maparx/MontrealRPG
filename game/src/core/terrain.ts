import type { Vec3 } from "./matrix.ts";
import { clamp } from "./numbers.ts";
import { CELL } from "./units.ts";

/** The rise and fall of the land under a map. It has one height for each corner of the ground squares. */
export interface Terrain {
  /** Ground squares along x and y. */
  readonly width: number;
  readonly depth: number;
  /** Metres, for `width + 1` corners along x, then the next row along y. */
  readonly heights: Float32Array;
}

/** The height of the land in metres, without stones and snow. The edge goes on outside the map. */
export function landAt({ width, depth, heights }: Terrain, x: number, y: number): number {
  const u = clamp(x / CELL, 0, width), v = clamp(y / CELL, 0, depth);
  const column = Math.min(Math.floor(u), width - 1), row = Math.min(Math.floor(v), depth - 1);
  const first = row * (width + 1) + column, across = u - column, up = v - row;
  const lower = heights[first]! * (1 - across) + heights[first + 1]! * across;
  const upper = heights[first + width + 1]! * (1 - across) + heights[first + width + 2]! * across;
  return lower * (1 - up) + upper * up;
}

/** The most that the land rises inside a square, in metres per metre. */
export function steepnessOf({ width, heights }: Terrain, column: number, row: number): number {
  const first = row * (width + 1) + column, above = first + width + 1;
  const across = Math.max(Math.abs(heights[first + 1]! - heights[first]!), Math.abs(heights[above + 1]! - heights[above]!));
  const up = Math.max(Math.abs(heights[above]! - heights[first]!), Math.abs(heights[above + 1]! - heights[first + 1]!));
  return Math.hypot(across, up) / CELL;
}

const STRIDE = 0.5; // metres between two looks along a line of sight, shorter than anything that rises from the land

/** Where a line of sight first reaches a height above the land. It gives up after `most` metres. */
export function meetLand(
  heightAt: (x: number, y: number) => number, eye: Vec3, direction: Vec3, most: number,
): readonly [number, number] | undefined {
  const above = (along: number) =>
    eye[2] + direction[2] * along - heightAt(eye[0] + direction[0] * along, eye[1] + direction[1] * along);
  for (let near = 0; near < most; near += STRIDE) {
    let far = near + STRIDE;
    if (above(far) > 0) continue;
    for (let i = 0; i < 20; i++) {
      const middle = (near + far) / 2;
      if (above(middle) > 0) near = middle;
      else far = middle;
    }
    return [eye[0] + direction[0] * far, eye[1] + direction[1] * far];
  }
  return undefined;
}
