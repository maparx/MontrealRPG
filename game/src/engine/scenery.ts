import { type Vec3, add } from "../core/matrix.ts";
import type { ModelPack, Part } from "../core/model-pack.ts";
import type { Placement } from "../core/place.ts";
import { type Terrain, landAt } from "../core/terrain.ts";
import { UNITS_PER_METRE } from "../core/units.ts";
import type { GroundHeights } from "./ground-heights.ts";
import type { Lamp } from "./lamp-field.ts";
import type { Camera, LampKind } from "./look.ts";
import { PartField } from "./part-field.ts";
import { PieceField } from "./piece-field.ts";
import type { View } from "./view.ts";
import { type NumberedPlacement, type Square, divideIntoSquares, planSquares } from "./squares.ts";

const DISTANT_PER_FRAME = 2; // squares in the distance that are loaded in one frame
const TILES_PER_FRAME = 1; // tiles of ground whose heights are asked for in one frame

const isGlass = ({ material }: Part) => material.kind === "glass";

interface LoadedSquare {
  readonly square: Square;
  readonly lamps: readonly Lamp[];
  /** Whether things rest on the stones and snow. In the distance they stand on the bare land, which is faster. */
  readonly isExact: boolean;
}

/** Everything that stands in a place and never moves. Only the squares of the map around the camera are loaded. */
export class Scenery {
  readonly parts: PartField;
  /** Panes, which can be seen through. */
  readonly glass: PartField;
  readonly pieces: PieceField;
  private readonly pack: ModelPack;
  private readonly kinds: Readonly<Record<string, LampKind>>;
  private readonly heights: GroundHeights;
  private readonly terrain: Terrain;
  private squares: readonly Square[] = [];
  /** For each placement, how many lamps come before it. Lamps flicker by their number, wherever loading starts. */
  private lampsBefore = new Uint32Array();
  private readonly loaded = new Map<string, LoadedSquare>();
  private lampsAreOld = false;
  /** The lamps of all loaded squares. */
  lamps: readonly Lamp[] = [];

  constructor(
    gl: WebGL2RenderingContext, pack: ModelPack, placements: readonly Placement[],
    kinds: Readonly<Record<string, LampKind>>, heights: GroundHeights, terrain: Terrain, other?: Scenery,
  ) {
    this.pack = pack;
    this.kinds = kinds;
    this.heights = heights;
    this.terrain = terrain;
    this.parts = new PartField(gl, (part) => !isGlass(part));
    this.glass = new PartField(gl, isGlass);
    this.pieces = new PieceField(gl, pack, other?.pieces);
    this.change(placements);
  }

  /** Puts other things in the place. */
  change(placements: readonly Placement[]): void {
    for (const { square } of [...this.loaded.values()]) this.unload(square);
    this.squares = divideIntoSquares(placements);
    for (const name of new Set(placements.map(({ model }) => model))) for (const field of [this.parts, this.glass]) {
      field.prepare(this.find(name));
    }
    let lamps = 0;
    this.lampsBefore = Uint32Array.from(placements, ({ model }) => {
      const before = lamps;
      lamps += this.find(model).lights.length;
      return before;
    });
  }

  /**
   * Loads what the picture needs. In a frame with nothing else to load, it prepares one square that may soon come
   * near. Squares in the distance appear a few at a time, except in the first picture. This changes the drawing target,
   * so call it before the frame starts.
   */
  prepare(camera: Camera, view: View, sight: number): void {
    const { needed, soon, distant, isFar } = planSquares(this.squares, camera, view, sight), isFirst = this.loaded.size === 0;
    const isReady = ({ key }: Square) => this.loaded.get(key)?.isExact ?? false;
    let changed = false;
    for (const { square } of [...this.loaded.values()]) if (isFar(square)) {
      this.unload(square);
      changed = true;
    }
    const missing = needed.filter((square) => !isReady(square)), next = soon.find((square) => !isReady(square));
    for (const square of missing) this.load(square, true);
    // A square that comes near was loaded for the distance first, or it shows before its heights arrive.
    const rough = [...soon, ...distant].filter(({ key }) => !this.loaded.has(key));
    for (const square of rough.slice(0, isFirst ? rough.length : DISTANT_PER_FRAME)) {
      this.load(square, false);
      changed = true;
    }
    if (missing.length === 0 && next) {
      const resting = next.placements.filter((placement) => this.rests(placement)).map(({ at }) => at);
      if (this.heights.request(resting, TILES_PER_FRAME)) {
        this.load(next, true);
        changed = true;
      }
    }
    if (changed || missing.length > 0 || this.lampsAreOld) this.lamps = [...this.loaded.values()].flatMap(({ lamps }) => lamps);
    this.lampsAreOld = false;
  }

  /**
   * Loads one square of a picture that may be shown later. Returns whether all of them are loaded. This changes the
   * drawing target.
   */
  getReady(camera: Camera, view: View, sight: number): boolean {
    const { needed, soon, distant } = planSquares(this.squares, camera, view, sight);
    const near = needed.find(({ key }) => !this.loaded.get(key)?.isExact);
    const rough = near ? undefined : [...soon, ...distant].find(({ key }) => !this.loaded.has(key));
    if (near && this.heights.request(near.placements.filter((placement) => this.rests(placement)).map(({ at }) => at), TILES_PER_FRAME)) {
      this.load(near, true);
    } else if (rough) this.load(rough, false);
    return !near && !rough;
  }

  /** Puts another model where the one with this number in the list stands. */
  swap(number: number, model: string): void {
    const square = this.squares.find(({ placements }) => placements.some((it) => it.number === number));
    if (!square) return;
    const changed = { ...square, placements: square.placements.map((it) => (it.number === number ? { ...it, model } : it)) };
    this.squares = this.squares.map((it) => (it === square ? changed : it));
    const loaded = this.loaded.get(square.key);
    if (loaded) this.load(changed, loaded.isExact);
  }

  /** Gives the memory of the graphics card back. Nothing can be drawn afterwards. */
  dispose(): void {
    for (const { square } of [...this.loaded.values()]) this.unload(square);
    for (const field of [this.parts, this.glass, this.pieces]) field.dispose();
  }

  private unload({ key }: Square): void {
    this.parts.remove(key);
    this.glass.remove(key);
    this.pieces.remove(key);
    this.loaded.delete(key);
  }

  private find(name: string) {
    const model = this.pack.models[name];
    if (!model) throw new Error(`There is no model called "${name}"`);
    return model;
  }

  /** Buildings stand on their own base. Things made of pieces rest on the paving or snow. */
  private rests({ model }: Placement): boolean {
    const { footprint, pieces } = this.find(model);
    return !footprint && pieces.length > 0;
  }

  private load(square: Square, isExact: boolean): void {
    this.unload(square);
    const placed = square.placements.map((placement) => {
      const [x, y] = placement.at, rest = isExact && this.rests(placement) ? Math.max(0, this.heights.heightAt(x, y) - 0.05) : 0;
      const height = landAt(this.terrain, x, y) + rest;
      return { model: this.find(placement.model), at: [x, y, height] as Vec3, turn: placement.turn, placement };
    });
    this.parts.add(square.key, placed);
    this.glass.add(square.key, placed);
    this.pieces.add(square.key, placed);
    this.lampsAreOld = true;
    this.loaded.set(square.key, { square, isExact, lamps: placed.flatMap(({ at, placement }) => this.findLamps(placement, at)) });
  }

  private findLamps({ model, turn, number }: NumberedPlacement, position: Vec3): Lamp[] {
    const c = Math.cos(turn), s = Math.sin(turn);
    return this.find(model).lights.map((light, i) => {
      const kind = this.kinds[light.kind];
      if (!kind) throw new Error(`There is no kind of lamp called "${light.kind}"`);
      const [x, y, z] = light.at, at = add(position, [x * c - y * s, x * s + y * c, z], 1 / UNITS_PER_METRE);
      return { ...kind, at, phase: (this.lampsBefore[number]! + i) * 2.4 };
    });
  }
}
