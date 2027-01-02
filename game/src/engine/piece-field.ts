import { MATERIAL_KINDS } from "../core/materials.ts";
import type { Mat4, Vec3 } from "../core/matrix.ts";
import type { MeshData, ModelPack } from "../core/model-pack.ts";
import { UNITS_PER_METRE } from "../core/units.ts";
import { isDistant } from "./distant.ts";
import { type Program, createBuffer } from "./gl.ts";
import type { Standing } from "./part-field.ts";
import { PIECE_SHAPE } from "./shaders.ts";
import { type Ball, createViewTest } from "./view.ts";

const FLOATS = 13; // place and turn, scale, seed, lit, wall colour, paint colour

interface Mesh {
  readonly layout: WebGLVertexArrayObject;
  readonly count: number;
}

/** Copies of one mesh that lie next to each other in the list for the graphics card. */
interface Run {
  readonly mesh: Mesh;
  readonly first: number;
  readonly count: number;
}

interface Copy {
  readonly numbers: readonly number[];
  readonly centre: Vec3;
  readonly radius: number;
  readonly shadow: boolean;
}

interface Listed {
  readonly instances: WebGLBuffer;
  matrix?: Mat4;
  within?: Ball | undefined;
  runs: readonly Run[];
}

/** Every sculpted piece near the camera. All copies of one mesh are drawn together. */
export class PieceField {
  private readonly gl: WebGL2RenderingContext;
  /** What is listed now: one list for what lies in a hole, and one for the rest. The depth and the colours of one frame use the same lists. */
  private readonly lists: readonly [Listed, Listed];
  private readonly palette: { readonly colour: Float32Array; readonly surface: Float32Array };
  private readonly meshes = new Map<
    string, { fine: Mesh; rough: Mesh; middle: Vec3; radius: number; copies: Map<string, Copy[]> }
  >();

  /** `other` is a field with the same models, whose meshes this one uses too. */
  constructor(gl: WebGL2RenderingContext, pack: ModelPack, other?: PieceField) {
    this.gl = gl;
    this.lists = [{ instances: gl.createBuffer(), runs: [] }, { instances: gl.createBuffer(), runs: [] }];
    this.palette = {
      colour: new Float32Array(pack.palette.flatMap(({ colour, kind }) => [...colour, MATERIAL_KINDS.indexOf(kind)])),
      surface: new Float32Array(pack.palette.flatMap(({ glow, snow }) => [glow, snow, 0, 0])),
    };
    if (other) {
      for (const [name, mesh] of other.meshes) this.meshes.set(name, { ...mesh, copies: new Map() });
      return;
    }
    for (const [name, { fine, rough }] of Object.entries(pack.meshes)) {
      this.meshes.set(name, { fine: this.upload(fine), rough: this.upload(rough), ...measure(fine), copies: new Map() });
    }
  }

  /** Loads things under a name that removes them again. Metres and radians. */
  add(name: string, things: readonly Standing[]): void {
    for (const { model, at, turn } of things) {
      const c = Math.cos(turn), s = Math.sin(turn);
      for (const piece of model.pieces) {
        const mesh = this.meshes.get(piece.mesh);
        if (!mesh) throw new Error(`The model file has no mesh called "${piece.mesh}"`);
        const [x, y, z] = piece.at.map((value) => value / UNITS_PER_METRE) as unknown as Vec3;
        const place: Vec3 = [at[0] + x * c - y * s, at[1] + x * s + y * c, at[2] + z];
        const whole = turn + piece.turn, scale = piece.scale / UNITS_PER_METRE;
        const wc = Math.cos(whole), ws = Math.sin(whole);
        const [mx, my, mz] = mesh.middle;
        let copies = mesh.copies.get(name);
        if (!copies) mesh.copies.set(name, (copies = []));
        copies.push({
          numbers: [...place, whole, piece.scale, piece.seed, piece.lit ? 1 : 0, ...piece.wall, ...piece.paint],
          centre: [place[0] + (mx * wc - my * ws) * scale, place[1] + (mx * ws + my * wc) * scale, place[2] + mz * scale],
          radius: mesh.radius * scale,
          shadow: piece.shadow,
        });
      }
    }
  }

  remove(name: string): void {
    for (const { copies } of this.meshes.values()) copies.delete(name);
  }

  /** Gives the memory of the graphics card back, except for the meshes, which other fields may use. */
  dispose(): void {
    for (const { instances } of this.lists) this.gl.deleteBuffer(instances);
  }

  /** Pieces far from the eye are drawn in their rough version. With a ball, only what touches it is drawn. Returns the number of draw calls. */
  draw(program: Program, matrix: Mat4, eye: Vec3, forShadows: boolean, within?: Ball): number {
    const { gl } = this;
    const listed = this.lists[within?.isHole ? 1 : 0];
    if (matrix !== listed.matrix || within !== listed.within) {
      Object.assign(listed, { matrix, within, runs: this.list(listed.instances, matrix, eye, forShadows, within) });
    }
    const { runs, instances } = listed;
    program.set("uShape", PIECE_SHAPE);
    program.set("uPaletteColour", this.palette.colour).set("uPaletteSurface", this.palette.surface);
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    for (const { mesh, first, count } of runs) {
      gl.bindVertexArray(mesh.layout);
      let offset = first * 4;
      for (const [slot, size] of [[3, 4], [4, 3], [5, 3], [6, 3]] as const) {
        gl.vertexAttribPointer(slot, size, gl.FLOAT, false, FLOATS * 4, offset);
        offset += size * 4;
      }
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0, count);
    }
    return runs.length;
  }

  /** Sends all copies in view to the graphics card, one mesh after the other. */
  private list(instances: WebGLBuffer, matrix: Mat4, eye: Vec3, forShadows: boolean, within?: Ball): Run[] {
    const { gl } = this, isSeen = createViewTest(matrix, within), runs: Run[] = [];
    const numbers: number[] = [];
    for (const { fine, rough, copies } of this.meshes.values()) {
      const near: number[] = [], distant: number[] = [];
      for (const group of copies.values()) for (const copy of group) {
        if (forShadows && !copy.shadow) continue;
        if (isSeen(copy.centre, copy.radius)) (forShadows || isDistant(eye, copy.centre) ? distant : near).push(...copy.numbers);
      }
      for (const [mesh, list] of [[fine, near], [rough, distant]] as const) {
        if (list.length > 0) runs.push({ mesh, first: numbers.length, count: list.length / FLOATS });
        numbers.push(...list);
      }
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(numbers), gl.DYNAMIC_DRAW);
    return runs;
  }

  private upload({ positions, normals, materials, shade, indices }: MeshData): Mesh {
    const { gl } = this;
    const count = materials.length, stride = 20;
    const bytes = new DataView(new ArrayBuffer(count * stride));
    for (let point = 0; point < count; point++) {
      const at = point * stride;
      for (let axis = 0; axis < 3; axis++) {
        bytes.setFloat32(at + axis * 4, positions[point * 3 + axis]!, true);
        bytes.setInt8(at + 16 + axis, normals[point * 3 + axis]!);
      }
      bytes.setUint8(at + 12, materials[point]!);
      bytes.setUint8(at + 13, shade[point]!);
    }
    const layout = gl.createVertexArray();
    gl.bindVertexArray(layout);
    createBuffer(gl, gl.ARRAY_BUFFER, bytes);
    createBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from(indices));
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_BYTE, stride, 12);
    gl.vertexAttribPointer(2, 3, gl.BYTE, true, stride, 16);
    for (let slot = 0; slot < 7; slot++) {
      gl.enableVertexAttribArray(slot);
      if (slot >= 3) gl.vertexAttribDivisor(slot, 1);
    }
    gl.bindVertexArray(null);
    return { layout, count: indices.length };
  }
}

function measure({ positions }: MeshData): { middle: Vec3; radius: number } {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  positions.forEach((value, i) => {
    low[i % 3] = Math.min(low[i % 3]!, value);
    high[i % 3] = Math.max(high[i % 3]!, value);
  });
  const middle = low.map((value, axis) => (value + high[axis]!) / 2) as unknown as Vec3;
  return { middle, radius: Math.hypot(...low.map((value, axis) => high[axis]! - value)) / 2 };
}
