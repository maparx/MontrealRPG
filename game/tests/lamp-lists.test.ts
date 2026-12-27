import { expect, test } from "vitest";
import { type Vec3, project } from "../src/core/matrix.ts";
import { seededRandom } from "../src/core/random.ts";
import { type Glowing, LAMPS_PER_CELL, LIST_COLUMNS, LIST_ROWS, listLamps } from "../src/engine/lamp-lists.ts";
import { createView } from "../src/engine/view.ts";

const view = createView({ target: [15, 15, 0.6], distance: 23, pitch: 0.93, yaw: Math.PI / 4, fieldOfView: 0.5 }, 16 / 9);
const cellAt = (lists: Float32Array, x: number, y: number) => {
  const cell = Math.floor(((y + 1) / 2) * LIST_ROWS) * LIST_COLUMNS + Math.floor(((x + 1) / 2) * LIST_COLUMNS);
  return [...lists.subarray(cell * LAMPS_PER_CELL, (cell + 1) * LAMPS_PER_CELL)].filter((number) => number >= 0);
};

/** The shortest distance between a lamp and the line of sight through a point of the picture. */
function distanceToSight([x, y]: readonly [number, number], at: Vec3): number {
  const far = project(view.inverse, [x, y, 1]), line = [0, 1, 2].map((i) => far[i]! - view.eye[i]!);
  const to = [0, 1, 2].map((i) => at[i]! - view.eye[i]!), length = Math.hypot(...line);
  const along = line.reduce((sum, value, i) => sum + (value / length) * to[i]!, 0);
  return Math.sqrt(Math.max(to.reduce((sum, value) => sum + value * value, 0) - along * along, 0));
}

test("with 100 lamps, every part of the picture lists all lamps that reach it, and few others", () => {
  const random = seededRandom(3);
  const lamps: Glowing[] = Array.from({ length: 100 }, () => ({ at: [random() * 40 - 5, random() * 40 - 5, random() * 4], reach: 1 + random() * 5 }));
  const lists = listLamps(view.matrix, lamps);
  let needed = 0, listed = 0;
  for (let i = 0; i < 3000; i++) {
    const point = [random() * 2 - 1, random() * 2 - 1] as const, cell = cellAt(lists, ...point);
    const reaching = lamps.flatMap(({ at, reach }, number) => (distanceToSight(point, at) < reach ? [number] : []));
    expect(reaching.filter((number) => !cell.includes(number))).toEqual([]);
    needed += reaching.length;
    listed += cell.length;
  }
  expect(needed).toBeGreaterThan(3000);
  expect(listed).toBeLessThan(needed * 2);
});

test("a cell with too many lamps keeps the first ones", () => {
  const lamps = Array.from({ length: LAMPS_PER_CELL + 8 }, (): Glowing => ({ at: [15, 15, 1], reach: 2 }));
  expect(cellAt(listLamps(view.matrix, lamps), 0.01, 0.01)).toEqual([...Array(LAMPS_PER_CELL).keys()]);
});
