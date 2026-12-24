import { clamp } from "../core/numbers.ts";
import type { GroundGrid, GroundSurface } from "../core/place.ts";
import { CELL, UNITS_PER_METRE } from "../core/units.ts";
import { type Program, Target, type Texture, createBuffer, createTexture, updateMipmaps } from "./gl.ts";
import type { Detail } from "./look.ts";
import { GROUND_PATTERNS, HARD_EDGE, MAX_SURFACES, PAVEMENT, type Programs } from "./shaders.ts";
import { type View, groundInView, isInView } from "./view.ts";

const TILE = 8; // Ground squares along each side of a painted tile.
const MARGIN = 16; // Extra pixels around each tile, so neighbours blend without a seam.
const OUTSIDE = 3; // Tiles painted past the edge of the map.
const SPARE = 4; // Tiles kept free for things that stand outside the view.
const HEIGHTS = 64; // Heights kept per side of a tile, for placing things on the ground.

interface Tile {
  readonly target: Target;
  readonly heights: Uint8Array;
  lastUsed: number;
}

/** Paints the ground in tiles when they first come into view, and keeps the ones used last. */
export class Ground {
  private readonly gl: WebGL2RenderingContext;
  private readonly programs: Programs;
  private readonly noise: Texture;
  private readonly grid: GroundGrid;
  private readonly map: Texture;
  private readonly size: number;
  private readonly tiles = new Map<string, Tile>();
  private readonly mesh: { readonly layout: WebGLVertexArrayObject; readonly count: number };
  private readonly surface = new Float32Array(MAX_SURFACES * 4);
  private readonly tint = new Float32Array(MAX_SURFACES * 4);
  private readonly snowCover: number;
  private readonly reader: WebGLFramebuffer;
  private readonly capacity: number;
  private uses = 0;

  constructor(
    gl: WebGL2RenderingContext, programs: Programs, noise: Texture, grid: GroundGrid,
    surfaces: Readonly<Record<string, GroundSurface>>, snowCover: number, detail: Detail,
  ) {
    this.gl = gl;
    this.programs = programs;
    this.noise = noise;
    this.grid = grid;
    this.snowCover = snowCover;
    this.size = detail.groundSize;
    this.capacity = Math.floor(22 * 1024 / detail.groundSize);
    this.reader = gl.createFramebuffer();
    if (grid.surfaces.length > MAX_SURFACES) throw new RangeError(`A place can use at most ${MAX_SURFACES} surfaces`);
    grid.surfaces.forEach((name, i) => {
      const surface = surfaces[name];
      if (!surface) throw new Error(`There is no ground surface called "${name}"`);
      const pattern = (GROUND_PATTERNS as readonly string[]).indexOf(surface.pattern);
      if (pattern < 0) throw new Error(`There is no ground pattern called "${surface.pattern}"`);
      this.surface.set([pattern, surface.holdsSnow, surface.extraSnow, surface.wetness], i * 4);
      const flags = (surface.hardEdge ? HARD_EDGE : 0) + (surface.pavement ? PAVEMENT : 0);
      this.tint.set([...surface.tint, flags], i * 4);
    });
    const pixels = new Uint8Array(grid.width * grid.depth * 4);
    grid.surface.forEach((value, i) => pixels.set([value, grid.blocked[i]!, 0, 255], i * 4));
    this.map = createTexture(gl, grid.width, grid.depth, "colour", { data: pixels, nearest: true });
    this.mesh = createGrid(gl, detail.groundSteps);
  }

  /**
   * Paints any new tiles in view. When they do not all fit in memory, the ones farthest from the camera are left out,
   * where haze hides the ground. This changes the drawing target, so call it before the frame starts.
   */
  prepare(view: View): readonly (readonly [number, number])[] {
    const { low, high } = groundInView(view);
    const range = (axis: 0 | 1, size: number) => [
      Math.max(Math.floor(low[axis] / CELL / TILE), -OUTSIDE),
      Math.min(Math.floor(high[axis] / CELL / TILE), Math.ceil(size / TILE) + OUTSIDE - 1),
    ] as const;
    const [left, right] = range(0, this.grid.width), [bottom, top] = range(1, this.grid.depth);
    const visible: { readonly tile: readonly [number, number]; readonly away: number }[] = [];
    for (let y = bottom; y <= top; y++) for (let x = left; x <= right; x++) {
      const middle = [(x + 0.5) * TILE * CELL, (y + 0.5) * TILE * CELL, 0] as const;
      if (isInView(view.matrix, middle, TILE * CELL * 0.8)) {
        visible.push({ tile: [x, y], away: Math.hypot(middle[0] - view.eye[0], middle[1] - view.eye[1]) });
      }
    }
    const kept = visible.sort((a, b) => a.away - b.away).slice(0, this.capacity - SPARE).map(({ tile }) => tile);
    for (const [x, y] of kept) this.tile(x, y);
    return kept;
  }

  /** Returns the number of draw calls. */
  draw(program: Program, tiles: readonly (readonly [number, number])[]): number {
    const { gl } = this;
    const edge = MARGIN / this.size;
    program.texture("uNoise", this.noise.handle).set("uPainted", [edge, edge, 1 - 2 * edge, 1 - 2 * edge]);
    gl.bindVertexArray(this.mesh.layout);
    for (const [x, y] of tiles) {
      const [colour, shape] = this.tile(x, y).target.textures as [Texture, Texture];
      program.texture("uColourMap", colour.handle).texture("uShapeMap", shape.handle);
      program.set("uArea", [x * TILE * CELL, y * TILE * CELL, TILE * CELL, TILE * CELL]);
      gl.drawElements(gl.TRIANGLES, this.mesh.count, gl.UNSIGNED_SHORT, 0);
    }
    return tiles.length;
  }

  /** Height of the paving or snow at a point, in metres. Paints the tile if needed. */
  heightAt(x: number, y: number): number {
    let sum = 0;
    // The middle and four points around it, so a joint between two stones does not matter.
    for (const [dx, dy] of [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]] as const) {
      const u = (x + dx) / CELL / TILE, v = (y + dy) / CELL / TILE;
      const { heights } = this.tile(Math.floor(u), Math.floor(v));
      const edge = MARGIN / this.size;
      const pixel = (share: number) =>
        clamp(Math.floor((edge + (share - Math.floor(share)) * (1 - 2 * edge)) * HEIGHTS), 0, HEIGHTS - 1);
      sum += ((heights[(pixel(v) * HEIGHTS + pixel(u)) * 4 + 2]! / 255) * 64 - 16) / UNITS_PER_METRE;
    }
    return sum / 5;
  }

  private tile(x: number, y: number): Tile {
    const key = `${x},${y}`;
    let tile = this.tiles.get(key);
    if (!tile) this.tiles.set(key, (tile = this.paint(x, y, this.takeOldTarget())));
    tile.lastUsed = this.uses++;
    return tile;
  }

  private takeOldTarget(): Target | undefined {
    if (this.tiles.size < this.capacity) return undefined;
    const [key, tile] = [...this.tiles].reduce((a, b) => (a[1].lastUsed < b[1].lastUsed ? a : b));
    this.tiles.delete(key);
    return tile.target;
  }

  private paint(x: number, y: number, oldTarget: Target | undefined): Tile {
    const { gl, size } = this;
    const target = oldTarget ?? new Target(gl, [
      createTexture(gl, size, size, "colour", { mipmaps: true }),
      createTexture(gl, size, size, "colour", { mipmaps: true }),
    ]);
    const margin = (TILE * MARGIN) / (size - 2 * MARGIN);
    target.bind();
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    this.programs.groundPaint.use()
      .texture("uNoise", this.noise.handle).texture("uMap", this.map.handle)
      .set("uArea", [x * TILE - margin, y * TILE - margin, TILE + 2 * margin, TILE + 2 * margin])
      .set("uMapSize", [this.grid.width, this.grid.depth])
      .set("uSnow", this.snowCover).set("uOutside", this.grid.outside)
      .set("uSurface", this.surface).set("uTint", this.tint);
    gl.bindVertexArray(this.mesh.layout);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (const texture of target.textures) updateMipmaps(gl, texture);

    // Read a small copy of the heights back.
    const heights = new Uint8Array(HEIGHTS * HEIGHTS * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.reader);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.textures[1]!.handle, Math.log2(size / HEIGHTS),
    );
    gl.readPixels(0, 0, HEIGHTS, HEIGHTS, gl.RGBA, gl.UNSIGNED_BYTE, heights);
    return { target, heights, lastUsed: 0 };
  }
}

function createGrid(gl: WebGL2RenderingContext, steps: number) {
  const points: number[] = [], indices: number[] = [];
  for (let y = 0; y <= steps; y++) for (let x = 0; x <= steps; x++) {
    points.push(x / steps, y / steps);
    if (x === steps || y === steps) continue;
    const a = y * (steps + 1) + x, b = a + steps + 1;
    indices.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const layout = gl.createVertexArray();
  gl.bindVertexArray(layout);
  createBuffer(gl, gl.ARRAY_BUFFER, new Float32Array(points));
  createBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices));
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return { layout, count: indices.length };
}
