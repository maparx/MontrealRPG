import type { GroundGrid, GroundSurface } from "../core/place.ts";
import { CELL } from "../core/units.ts";
import { type Program, Target, type Texture, createBuffer, createTexture, updateMipmaps } from "./gl.ts";
import { GroundHeights } from "./ground-heights.ts";
import { TILE, type TilePlace, type TiledLand, findChangedTiles, measureTiles, planTiles } from "./ground-tiles.ts";
import type { Detail } from "./look.ts";
import { GROUND_PATTERNS, HARD_EDGE, MAX_SURFACES, PAVEMENT, type Programs } from "./shaders.ts";
import type { View } from "./view.ts";

const MARGIN = 16; // Extra pixels around each tile, so neighbours blend without a seam.

interface Tile {
  readonly target: Target;
  lastUsed: number;
}

/** Paints the ground in tiles when they first come into view, and keeps the ones used last. */
export class Ground {
  private readonly gl: WebGL2RenderingContext;
  private readonly programs: Programs;
  private readonly noise: Texture;
  private grid: GroundGrid;
  private map: Texture;
  /** The height of the land, for `land.glsl`. */
  readonly land: Texture;
  private readonly tiled: TiledLand;
  private readonly size: number;
  private readonly tiles = new Map<string, Tile>();
  /** Targets of tiles that were thrown away. */
  private readonly spare: Target[] = [];
  private readonly mesh: { readonly layout: WebGLVertexArrayObject; readonly count: number };
  private readonly surface = new Float32Array(MAX_SURFACES * 4);
  private readonly tint = new Float32Array(MAX_SURFACES * 4);
  private readonly snowCover: number;
  private readonly capacity: number;
  readonly heights: GroundHeights;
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
    this.map = createMap(gl, grid);
    this.land = createTexture(gl, grid.width + 1, grid.depth + 1, "height", { data: grid.heights, nearest: true });
    this.tiled = measureTiles(grid);
    this.mesh = createGrid(gl, detail.groundSteps);
    this.heights = new GroundHeights(gl, (area) => this.paintArea(area));
  }

  /**
   * Makes sure that the tiles in view are painted. A tile takes long to paint, so in a frame with nothing else to
   * paint, one tile that may soon come into view gets its turn. When the tiles do not all fit in memory, the ones
   * farthest from the camera are left out, where haze hides the ground. This changes the drawing target, so call it
   * before the frame starts.
   */
  prepare(view: View): readonly TilePlace[] {
    const { visible, soon } = planTiles(view, this.tiled, this.capacity), before = this.painted;
    for (const [x, y] of visible) this.tile(x, y);
    for (const [x, y] of soon) {
      if (this.painted > before && !this.tiles.has(`${x},${y}`)) continue;
      this.tile(x, y); // also keeps a painted tile from being thrown away
    }
    return visible;
  }

  /** Takes over a changed map of the same size and with the same surfaces, and paints the changed parts anew. */
  change(grid: GroundGrid): void {
    const { grid: before } = this;
    if (grid.width !== before.width || grid.depth !== before.depth || String(grid.surfaces) !== String(before.surfaces)) {
      throw new RangeError("Only a map of the same size and with the same surfaces can take the place of another");
    }
    this.grid = grid;
    this.gl.deleteTexture(this.map.handle);
    this.map = createMap(this.gl, grid);
    for (const key of findChangedTiles(before, grid)) {
      const tile = this.tiles.get(key);
      if (tile) this.spare.push(tile.target);
      this.tiles.delete(key);
      this.heights.forget(key);
    }
  }

  /** Returns the number of draw calls. */
  draw(program: Program, tiles: readonly TilePlace[]): number {
    const { gl } = this;
    const edge = MARGIN / this.size;
    program.texture("uNoise", this.noise.handle).texture("uLand", this.land.handle).set("uPainted", [edge, edge, 1 - 2 * edge, 1 - 2 * edge]);
    gl.bindVertexArray(this.mesh.layout);
    for (const [x, y] of tiles) {
      const [colour, shape] = this.tile(x, y).target.textures as [Texture, Texture];
      program.texture("uColourMap", colour.handle).texture("uShapeMap", shape.handle);
      program.set("uArea", [x * TILE * CELL, y * TILE * CELL, TILE * CELL, TILE * CELL]);
      gl.drawElements(gl.TRIANGLES, this.mesh.count, gl.UNSIGNED_SHORT, 0);
    }
    return tiles.length;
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
    if (this.spare.length > 0) return this.spare.pop();
    if (this.tiles.size < this.capacity) return undefined;
    const [key, tile] = [...this.tiles].reduce((a, b) => (a[1].lastUsed < b[1].lastUsed ? a : b));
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
    this.paintArea([x * TILE - margin, y * TILE - margin, TILE + 2 * margin, TILE + 2 * margin]);
    for (const texture of target.textures) updateMipmaps(gl, texture);
    return { target, lastUsed: 0 };
  }

  /** Paints a part of the ground into the target in use. The area holds a corner and a size, in ground squares. */
  private paintArea(area: readonly number[]): void {
    const { gl } = this;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    this.programs.groundPaint.use()
      .texture("uNoise", this.noise.handle).texture("uMap", this.map.handle).set("uArea", area)
      .set("uMapSize", [this.grid.width, this.grid.depth])
      .set("uSnow", this.snowCover).set("uOutside", this.grid.outside)
      .set("uSurface", this.surface).set("uTint", this.tint);
    gl.bindVertexArray(this.mesh.layout);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

/** What each ground square is made of, and whether a building stands on it. */
function createMap(gl: WebGL2RenderingContext, { width, depth, surface, blocked }: GroundGrid): Texture {
  const pixels = new Uint8Array(width * depth * 4);
  surface.forEach((value, i) => pixels.set([value, blocked[i]!, 0, 255], i * 4));
  return createTexture(gl, width, depth, "colour", { data: pixels, nearest: true });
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
