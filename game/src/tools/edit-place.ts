import surfaces from "../../content/ground/surfaces.json";
import type { PlayableFile } from "../app/street.ts";
import { type Vec3, subtract } from "../core/matrix.ts";
import type { ModelPack } from "../core/model-pack.ts";
import { type GroundGrid, readGround, standBuilding } from "../core/place.ts";
import { landAt } from "../core/terrain.ts";
import { CELL } from "../core/units.ts";
import { measureHeight } from "./gallery-layout.ts";

// The rules of the district editor. Each change gives a new place and leaves the old one as it was, so it can be undone.

export type Thing = PlayableFile["models"][number];
export type Spot = readonly [number, number];

/** The box around a thing, in metres. */
export interface Box {
  readonly low: Vec3;
  readonly high: Vec3;
}

const QUARTER = Math.PI / 2, STEP = Math.PI / 8; // radians for one turn of a building, and of something small
const SMALLEST = 0.35; // metres from the middle to the side of the box around something small, so that it is easy to hit
const LIMIT = 200; // steps that can be undone

const round = (value: number) => Math.round(value * 100) / 100;
const footprintOf = (pack: ModelPack, model: string) => pack.models[model]?.footprint;

/** Buildings stand on the corners of ground squares. */
export function snap(pack: ModelPack, model: string, [x, y]: Spot): Spot {
  if (!footprintOf(pack, model)) return [round(x), round(y)];
  return [Math.round(x / CELL) * CELL, Math.round(y / CELL) * CELL];
}

export const replaceThing = (file: PlayableFile, index: number, thing: Thing): PlayableFile =>
  ({ ...file, models: file.models.map((other, i) => (i === index ? thing : other)) });

export const removeThing = (file: PlayableFile, index: number): PlayableFile =>
  ({ ...file, models: file.models.filter((_, i) => i !== index) });

export const addThing = (file: PlayableFile, thing: Thing): PlayableFile => ({ ...file, models: [...file.models, thing] });

/** A building turns by a quarter around its middle, and something small by an eighth of a half turn. */
export function turnThing(pack: ModelPack, thing: Thing): Thing {
  const footprint = footprintOf(pack, thing.model), turn = thing.turn ?? 0;
  if (!footprint) return { ...thing, turn: round((turn + STEP) % (2 * Math.PI)) };
  const { size: [wide, deep] } = standBuilding(footprint, thing.at, turn), shift = Math.trunc((wide - deep) / 2) * CELL;
  return { ...thing, at: [thing.at[0] + shift, thing.at[1] - shift], turn: ((Math.round(turn / QUARTER) + 1) % 4) * QUARTER };
}

/** Changes the ground of some squares. Squares outside the map are left out. */
export function paintGround(file: PlayableFile, squares: readonly Spot[], letter: string): PlayableFile {
  const rows = file.ground.rows.map((row) => [...row]);
  for (const [x, y] of squares) {
    const row = rows[rows.length - 1 - y];
    if (row?.[x] !== undefined) row[x] = letter;
  }
  return { ...file, ground: { ...file.ground, rows: rows.map((row) => row.join("")) } };
}

/** The ground of a place. Throws when the place has a mistake, such as buildings that overlap or models that do not exist. */
export function checkPlace(pack: ModelPack, file: PlayableFile): GroundGrid {
  for (const name of [...Object.values(file.ground.legend), file.ground.outside]) {
    if (!(name in surfaces)) throw new RangeError(`There is no ground called "${name}"`);
  }
  for (const { model, at } of file.models) {
    if (!pack.models[model]) throw new RangeError(`There is no model called "${model}"`);
    if (!at.every(Number.isFinite)) throw new RangeError(`"${model}" has no place`);
  }
  const grid = readGround(file, (model) => footprintOf(pack, model));
  const covered = file.models.reduce((sum, { model }) => {
    const [wide, deep] = footprintOf(pack, model) ?? [0, 0];
    return sum + wide * deep;
  }, 0);
  if (grid.blocked.reduce((sum, value) => sum + value, 0) !== covered) throw new RangeError("Two buildings overlap");
  const [column, row] = file.hero.at.map((value) => Math.floor(value / CELL)) as [number, number];
  if (grid.blocked[row * grid.width + column] !== 0) throw new RangeError("The hero has no free place to start");
  return grid;
}

export function boxAround(pack: ModelPack, grid: GroundGrid, { model, at: [x, y], turn = 0 }: Thing): Box {
  const footprint = footprintOf(pack, model), land = landAt(grid, x, y), top = land + Math.max(measureHeight(pack, pack.models[model]!), 0.3);
  if (!footprint) return { low: [x - SMALLEST, y - SMALLEST, land], high: [x + SMALLEST, y + SMALLEST, top] };
  const { size: [wide, deep] } = standBuilding(footprint, [x, y], turn);
  return { low: [x, y, land], high: [x + wide * CELL, y + deep * CELL, top] };
}

/** The first box that a line of sight meets, or -1. */
export function findHit(boxes: readonly Box[], eye: Vec3, through: Vec3): number {
  const line = subtract(through, eye);
  let found = -1, nearest = Infinity;
  boxes.forEach(({ low, high }, i) => {
    let enters = 0, leaves = Infinity;
    for (const axis of [0, 1, 2] as const) {
      const a = (low[axis] - eye[axis]) / line[axis], b = (high[axis] - eye[axis]) / line[axis];
      enters = Math.max(enters, Math.min(a, b));
      leaves = Math.min(leaves, Math.max(a, b));
    }
    if (enters < leaves && enters < nearest) [found, nearest] = [i, enters];
  });
  return found;
}

/** The place now, and the ones before and after it. */
export class History {
  private past: PlayableFile[] = [];
  private future: PlayableFile[] = [];
  now: PlayableFile;

  constructor(file: PlayableFile) {
    this.now = file;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  change(file: PlayableFile): void {
    this.past = [...this.past, this.now].slice(-LIMIT);
    this.future = [];
    this.now = file;
  }

  undo(): void {
    const before = this.past.pop();
    if (!before) return;
    this.future.push(this.now);
    this.now = before;
  }

  redo(): void {
    const after = this.future.pop();
    if (!after) return;
    this.past.push(this.now);
    this.now = after;
  }
}

/** A place as a file with one row of the map and one thing per line, so that changes are easy to compare. */
export function writePlace(file: PlayableFile): string {
  const { ground: { rows, heights, ...ground }, models, ...rest } = file;
  const lines = (items: readonly unknown[], indent: string) => `[\n${items.map((item) => `${indent}  ${JSON.stringify(item)}`).join(",\n")}\n${indent}]`;
  const settings = Object.entries(ground).map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)},\n`).join("");
  const land = heights ? `,\n    "heights": ${lines(heights, "    ")}` : "";
  const others = Object.entries(rest).map(([key, value]) => `,\n  ${JSON.stringify(key)}: ${JSON.stringify(value)}`).join("");
  return `{\n  "ground": {\n${settings}    "rows": ${lines(rows, "    ")}${land}\n  },\n  "models": ${lines(models, "  ")}${others}\n}\n`;
}
