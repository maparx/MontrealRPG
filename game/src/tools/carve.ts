import { clamp } from "../core/numbers.ts";
import { CELL } from "../core/units.ts";

// Lays out the first plain version of a place: floors that are carved into high land. Land that is too steep to walk on closes
// them on every side. It stays low on the side of the camera, so that it never hides the hero.

/** A floor along a line of points, which have a height in metres. */
export interface Floor {
  readonly points: readonly (readonly [number, number, number])[];
  /** Metres from the line to both sides. */
  readonly half: number;
  /** The letter of its surface in the legend. */
  readonly letter: string;
  /** How high the land rises on the far side, when it differs from the rest. */
  readonly high?: number;
}

export interface Carving {
  readonly size: number;
  readonly floors: readonly Floor[];
  /** Metres that the land rises on the far side of a floor, and on the side of the camera. */
  readonly high: number;
  readonly low: number;
  /** The land between the floors leads evenly from one to the next, as on a mountain. */
  readonly isHill?: boolean;
  /** The letter of everything else. */
  readonly letter: string;
  /** Metres that the floors change at a point. */
  readonly change?: (x: number, y: number) => number;
}

const LOOK_AHEAD = [1.5, 3, 4.5, 6]; // metres up the picture in which a wall may hide a floor

/** How far a point lies outside a floor in metres, and the height of the floor there. */
function measure({ points, half }: Floor, x: number, y: number): { out: number; height: number } {
  let best = { out: Infinity, height: 0 };
  points.forEach((to, i) => {
    if (i === 0 && points.length > 1) return;
    const from = points[i - 1] ?? to, dx = to[0] - from[0], dy = to[1] - from[1], length = dx * dx + dy * dy;
    const share = length === 0 ? 0 : clamp(((x - from[0]) * dx + (y - from[1]) * dy) / length, 0, 1);
    // Floors end square, so that they meet walls that follow the map.
    const out = Math.max(Math.abs(x - from[0] - dx * share), Math.abs(y - from[1] - dy * share)) - half;
    if (out < best.out) best = { out, height: from[2] + (to[2] - from[2]) * share };
  });
  return best;
}

/** The ground of a map. The first row is the top, where y is highest. */
export function carve({ size, floors, high, low, isHill = false, letter, change = () => 0 }: Carving): { rows: string[]; heights: number[][]; heightAt: (x: number, y: number) => number; isFloor: (x: number, y: number) => boolean; away: (x: number, y: number) => number } {
  const nearest = (x: number, y: number) => floors.map((floor) => ({ floor, ...measure(floor, x, y) })).reduce((a, b) => (b.out < a.out ? b : a));
  const heightAt = (x: number, y: number) => {
    const { floor, out, height } = nearest(x, y);
    if (out <= 0.01) return height + change(x, y);
    const isInFront = LOOK_AHEAD.some((far) => nearest(x - far * Math.SQRT1_2, y - far * Math.SQRT1_2).out <= 0);
    let land = height;
    if (isHill) {
      const all = floors.map((each) => measure(each, x, y)).map((each) => ({ ...each, weight: each.out ** -2 }));
      land = all.reduce((sum, each) => sum + each.height * each.weight, 0) / all.reduce((sum, { weight }) => sum + weight, 0);
    }
    return land + (isInFront ? low : floor.high ?? high);
  };
  const middle = (value: number) => (value + 0.5) * CELL, fromTop = (row: number) => size - 1 - row;
  return {
    heightAt, away: (x, y) => nearest(x, y).out, isFloor: (x, y) => nearest(x, y).out < 0,
    rows: Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, x) => {
      const { floor, out } = nearest(middle(x), middle(fromTop(row)));
      return out < 0 ? floor.letter : letter;
    }).join("")),
    heights: Array.from({ length: size + 1 }, (_, row) =>
      Array.from({ length: size + 1 }, (_, x) => Math.round(heightAt(x * CELL, (size - row) * CELL) * 100))),
  };
}
