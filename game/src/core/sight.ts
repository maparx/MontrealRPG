import type { Vec3 } from "./matrix.ts";

/** The box around a building. */
export interface Building {
  readonly low: Vec3;
  readonly high: Vec3;
}

/** Tells whether a building stands on the straight line between two points. */
export function createSight(buildings: readonly Building[]): (from: Vec3, to: Vec3) => boolean {
  return (from, to) => buildings.some(({ low, high }) => {
    let enters = 0, leaves = 1;
    for (const axis of [0, 1, 2] as const) {
      const step = to[axis] - from[axis];
      if (step === 0) {
        if (from[axis] < low[axis] || from[axis] > high[axis]) return false;
        continue;
      }
      const a = (low[axis] - from[axis]) / step, b = (high[axis] - from[axis]) / step;
      enters = Math.max(enters, Math.min(a, b));
      leaves = Math.min(leaves, Math.max(a, b));
    }
    return enters < leaves;
  });
}
