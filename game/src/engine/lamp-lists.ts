import type { Mat4, Vec3 } from "../core/matrix.ts";

/** The picture is divided into cells, and each cell lists the lamps that can change it. */
export const LIST_COLUMNS = 24, LIST_ROWS = 14;
/** The most lamps in one cell. The ones that come first in the list of lamps win. */
export const LAMPS_PER_CELL = 32;
export const NO_LAMP = -1;

export interface Glowing {
  readonly at: Vec3;
  /** Metres. */
  readonly reach: number;
}

/**
 * For each cell, the numbers of the lamps whose reach a line of sight through that cell may cross. The rest of a list
 * holds `NO_LAMP`. The first cell is at the lower left.
 */
export function listLamps(matrix: Mat4, lamps: readonly Glowing[]): Float32Array<ArrayBuffer> {
  const lists = new Float32Array(LIST_COLUMNS * LIST_ROWS * LAMPS_PER_CELL).fill(NO_LAMP);
  const counts = new Uint8Array(LIST_COLUMNS * LIST_ROWS);
  const columns = createEdges(matrix, 0, LIST_COLUMNS), rows = createEdges(matrix, 1, LIST_ROWS);
  lamps.forEach((lamp, number) => {
    const [left, right] = findCells(columns, lamp), [bottom, top] = findCells(rows, lamp);
    for (let y = bottom; y <= top; y++) for (let x = left; x <= right; x++) {
      const cell = y * LIST_COLUMNS + x, count = counts[cell]!;
      if (count === LAMPS_PER_CELL) continue;
      lists[cell * LAMPS_PER_CELL + count] = number;
      counts[cell] = count + 1;
    }
  });
  return lists;
}

type Plane = readonly [number, number, number, number];

/** The planes through the eye along the edges of the columns (axis 0) or rows (axis 1). */
function createEdges(matrix: Mat4, axis: 0 | 1, cells: number): Plane[] {
  return Array.from({ length: cells + 1 }, (_, edge) => {
    const side = (edge / cells) * 2 - 1;
    const [a, b, c, d] = [0, 1, 2, 3].map((i) => matrix[i * 4 + axis]! - side * matrix[i * 4 + 3]!) as unknown as Plane;
    const length = Math.hypot(a, b, c);
    return [a / length, b / length, c / length, d / length];
  });
}

/** The first and last cell between edges that a lamp touches. The first is higher than the last if it touches none. */
function findCells(edges: readonly Plane[], { at: [x, y, z], reach }: Glowing): [number, number] {
  const away = edges.map(([a, b, c, d]) => a * x + b * y + c * z + d);
  let first = 0, last = edges.length - 2;
  while (first <= last && away[first + 1]! >= reach) first++;
  while (last >= first && away[last]! <= -reach) last--;
  return [first, last];
}
