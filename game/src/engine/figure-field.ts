import { type Motion, poseFigure } from "../core/animation.ts";
import { type Figure, MAX_BONES } from "../core/figure.ts";
import type { Mat4, Vec3 } from "../core/matrix.ts";
import { type Program, type Texture, createBuffer, createPicture, createTexture } from "./gl.ts";
import { isInView } from "./view.ts";

const FLOATS = 5; // place and turn, row of poses
const POSE_FLOATS = MAX_BONES * 12;

export interface FigureSource {
  readonly figure: Figure;
  readonly picture: ImageBitmap;
}

/** One figure in the place, at one moment. */
export interface Actor {
  readonly figure: string;
  /** Metres. It stands on the ground. */
  readonly at: readonly [number, number];
  /** Radians, counterclockwise on the map. At 0 it faces x. */
  readonly turn: number;
  readonly motions: readonly Motion[];
}

interface Kind {
  readonly figure: Figure;
  readonly picture: Texture;
  readonly layout: WebGLVertexArrayObject;
  readonly reach: number;
  readonly copies: { readonly at: Vec3; readonly numbers: readonly number[] }[];
}

/** Every person and creature. All copies of one figure are drawn together. */
export class FigureField {
  private readonly gl: WebGL2RenderingContext;
  private readonly instances: WebGLBuffer;
  private readonly poses: Texture;
  private readonly kinds = new Map<string, Kind>();

  constructor(gl: WebGL2RenderingContext, sources: Readonly<Record<string, FigureSource>>) {
    this.gl = gl;
    this.instances = gl.createBuffer();
    this.poses = createTexture(gl, MAX_BONES * 3, 1, "numbers", { nearest: true });
    for (const [name, { figure, picture }] of Object.entries(sources)) {
      this.kinds.set(name, {
        figure, picture: createPicture(gl, picture), layout: this.upload(figure), reach: measureReach(figure), copies: [],
      });
    }
  }

  /** Works out every pose. Call it once per frame, before drawing. */
  prepare(actors: readonly Actor[], heightAt: (x: number, y: number) => number): void {
    for (const { copies } of this.kinds.values()) copies.length = 0;
    if (actors.length === 0) return;
    const poses = new Float32Array(actors.length * POSE_FLOATS);
    actors.forEach(({ figure: name, at: [x, y], turn, motions }, row) => {
      const kind = this.kinds.get(name);
      if (!kind) throw new Error(`There is no figure called "${name}"`);
      poseFigure(kind.figure, motions, poses.subarray(row * POSE_FLOATS, (row + 1) * POSE_FLOATS));
      const at: Vec3 = [x, y, heightAt(x, y)];
      kind.copies.push({ at, numbers: [...at, turn, row] });
    });
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.poses.handle);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, MAX_BONES * 3, actors.length, 0, gl.RGBA, gl.FLOAT, poses);
  }

  /** Returns the number of draw calls. */
  draw(program: Program, matrix: Mat4): number {
    const { gl } = this;
    let calls = 0;
    program.texture("uPoses", this.poses.handle);
    for (const { figure, picture, layout, reach, copies } of this.kinds.values()) {
      const seen = copies.filter(({ at }) => isInView(matrix, at, reach));
      if (seen.length === 0) continue;
      gl.bindVertexArray(layout);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(seen.flatMap(({ numbers }) => numbers)), gl.DYNAMIC_DRAW);
      program.texture("uPicture", picture.handle);
      gl.drawElementsInstanced(gl.TRIANGLES, figure.mesh.indices.length, gl.UNSIGNED_SHORT, 0, seen.length);
      calls++;
    }
    return calls;
  }

  private upload({ mesh }: Figure): WebGLVertexArrayObject {
    const { gl } = this;
    const layout = gl.createVertexArray();
    gl.bindVertexArray(layout);
    createBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, mesh.indices);
    createBuffer(gl, gl.ARRAY_BUFFER, mesh.positions);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    createBuffer(gl, gl.ARRAY_BUFFER, mesh.normals);
    gl.vertexAttribPointer(1, 3, gl.BYTE, true, 4, 0);
    createBuffer(gl, gl.ARRAY_BUFFER, mesh.pictureAt);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
    createBuffer(gl, gl.ARRAY_BUFFER, mesh.bones);
    gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, 0, 0);
    createBuffer(gl, gl.ARRAY_BUFFER, mesh.weights);
    gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    gl.vertexAttribPointer(5, 4, gl.FLOAT, false, FLOATS * 4, 0);
    gl.vertexAttribPointer(6, 1, gl.FLOAT, false, FLOATS * 4, 16);
    for (let slot = 0; slot < 7; slot++) gl.enableVertexAttribArray(slot);
    gl.vertexAttribDivisor(5, 1);
    gl.vertexAttribDivisor(6, 1);
    gl.bindVertexArray(null);
    return layout;
  }
}

/** How far the resting figure stretches from the point between its feet, with room for a leap or a long swing. */
function measureReach({ mesh: { positions } }: Figure): number {
  let most = 0;
  for (let i = 0; i < positions.length; i += 3) most = Math.max(most, Math.hypot(...positions.subarray(i, i + 3)));
  return most * 1.5;
}
