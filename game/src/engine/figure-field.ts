import { type Motion, movePoint, poseFigure, restingBones } from "../core/animation.ts";
import { Cloth } from "../core/cloth.ts";
import { type Figure, MAX_BONES, PICTURE_KINDS, type PictureKind } from "../core/figure.ts";
import type { Mat4, Vec3 } from "../core/matrix.ts";
import { type Program, type Texture, createBuffer, createPicture, createTexture } from "./gl.ts";
import { isInView } from "./view.ts";

/** What a figure without one of the pictures looks like: white, smooth, rather rough, not metal and without light. */
const PLAIN: Readonly<Record<PictureKind, readonly [number, number, number]>> = {
  colour: [255, 255, 255], bumps: [128, 128, 255], surface: [255, 158, 0], glow: [0, 0, 0],
};
const UNIFORMS: Readonly<Record<PictureKind, string>> = {
  colour: "uPicture", bumps: "uBumps", surface: "uSurface", glow: "uGlow",
};
const FLOATS = 6; // place and turn, row of poses, flash or, below 0, trace
const POSE_FLOATS = MAX_BONES * 12;

export interface FigureSource {
  readonly figure: Figure;
  readonly pictures: Readonly<Partial<Record<PictureKind, ImageBitmap>>>;
}

/** One figure in the place, at one moment. */
export interface Actor {
  /** Stays the same from frame to frame, so its cloth can move on. */
  readonly id: string;
  readonly figure: string;
  /** Metres. It stands on the ground. */
  readonly at: readonly [number, number];
  /** Radians, counterclockwise on the map. At 0 it faces x. */
  readonly turn: number;
  readonly motions: readonly Motion[];
  /** Lights the whole figure up, from 0 to 1. */
  readonly flash?: number;
  /** How far it has sunk into the ground, in metres. */
  readonly sunk?: number;
  /** Draws only a pale trace that breaks up into ash, without cloth or shadow. From 1, whole, to 0, gone. */
  readonly trace?: number;
}

interface Kind {
  readonly figure: Figure;
  readonly pictures: Readonly<Record<PictureKind, Texture>>;
  readonly layout: WebGLVertexArrayObject;
  readonly reach: number;
  readonly resting: readonly Vec3[];
  readonly copies: { readonly at: Vec3; readonly isTrace: boolean; readonly numbers: readonly number[] }[];
}

/** The loose cloth of one actor. */
interface Clothing {
  readonly kind: Kind;
  readonly sheets: readonly {
    readonly cloth: Cloth; readonly layout: WebGLVertexArrayObject; readonly points: WebGLBuffer; readonly count: number;
  }[];
  at: Vec3;
}

/** Every person and creature. All copies of one figure are drawn together. */
export class FigureField {
  private readonly gl: WebGL2RenderingContext;
  private readonly instances: WebGLBuffer;
  private readonly poses: Texture;
  private readonly kinds = new Map<string, Kind>();
  private readonly clothing = new Map<string, Clothing>();
  /** The row of poses that leaves points where they are. */
  private stillRow = 0;

  constructor(gl: WebGL2RenderingContext, sources: Readonly<Record<string, FigureSource>>) {
    this.gl = gl;
    this.instances = gl.createBuffer();
    this.poses = createTexture(gl, MAX_BONES * 3, 1, "numbers", { nearest: true });
    const plain = mapPictures((kind) => createPicture(gl, new ImageData(new Uint8ClampedArray([...PLAIN[kind], 255]), 1, 1), isColour(kind)));
    for (const [name, { figure, pictures }] of Object.entries(sources)) {
      this.kinds.set(name, {
        figure, layout: this.upload(figure), reach: measureReach(figure),
        pictures: mapPictures((kind) => (pictures[kind] ? createPicture(gl, pictures[kind], isColour(kind)) : plain[kind])),
        resting: restingBones(figure), copies: [],
      });
    }
  }

  /** Works out every pose. Call it once per frame, before drawing. */
  prepare(actors: readonly Actor[], time: number, wind: Vec3, heightAt: (x: number, y: number) => number): void {
    for (const { copies } of this.kinds.values()) copies.length = 0;
    this.forgetClothing(new Set(actors.map(({ id }) => id)));
    if (actors.length === 0) return;
    const poses = new Float32Array((actors.length + 1) * POSE_FLOATS);
    this.stillRow = actors.length;
    poses.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], this.stillRow * POSE_FLOATS);
    actors.forEach(({ id, figure: name, at: [x, y], turn, motions, flash = 0, sunk = 0, trace }, row) => {
      const kind = this.kinds.get(name);
      if (!kind) throw new Error(`There is no figure called "${name}"`);
      const pose = poses.subarray(row * POSE_FLOATS, (row + 1) * POSE_FLOATS);
      poseFigure(kind.figure, motions, pose);
      const at: Vec3 = [x, y, heightAt(x, y) - sunk];
      kind.copies.push({ at, isTrace: trace !== undefined, numbers: [...at, turn, row, trace === undefined ? flash : -trace] });
      if (kind.figure.cloths.length > 0 && trace === undefined) this.moveClothing(id, kind, pose, at, turn, time, wind);
    });
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.poses.handle);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, MAX_BONES * 3, actors.length + 1, 0, gl.RGBA, gl.FLOAT, poses);
  }

  /** Returns the number of draw calls. */
  draw(program: Program, matrix: Mat4, withTraces = true): number {
    const { gl } = this;
    let calls = 0;
    program.texture("uPoses", this.poses.handle);
    for (const { figure, pictures, layout, reach, copies } of this.kinds.values()) {
      const seen = copies.filter(({ at, isTrace }) => (withTraces || !isTrace) && isInView(matrix, at, reach));
      if (seen.length === 0) continue;
      gl.bindVertexArray(layout);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(seen.flatMap(({ numbers }) => numbers)), gl.DYNAMIC_DRAW);
      usePictures(program, pictures);
      gl.drawElementsInstanced(gl.TRIANGLES, figure.mesh.indices.length, gl.UNSIGNED_SHORT, 0, seen.length);
      calls++;
    }
    // Cloth is already where it should be in the world.
    gl.vertexAttribI4ui(3, 0, 0, 0, 0);
    gl.vertexAttrib4f(4, 1, 0, 0, 0);
    gl.vertexAttrib4f(5, 0, 0, 0, 0);
    gl.vertexAttrib1f(6, this.stillRow);
    gl.vertexAttrib1f(7, 0);
    for (const { kind, sheets, at } of this.clothing.values()) {
      if (!isInView(matrix, at, kind.reach)) continue;
      usePictures(program, kind.pictures);
      for (const { layout, count } of sheets) {
        gl.bindVertexArray(layout);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
        calls++;
      }
    }
    return calls;
  }

  private moveClothing(
    id: string, kind: Kind, pose: Float32Array, at: Vec3, turn: number, time: number, wind: Vec3,
  ): void {
    const { gl } = this;
    let clothing = this.clothing.get(id);
    if (!clothing || clothing.kind !== kind) this.clothing.set(id, (clothing = this.createClothing(kind)));
    clothing.at = at;
    const c = Math.cos(turn), s = Math.sin(turn);
    const place = (bone: number, point: Vec3): Vec3 => {
      const [x, y, z] = movePoint(pose, bone, point);
      return [at[0] + x * c - y * s, at[1] + x * s + y * c, at[2] + z];
    };
    for (const { cloth, points } of clothing.sheets) {
      cloth.move(time, place, (bone) => place(bone, kind.resting[bone]!), wind, at[2]);
      gl.bindBuffer(gl.ARRAY_BUFFER, points);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloth.positions);
      gl.bufferSubData(gl.ARRAY_BUFFER, cloth.positions.byteLength, cloth.normals);
    }
  }

  private createClothing(kind: Kind): Clothing {
    const { gl } = this;
    const sheets = kind.figure.cloths.map((shape) => {
      const layout = gl.createVertexArray(), points = gl.createBuffer(), size = shape.positions.byteLength;
      gl.bindVertexArray(layout);
      createBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, shape.indices);
      createBuffer(gl, gl.ARRAY_BUFFER, shape.pictureAt);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, points);
      gl.bufferData(gl.ARRAY_BUFFER, size * 2, gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, size);
      for (const slot of [0, 1, 2]) gl.enableVertexAttribArray(slot);
      gl.bindVertexArray(null);
      return { cloth: new Cloth(shape, kind.resting), layout, points, count: shape.indices.length };
    });
    return { kind, sheets, at: [0, 0, 0] };
  }

  /** Lets go of the cloth of actors that have left. */
  private forgetClothing(present: ReadonlySet<string>): void {
    for (const [id, { sheets }] of this.clothing) {
      if (present.has(id)) continue;
      for (const { layout, points } of sheets) {
        this.gl.deleteVertexArray(layout);
        this.gl.deleteBuffer(points);
      }
      this.clothing.delete(id);
    }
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
    gl.vertexAttribPointer(7, 1, gl.FLOAT, false, FLOATS * 4, 20);
    for (let slot = 0; slot < 8; slot++) gl.enableVertexAttribArray(slot);
    for (const slot of [5, 6, 7]) gl.vertexAttribDivisor(slot, 1);
    gl.bindVertexArray(null);
    return layout;
  }
}

/** Colours and light are stored for the eye. The other pictures hold plain numbers. */
const isColour = (kind: PictureKind) => kind === "colour" || kind === "glow";

function mapPictures(make: (kind: PictureKind) => Texture): Record<PictureKind, Texture> {
  return Object.fromEntries(PICTURE_KINDS.map((kind) => [kind, make(kind)])) as Record<PictureKind, Texture>;
}

function usePictures(program: Program, pictures: Kind["pictures"]): void {
  for (const kind of PICTURE_KINDS) program.texture(UNIFORMS[kind], pictures[kind].handle);
}

/** How far the resting figure stretches from the point between its feet, with room for a leap or a long swing. */
function measureReach({ mesh: { positions } }: Figure): number {
  let most = 0;
  for (let i = 0; i < positions.length; i += 3) most = Math.max(most, Math.hypot(...positions.subarray(i, i + 3)));
  return most * 1.5;
}
