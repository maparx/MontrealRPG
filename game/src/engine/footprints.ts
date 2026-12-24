import type { Vec3 } from "../core/matrix.ts";
import { Target, type Texture, createTexture } from "./gl.ts";
import type { Programs } from "./shaders.ts";

const FLOATS = 6;
/** Width in metres of the square around the camera in which prints show. */
const AREA = 36;

/** A mark that a foot leaves. It shows best in snow. */
export interface Footprint {
  /** Metres. */
  readonly at: readonly [number, number];
  /** Radians, counterclockwise on the map. */
  readonly turn: number;
  /** Length and width in metres. */
  readonly size: readonly [number, number];
  /** 1 is freshly pressed, and 0 has filled up with snow. */
  readonly depth: number;
}

/**
 * A map of trodden ground around the camera. It is drawn anew for each frame, so prints can fade and the place can be
 * any size.
 */
export class Footprints {
  private readonly gl: WebGL2RenderingContext;
  private readonly programs: Programs;
  private readonly noise: Texture;
  private readonly target: Target;
  private readonly instances: WebGLBuffer;
  private readonly layout: WebGLVertexArrayObject;
  private area: Vec3 = [0, 0, AREA];

  constructor(gl: WebGL2RenderingContext, programs: Programs, noise: Texture, size: number) {
    this.gl = gl;
    this.programs = programs;
    this.noise = noise;
    this.target = new Target(gl, [createTexture(gl, size, size, "amount")]);
    this.instances = gl.createBuffer();
    this.layout = gl.createVertexArray();
    gl.bindVertexArray(this.layout);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, FLOATS * 4, 0);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, FLOATS * 4, 16);
    for (const slot of [0, 1]) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribDivisor(slot, 1);
    }
    gl.bindVertexArray(null);
  }

  get map(): Texture {
    return this.target.textures[0]!;
  }

  /** The corner of the map and its width, in metres. */
  get place(): Vec3 {
    return this.area;
  }

  /** Returns the number of draw calls. This changes the drawing target, so call it before the frame starts. */
  prepare(prints: readonly Footprint[], target: Vec3): number {
    const { gl } = this;
    // Move in whole pixels, so prints do not shimmer when the camera moves.
    const pixel = AREA / this.target.width;
    const corner = (value: number) => Math.round((value - AREA / 2) / pixel) * pixel;
    this.area = [corner(target[0]), corner(target[1]), AREA];
    this.target.bind();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const near = prints.filter(({ at, depth }) =>
      depth > 0 && Math.max(Math.abs(at[0] - target[0]), Math.abs(at[1] - target[1])) < AREA / 2 + 1);
    if (near.length === 0) return 0;
    const numbers = near.flatMap(({ at, turn, size, depth }) => [...at, turn, depth, size[0] / 2, size[1] / 2]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(numbers), gl.DYNAMIC_DRAW);
    this.programs.footprints.use().texture("uNoise", this.noise.handle).set("uArea", this.area);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX); // where two prints overlap, the deeper one stays
    gl.bindVertexArray(this.layout);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, near.length);
    gl.blendEquation(gl.FUNC_ADD);
    gl.disable(gl.BLEND);
    return 1;
  }
}
