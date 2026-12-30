import type { Model, ModelPack } from "../core/model-pack.ts";
import type { PlaceFile } from "../core/place.ts";
import { CELL, UNITS_PER_METRE } from "../core/units.ts";

/** One thing to look at. */
export interface Exhibit {
  readonly name: string;
  /** The middle of it on the map, in metres. */
  readonly at: readonly [number, number];
  /** Metres. */
  readonly height: number;
  /** How far it reaches from its middle, in metres. */
  readonly reach: number;
}

const PER_ROW = 8;
const SPACE = 5; // ground squares from one small thing to the next
const GAP = 6; // ground squares between buildings
const EDGE = 8; // ground squares around everything
/** Models that are land rather than things. They would bury what stands beside them. */
const LANDSCAPES: readonly string[] = ["oratory-wood"];

/** Sets out every model but landscapes on flat paving: figures, buildings, then small things, so that figures keep their places. */
export function layOutGallery(pack: ModelPack, figures: readonly string[]): {
  readonly file: PlaceFile; readonly exhibits: readonly Exhibit[];
} {
  const names = Object.keys(pack.models).filter((name) => !LANDSCAPES.includes(name)).sort(), isBuilding = (name: string) => pack.models[name]!.footprint !== undefined;
  const models: { model: string; at: [number, number] }[] = [], exhibits: Exhibit[] = [];
  const rowsFor = (count: number) => Math.ceil(count / PER_ROW) * SPACE;
  const setOut = (things: readonly string[], first: number) => things.forEach((name, i) => {
    const at: [number, number] = [
      (EDGE + (i % PER_ROW) * SPACE + 0.5) * CELL, (first + Math.floor(i / PER_ROW) * SPACE + 0.5) * CELL,
    ];
    const model = pack.models[name];
    if (model) models.push({ model: name, at });
    const height = model ? measureHeight(pack, model) : 1.6;
    exhibits.push({ name, at, height, reach: Math.max(height / 2, 0.4) });
  });
  setOut(figures, EDGE);
  const street = EDGE + rowsFor(figures.length) + GAP;
  let column = EDGE, deepest = 0;
  for (const name of names.filter(isBuilding)) {
    const [width, depth] = pack.models[name]!.footprint!;
    models.push({ model: name, at: [column * CELL, street * CELL] });
    exhibits.push({
      name, at: [(column + width / 2) * CELL, (street + depth / 2) * CELL], height: measureHeight(pack, pack.models[name]!),
      reach: (Math.hypot(width, depth) / 2) * CELL,
    });
    column += width + GAP;
    deepest = Math.max(deepest, depth);
  }
  // Figures come first, so a new model does not move them and change their approved pictures.
  const small = names.filter((name) => !isBuilding(name)), first = street + deepest + GAP;
  setOut(small, first);
  const width = Math.max(column, EDGE + PER_ROW * SPACE) + EDGE;
  const depth = first + rowsFor(small.length) + EDGE;
  return {
    exhibits,
    file: {
      ground: { legend: { f: "flagstone" }, outside: "flagstone", rows: Array(depth).fill("f".repeat(width)) },
      models, scatter: { seed: 1, wildSurfaces: [], rules: [] },
    },
  };
}

/** Roughly how high a model is, in metres. */
export function measureHeight(pack: ModelPack, { parts, pieces }: Model): number {
  let top = 0;
  for (const { shape, numbers } of parts) {
    const ends = shape === "rod" || shape === "cylinder" ? [numbers[2]!, numbers[6]!] : shape === "blade"
      ? [numbers[10]!, numbers[14]!] : [numbers[2]! + numbers[6]!];
    top = Math.max(top, ...ends);
  }
  const tops = new Map<string, number>();
  for (const { mesh, at, scale } of pieces) {
    if (!tops.has(mesh)) {
      const { positions } = pack.meshes[mesh]!.rough;
      let highest = 0;
      for (let i = 2; i < positions.length; i += 3) highest = Math.max(highest, positions[i]!);
      tops.set(mesh, highest);
    }
    top = Math.max(top, at[2] + tops.get(mesh)! * scale);
  }
  return top / UNITS_PER_METRE;
}
