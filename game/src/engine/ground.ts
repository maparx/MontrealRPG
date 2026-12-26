import { clamp } from "../core/numbers.ts";
import type { GroundGrid, GroundSurface } from "../core/place.ts";
import { CELL, UNITS_PER_METRE } from "../core/units.ts";
import { type Program, Target, type Texture, createBuffer, createTexture, updateMipmaps } from "./gl.ts";
import { TILE, type TilePlace, planTiles } from "./ground-tiles.ts";
import type { Detail } from "./look.ts";
import { GROUND_PATTERNS, HARD_EDGE, MAX_SURFACES, PAVEMENT, type Programs } from "./shaders.ts";
import type { View } from "./view.ts";

const MARGIN = 16; // Extra pixels around each tile, so neighbours blend without a seam.
const SPARE = 4; // Tiles kept free for things that stand outside the view.
const HEIGHTS = 64; // Heights kept per side of a tile, for placing things on the ground.

interface Tile {
  readonly target: Target;
  /** The graphics card delivers these a few frames after painting. */
  readonly heights: Uint8Array;
  delivery: { readonly buffer: WebGLBuffer; readonly ready: WebGLSync } | undefined;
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
  private painted = 0;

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
   * Makes sure that the tiles in view are painted. A tile takes long to paint, so in a frame with nothing else to
   * paint, one tile that may soon come into view gets its turn. When the tiles do not all fit in memory, the ones
   * farthest from the camera are left out, where haze hides the ground. This changes the drawing target, so call it
   * before the frame starts.
   */
  prepare(view: View): readonly TilePlace[] {
    const { visible, soon } = planTiles(view, this.grid, this.capacity - SPARE), before = this.painted;
    for (const [x, y] of visible) this.tile(x, y);
    for (const [x, y] of soon) {
      if (this.painted > before && !this.tiles.has(`${x},${y}`)) continue;
      this.tile(x, y); // also keeps a painted tile from being thrown away
    }
    for (const tile of this.tiles.values()) {
      if (tile.delivery && this.gl.getSyncParameter(tile.delivery.ready, this.gl.SYNC_STATUS) === this.gl.SIGNALED) {
        this.receiveHeights(tile);
      }
    }
    return visible;
  }

  /** Returns the number of draw calls. */
  draw(program: Program, tiles: readonly TilePlace[]): number {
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
      const tile = this.tile(Math.floor(u), Math.floor(v)), { heights } = tile;
      this.receiveHeights(tile); // waits only when something stands on a tile that was painted just now
      const edge = MARGIN / this.size;
      const pixel = (share: number) =>
        clamp(Math.floor((edge + (share - Math.floor(share)) * (1 - 2 * edge)) * HEIGHTS), 0, HEIGHTS - 1);
      sum += ((heights[(pixel(v) * HEIGHTS + pixel(u)) * 4 + 2]! / 255) * 64 - 16) / UNITS_PER_METRE;
    }
    return sum / 5;
  }

  /** How many tiles were painted so far. */
  get paintedTiles(): number {
    return this.painted;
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
    this.receiveHeights(tile);
    this.tiles.delete(key);
    return tile.target;
  }

  private paint(x: number, y: number, oldTarget: Target | undefined): Tile {
    const { gl, size } = this;
    this.painted++;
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

    // Ask for a small copy of the heights. Waiting for it here would stop the game until the card has drawn everything.
    const heights = new Uint8Array(HEIGHTS * HEIGHTS * 4), buffer = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, heights.byteLength, gl.STREAM_READ);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.reader);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.textures[1]!.handle, Math.log2(size / HEIGHTS),
    );
    gl.readPixels(0, 0, HEIGHTS, HEIGHTS, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const ready = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
    gl.flush();
    return { target, heights, delivery: { buffer, ready }, lastUsed: 0 };
  }

  /** Takes over the heights of a tile, and waits for them if they are not there yet. */
  private receiveHeights(tile: Tile): void {
    if (!tile.delivery) return;
    const { gl } = this, { buffer, ready } = tile.delivery;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, tile.heights);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteBuffer(buffer);
    gl.deleteSync(ready);
    tile.delivery = undefined;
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
