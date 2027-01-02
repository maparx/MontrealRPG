import { MATERIAL_KINDS } from "../core/materials.ts";
import type { Mat4, Vec3 } from "../core/matrix.ts";
import { type Model, PART_SHAPES, type Part, type PartShape } from "../core/model-pack.ts";
import { TAU } from "../core/numbers.ts";
import { UNITS_PER_METRE } from "../core/units.ts";
import { type NumberedPart, isDistant, simplifyParts } from "./distant.ts";
import { type Program, createBuffer } from "./gl.ts";
import { type Ball, createViewTest } from "./view.ts";

const FLOATS = 24; // six groups of four numbers
const SEED = 22; // where the number of a part is that decides its pattern
const BLOCK = 15; // Metres. Parts are drawn in blocks, so that whole blocks outside the picture can be skipped.

/** A model in its place. */
export interface Standing {
  readonly model: Model;
  readonly at: Vec3;
  readonly turn: number;
}

/** Parts of one shape in a model that stands at the origin. */
interface PreparedParts {
  /** How many of the first groups of four numbers are points. */
  readonly points: number;
  readonly numbers: Float32Array;
  /** The first half of the pattern of a part without a seed. The other half comes from the place of the model. */
  readonly seeds: readonly (number | undefined)[];
}

/** The parts of a model for each shape, and fewer and simpler ones for the distance. */
interface PreparedModel {
  readonly near: readonly PreparedParts[];
  readonly distant: readonly PreparedParts[];
}

interface ShapeMesh {
  readonly points: WebGLBuffer;
  readonly indices: WebGLBuffer;
  readonly count: number;
}

interface Batch {
  readonly numbers: WebGLBuffer;
  readonly shape: number;
  readonly layout: WebGLVertexArrayObject;
  readonly count: number;
}

interface Group {
  readonly centre: Vec3;
  readonly radius: number;
  readonly batches: readonly Batch[];
  /** What is drawn instead when the group is far from the camera. */
  readonly distant: readonly Batch[];
}

/** Every loose part near the camera: rods, balls, boxes, rocks and blades of grass. They never move after loading. */
export class PartField {
  private readonly gl: WebGL2RenderingContext;
  private readonly meshes: readonly ShapeMesh[];
  private readonly roughMeshes: readonly ShapeMesh[];
  private readonly wanted: (part: Part) => boolean;
  private readonly prepared = new Map<Model, PreparedModel>();
  private readonly groups = new Map<string, readonly Group[]>();

  /** Holds only the wanted parts of each model. */
  constructor(gl: WebGL2RenderingContext, wanted: (part: Part) => boolean) {
    this.gl = gl;
    this.wanted = wanted;
    this.meshes = PART_SHAPES.map((shape) => createShape(gl, shape, false));
    this.roughMeshes = PART_SHAPES.map((shape) => createShape(gl, shape, true));
  }

  /** Gets the numbers of a model ready, so that loading it later is quick. */
  prepare(model: Model): PreparedModel {
    let prepared = this.prepared.get(model);
    if (!prepared) {
      const list = (parts: readonly NumberedPart[]) => {
        const wanted = parts.filter(([part]) => this.wanted(part));
        return PART_SHAPES.map((shape) => prepareParts(shape, wanted.filter(([part]) => part.shape === shape)));
      };
      prepared = { near: list(model.parts.map((part, i) => [part, i])), distant: list(simplifyParts(model.parts)) };
      this.prepared.set(model, prepared);
    }
    return prepared;
  }

  /** Loads things under a name that removes them again. Metres and radians. */
  add(name: string, things: readonly Standing[]): void {
    const blocks = new Map<string, Standing[]>();
    for (const thing of things) {
      const key = `${Math.floor(thing.at[0] / BLOCK)},${Math.floor(thing.at[1] / BLOCK)}`, block = blocks.get(key);
      if (block) block.push(thing);
      else blocks.set(key, [thing]);
    }
    const place = (block: readonly Standing[], version: keyof PreparedModel) => PART_SHAPES.map((_, shape) => {
      const lists = block.map((thing) => ({ thing, parts: this.prepare(thing.model)[version][shape]! }));
      const placed = new Float32Array(lists.reduce((sum, { parts }) => sum + parts.numbers.length, 0));
      let first = 0;
      for (const { thing, parts } of lists) {
        placeParts(parts, thing, placed, first);
        first += parts.numbers.length;
      }
      return placed;
    });
    this.groups.set(name, [...blocks.values()].map((block) => this.createGroup(place(block, "near"), place(block, "distant"))));
  }

  remove(name: string): void {
    for (const { batches, distant } of this.groups.get(name) ?? []) for (const { layout, numbers } of [...batches, ...distant]) {
      this.gl.deleteVertexArray(layout);
      this.gl.deleteBuffer(numbers);
    }
    this.groups.delete(name);
  }

  /** Gives the memory of the graphics card back. */
  dispose(): void {
    for (const name of [...this.groups.keys()]) this.remove(name);
    for (const { points, indices } of [...this.meshes, ...this.roughMeshes]) for (const buffer of [points, indices]) this.gl.deleteBuffer(buffer);
  }

  private createGroup(lists: readonly Float32Array[], distant: readonly Float32Array[]): Group {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (const numbers of lists) {
      for (let i = 0; i < numbers.length; i += FLOATS) for (let axis = 0; axis < 3; axis++) {
        const value = numbers[i + axis]! / UNITS_PER_METRE;
        low[axis] = Math.min(low[axis]!, value);
        high[axis] = Math.max(high[axis]!, value);
      }
    }
    const createBatches = (all: readonly Float32Array[], meshes: readonly ShapeMesh[]) => all.flatMap((numbers, shape) =>
      (numbers.length === 0 ? [] : [{ shape, ...this.createLayout(meshes[shape]!, numbers), count: numbers.length / FLOATS }]));
    const centre = low.map((value, axis) => (value + high[axis]!) / 2) as unknown as Vec3;
    const size = Math.hypot(...low.map((value, axis) => high[axis]! - value));
    // Allow for parts that reach past their first point, such as the walls of a house.
    return {
      centre, radius: size / 2 + 8, batches: createBatches(lists, this.meshes), distant: createBatches(distant, this.roughMeshes),
    };
  }

  /** Things far from the eye are drawn in a simpler version, or not at all. With a ball, only what touches it is drawn. Returns the number of draw calls. */
  draw(program: Program, matrix: Mat4, eye: Vec3, withDistant = true, within?: Ball): number {
    const { gl } = this, isSeen = createViewTest(matrix, within);
    const visible = [...this.groups.values()].flat().filter(({ centre, radius }) => isSeen(centre, radius) && (withDistant || !isDistant(eye, centre)))
      .map(({ centre, batches, distant }) => (isDistant(eye, centre) ? { meshes: this.roughMeshes, batches: distant } : { meshes: this.meshes, batches }));
    let calls = 0;
    PART_SHAPES.forEach((_, shape) => {
      program.set("uShape", shape);
      for (const { meshes, batches } of visible) for (const batch of batches) {
        if (batch.shape !== shape) continue;
        gl.bindVertexArray(batch.layout);
        gl.drawElementsInstanced(gl.TRIANGLES, meshes[shape]!.count, gl.UNSIGNED_SHORT, 0, batch.count);
        calls++;
      }
    });
    return calls;
  }

  private createLayout(mesh: ShapeMesh, numbers: Float32Array) {
    const { gl } = this;
    const layout = gl.createVertexArray();
    gl.bindVertexArray(layout);
    const buffer = createBuffer(gl, gl.ARRAY_BUFFER, numbers);
    for (let slot = 0; slot < 6; slot++) {
      gl.enableVertexAttribArray(2 + slot);
      gl.vertexAttribPointer(2 + slot, 4, gl.FLOAT, false, FLOATS * 4, slot * 16);
      gl.vertexAttribDivisor(2 + slot, 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.points);
    for (let slot = 0; slot < 2; slot++) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 24, slot * 12);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indices);
    gl.bindVertexArray(null);
    return { layout, numbers: buffer };
  }
}

function prepareParts(shape: PartShape, parts: readonly NumberedPart[]): PreparedParts {
  return {
    points: shape === "blade" ? 4 : shape === "rod" || shape === "cylinder" ? 2 : 1,
    numbers: Float32Array.from(parts.flatMap(([{ numbers, material, seed }]) => [
      ...numbers, ...material.colour, MATERIAL_KINDS.indexOf(material.kind), material.glow, material.snow, Math.abs(seed ?? 0), 0,
    ])),
    seeds: parts.map(([{ seed }, i]) => (seed === undefined ? i * 7.31 : undefined)),
  };
}

/** Copies the parts of a model to their place in the world, still in model units. */
function placeParts({ points, numbers, seeds }: PreparedParts, { at, turn }: Standing, placed: Float32Array, first: number): void {
  const c = Math.cos(turn), s = Math.sin(turn), [moveX, moveY, moveZ] = at.map((value) => value * UNITS_PER_METRE) as unknown as Vec3;
  placed.set(numbers, first);
  for (let part = 0; part < seeds.length; part++) {
    const start = first + part * FLOATS, seed = seeds[part];
    for (let i = start; i < start + points * 4; i += 4) {
      const x = placed[i]!, y = placed[i + 1]!;
      placed[i] = x * c - y * s + moveX;
      placed[i + 1] = x * s + y * c + moveY;
      placed[i + 2]! += moveZ;
    }
    if (points === 1) {
      // Turn the quaternion around the vertical axis as well.
      const [x, y, z, w] = [placed[start + 8]!, placed[start + 9]!, placed[start + 10]!, placed[start + 11]!];
      const hc = Math.cos(turn / 2), hs = Math.sin(turn / 2);
      placed[start + 8] = hc * x - hs * y;
      placed[start + 9] = hc * y + hs * x;
      placed[start + 10] = hc * z + hs * w;
      placed[start + 11] = hc * w - hs * z;
    }
    if (seed !== undefined) placed[start + SEED] = Math.abs((seed + ((moveX * 0.13 + moveY * 0.37) % 53)) % 97);
  }
}

/** Each point has a position and three extra numbers: a normal, or which end of a rod it belongs to. */
function createShape(gl: WebGL2RenderingContext, shape: PartShape, isRough: boolean): ShapeMesh {
  const points: number[] = [], indices: number[] = [];
  const grid = (columns: number, rows: number, at: (u: number, v: number) => readonly number[]) => {
    const first = points.length / 6;
    for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
      points.push(...at(column / columns, row / rows));
      if (row === rows || column === columns) continue;
      const a = first + row * (columns + 1) + column, b = a + columns + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  };
  const sides = isRough ? 5 : 12;
  switch (shape) {
    case "rod": {
      const rings = isRough ? [[0, 0], [0, 1]] as const : [[-1, 0], [-0.55, 0], [0, 0], [0, 1], [0.55, 1], [1, 1]] as const;
      grid(sides, rings.length - 1, (u, v) => {
        const [height, end] = rings[Math.round(v * (rings.length - 1))]!;
        const angle = u * TAU, tilt = (height * Math.PI) / 2;
        return [Math.cos(angle) * Math.cos(tilt), Math.sin(angle) * Math.cos(tilt), Math.sin(tilt), end, 0, 0];
      });
      break;
    }
    case "cylinder":
      grid(sides, 1, (u, v) => [Math.cos(u * TAU), Math.sin(u * TAU), 0, v, 0, 0]);
      for (const end of [0, 1]) {
        grid(sides, 1, (u, v) => [v * Math.cos(u * TAU), v * Math.sin(u * TAU), 0, end, end ? 1 : -1, 0]);
      }
      break;
    case "ball":
      grid(sides, isRough ? 4 : 8, (u, v) => {
        const angle = u * TAU, tilt = (v - 0.5) * Math.PI;
        return [Math.cos(angle) * Math.cos(tilt), Math.sin(angle) * Math.cos(tilt), Math.sin(tilt), 0, 0, 0];
      });
      break;
    case "box":
    case "rock":
      for (let axis = 0; axis < 3; axis++) for (const side of [1, -1]) {
        const steps = shape === "box" ? 1 : isRough ? 2 : 6;
        grid(steps, steps, (u, v) => {
          const point = [0, 0, 0], normal = [0, 0, 0];
          point[axis] = normal[axis] = side;
          point[(axis + 1) % 3] = (u * 2 - 1) * side;
          point[(axis + 2) % 3] = v * 2 - 1;
          return [...point, ...normal];
        });
      }
      break;
    case "blade":
      grid(1, isRough ? 1 : 3, (u, v) => [u, v, 0, 0, 0, 0]);
  }
  gl.bindVertexArray(null);
  return {
    points: createBuffer(gl, gl.ARRAY_BUFFER, new Float32Array(points)),
    indices: createBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices)),
    count: indices.length,
  };
}
