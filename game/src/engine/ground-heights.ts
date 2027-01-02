import { clamp } from "../core/numbers.ts";
import { CELL, UNITS_PER_METRE } from "../core/units.ts";
import { Target, createTexture, updateMipmaps } from "./gl.ts";
import { TILE } from "./ground-tiles.ts";

const PAINTED = 256; // pixels per side of the picture that the heights come from
const HEIGHTS = 64; // heights kept per side of a tile

interface TileHeights {
  readonly bytes: Uint8Array;
  /** The graphics card delivers the heights a few frames after painting. */
  delivery: { readonly buffer: WebGLBuffer; readonly ready: WebGLSync } | undefined;
}

/** Remembers how high the paving and snow lie, for placing things on them. It paints small pictures of its own. */
export class GroundHeights {
  private readonly gl: WebGL2RenderingContext;
  private readonly paint: (area: readonly number[]) => void;
  private readonly target: Target;
  private readonly reader: WebGLFramebuffer;
  private readonly tiles = new Map<string, TileHeights>();

  /** `paint` paints an area of the ground, in ground squares, into the target in use. */
  constructor(gl: WebGL2RenderingContext, paint: (area: readonly number[]) => void) {
    this.gl = gl;
    this.paint = paint;
    this.target = new Target(gl, [
      createTexture(gl, PAINTED, PAINTED, "colour"), createTexture(gl, PAINTED, PAINTED, "colour", { mipmaps: true }),
    ]);
    this.reader = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.reader);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.target.textures[1]!.handle, Math.log2(PAINTED / HEIGHTS),
    );
  }

  /** Height above the land at a point, in metres. Waits for the graphics card if nobody asked for this part before. */
  heightAt(x: number, y: number): number {
    let sum = 0;
    // The middle and four points around it, so a joint between two stones does not matter.
    for (const [dx, dy] of [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]] as const) {
      const u = (x + dx) / CELL / TILE, v = (y + dy) / CELL / TILE;
      const column = Math.floor(u), row = Math.floor(v), { bytes } = this.receive(this.tile(column, row));
      const pixel = (share: number) => clamp(Math.floor(share * HEIGHTS), 0, HEIGHTS - 1);
      sum += ((bytes[(pixel(v - row) * HEIGHTS + pixel(u - column)) * 4 + 2]! / 255) * 64 - 16) / UNITS_PER_METRE;
    }
    return sum / 5;
  }

  /**
   * Asks for the heights around these points, for at most `most` new tiles at a time. Returns whether all of them are
   * there. This changes the drawing target.
   */
  request(points: readonly (readonly [number, number])[], most: number): boolean {
    const places = new Map<string, readonly [number, number]>();
    for (const [x, y] of points) for (const dx of [-0.2, 0.2]) for (const dy of [-0.2, 0.2]) {
      const place = [Math.floor((x + dx) / CELL / TILE), Math.floor((y + dy) / CELL / TILE)] as const;
      places.set(String(place), place);
    }
    let left = most, complete = true;
    for (const [key, [column, row]] of places) {
      if (!this.tiles.has(key)) {
        complete = false;
        if (left-- > 0) this.tile(column, row);
      } else complete = this.hasArrived(this.tiles.get(key)!) && complete;
    }
    return complete;
  }

  /** Paints this tile anew when somebody needs it. */
  forget(key: string): void {
    const delivery = this.tiles.get(key)?.delivery;
    if (delivery) {
      this.gl.deleteBuffer(delivery.buffer);
      this.gl.deleteSync(delivery.ready);
    }
    this.tiles.delete(key);
  }

  /** Gives the memory of the graphics card back. */
  dispose(): void {
    for (const key of [...this.tiles.keys()]) this.forget(key);
    this.gl.deleteFramebuffer(this.reader);
    this.target.dispose();
  }

  private tile(column: number, row: number): TileHeights {
    const key = `${column},${row}`;
    let tile = this.tiles.get(key);
    if (!tile) this.tiles.set(key, (tile = this.create(column, row)));
    return tile;
  }

  private create(column: number, row: number): TileHeights {
    const { gl } = this, bytes = new Uint8Array(HEIGHTS * HEIGHTS * 4), buffer = gl.createBuffer();
    this.target.bind();
    this.paint([column * TILE, row * TILE, TILE, TILE]);
    updateMipmaps(gl, this.target.textures[1]!);
    // Waiting for the answer here would stop the game until the card has drawn everything.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.reader);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes.byteLength, gl.STREAM_READ);
    gl.readPixels(0, 0, HEIGHTS, HEIGHTS, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const ready = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
    gl.flush();
    return { bytes, delivery: { buffer, ready } };
  }

  private hasArrived({ delivery }: TileHeights): boolean {
    return !delivery || this.gl.getSyncParameter(delivery.ready, this.gl.SYNC_STATUS) === this.gl.SIGNALED;
  }

  /** Takes over the heights of a tile, and waits for them if they are not there yet. */
  private receive(tile: TileHeights): TileHeights {
    if (!tile.delivery) return tile;
    const { gl } = this, { buffer, ready } = tile.delivery;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, tile.bytes);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteBuffer(buffer);
    gl.deleteSync(ready);
    tile.delivery = undefined;
    return tile;
  }
}
