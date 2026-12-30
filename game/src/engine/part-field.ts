import { MATERIAL_KINDS } from "../core/materials.ts";
import type { Mat4, Vec3 } from "../core/matrix.ts";
import { type Model, PART_SHAPES, type Part, type PartShape } from "../core/model-pack.ts";
import { TAU } from "../core/numbers.ts";
import { UNITS_PER_METRE } from "../core/units.ts";
import { type NumberedPart, isDistant, simplifyParts } from "./distant.ts";
import { type Program, createBuffer } from "./gl.ts";
import { createViewTest } from "./view.ts";

const FLOATS = 24; // six groups of four numbers
const BLOCK = 15; // Metres. Parts are drawn in blocks, so that whole blocks outside the picture can be skipped.

/** A model in its place. */
export interface Standing {
  readonly model: Model;
  readonly at: Vec3;
  readonly turn: number;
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
  /** Fewer and simpler parts for the distance, for each model that was used. */
  private readonly simplified = new Map<Model, readonly NumberedPart[]>();
  private readonly groups = new Map<string, readonly Group[]>();

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.meshes = PART_SHAPES.map((shape) => createShape(gl, shape, false));
    this.roughMeshes = PART_SHAPES.map((shape) => createShape(gl, shape, true));
  }

  /** Loads things under a name that removes them again. Metres and radians. */
  add(name: string, things: readonly Standing[], wanted: (part: Part) => boolean): void {
    const blocks = new Map<string, { readonly near: number[][]; readonly distant: number[][] }>();
    for (const { model, at, turn } of things) {
      const key = `${Math.floor(at[0] / BLOCK)},${Math.floor(at[1] / BLOCK)}`;
      let block = blocks.get(key);
      if (!block) blocks.set(key, (block = { near: PART_SHAPES.map(() => []), distant: PART_SHAPES.map(() => []) }));
      const move = at.map((value) => value * UNITS_PER_METRE) as unknown as Vec3;
      const addTo = (lists: number[][]) => ([part, i]: NumberedPart) => {
        if (!wanted(part)) return;
        const { material } = part;
        const seed = part.seed ?? (i * 7.31 + ((move[0] * 0.13 + move[1] * 0.37) % 53)) % 97;
        lists[PART_SHAPES.indexOf(part.shape)]!.push(
          ...placeNumbers(part, move, turn),
          ...material.colour, MATERIAL_KINDS.indexOf(material.kind), material.glow, material.snow, Math.abs(seed), 0,
        );
      };
      model.parts.forEach((part, i) => addTo(block.near)([part, i]));
      let simple = this.simplified.get(model);
      if (!simple) this.simplified.set(model, (simple = simplifyParts(model.parts)));
      simple.forEach(addTo(block.distant));
    }
    this.groups.set(name, [...blocks.values()].map(({ near, distant }) => this.createGroup(near, distant)));
  }

  remove(name: string): void {
    for (const { batches, distant } of this.groups.get(name) ?? []) for (const { layout, numbers } of [...batches, ...distant]) {
      this.gl.deleteVertexArray(layout);
      this.gl.deleteBuffer(numbers);
    }
    this.groups.delete(name);
  }

  private createGroup(lists: readonly (readonly number[])[], distant: readonly (readonly number[])[]): Group {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (const numbers of lists) {
      for (let i = 0; i < numbers.length; i += FLOATS) for (let axis = 0; axis < 3; axis++) {
        const value = numbers[i + axis]! / UNITS_PER_METRE;
        low[axis] = Math.min(low[axis]!, value);
        high[axis] = Math.max(high[axis]!, value);
      }
    }
    const createBatches = (all: readonly (readonly number[])[], meshes: readonly ShapeMesh[]) => all.flatMap((numbers, shape) =>
      (numbers.length === 0 ? [] : [{ shape, ...this.createLayout(meshes[shape]!, numbers), count: numbers.length / FLOATS }]));
    const centre = low.map((value, axis) => (value + high[axis]!) / 2) as unknown as Vec3;
    const size = Math.hypot(...low.map((value, axis) => high[axis]! - value));
    // Allow for parts that reach past their first point, such as the walls of a house.
    return {
      centre, radius: size / 2 + 8, batches: createBatches(lists, this.meshes), distant: createBatches(distant, this.roughMeshes),
    };
  }

  /** Things far from the eye are drawn in a simpler version, or not at all. Returns the number of draw calls. */
  draw(program: Program, matrix: Mat4, eye: Vec3, withDistant = true): number {
    const { gl } = this, isSeen = createViewTest(matrix);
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

  private createLayout(mesh: ShapeMesh, numbers: readonly number[]) {
    const { gl } = this;
    const layout = gl.createVertexArray();
    gl.bindVertexArray(layout);
    const buffer = createBuffer(gl, gl.ARRAY_BUFFER, new Float32Array(numbers));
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

/** Moves the sixteen numbers of a part to their place in the world, still in model units. */
function placeNumbers({ shape, numbers }: Part, move: Vec3, turn: number): number[] {
  const placed = [...numbers];
  const c = Math.cos(turn), s = Math.sin(turn);
  const points = shape === "blade" ? 4 : shape === "rod" || shape === "cylinder" ? 2 : 1;
  for (let i = 0; i < points * 4; i += 4) {
    const x = numbers[i]!, y = numbers[i + 1]!;
    placed[i] = x * c - y * s + move[0];
    placed[i + 1] = x * s + y * c + move[1];
    placed[i + 2]! += move[2];
  }
  if (points === 1) {
    // Turn the quaternion around the vertical axis as well.
    const [x, y, z, w] = numbers.slice(8, 12) as [number, number, number, number];
    const hc = Math.cos(turn / 2), hs = Math.sin(turn / 2);
    placed.splice(8, 4, hc * x - hs * y, hc * y + hs * x, hc * z + hs * w, hc * w - hs * z);
  }
  return placed;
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
