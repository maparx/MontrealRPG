import type { Vec3 } from "../core/matrix.ts";
import { type Program, type Texture, createTexture } from "./gl.ts";
import { LAMPS_PER_CELL, LIST_COLUMNS, LIST_ROWS, listLamps } from "./lamp-lists.ts";
import type { LampKind } from "./look.ts";
import { type View, isInView } from "./view.ts";

/** The most lamps that one picture can show. The ones farthest from the middle are left out. */
const MOST = 256;
/** Rows of the picture that hands the lamps to the shaders. */
export const LAMP_ROWS = { place: 0, colour: 1, haloPlace: 2, haloColour: 3, fire: 4 } as const;
const ROW_COUNT = Object.keys(LAMP_ROWS).length;

export interface Lamp extends LampKind {
  readonly at: Vec3;
  readonly phase: number;
}

/** Hands the lamps in view to the shaders, with a short list for each part of the picture, so that many cost little. */
export class LampField {
  private readonly gl: WebGL2RenderingContext;
  private readonly lamps: readonly Lamp[];
  private readonly numbers: Texture;
  private readonly lists: Texture;
  private readonly rows = new Float32Array(MOST * ROW_COUNT * 4);
  /** How many halos and fires are in view. */
  halos = 0;
  fires = 0;

  constructor(gl: WebGL2RenderingContext, lamps: readonly Lamp[]) {
    this.gl = gl;
    this.lamps = lamps;
    this.numbers = createTexture(gl, MOST, ROW_COUNT, "numbers", { nearest: true });
    this.lists = createTexture(gl, LAMPS_PER_CELL / 4, LIST_COLUMNS * LIST_ROWS, "numbers", { nearest: true });
  }

  /** Call it once per frame, before drawing. */
  prepare(view: View, target: Vec3, time: number): void {
    const away = ({ at }: Lamp) => (at[0] - target[0]) ** 2 + (at[1] - target[1]) ** 2;
    const seen = this.lamps.map((lamp) => ({ ...lamp, at: lightOf(lamp) }))
      .filter(({ at, reach }) => isInView(view.matrix, at, reach)).sort((a, b) => away(a) - away(b)).slice(0, MOST);
    const put = (row: number, column: number, numbers: readonly number[]) => this.rows.set(numbers, (row * MOST + column) * 4);
    this.halos = this.fires = 0;
    seen.forEach(({ at, reach, colour, strength, flicker, phase, castsShadow, halo, flames }, i) => {
      const waver = 0.5 + 0.5 * Math.sin(time * 11 + phase * 7) * Math.sin(time * 6.3 + phase);
      const brightness = 1 - flicker * waver, foot: Vec3 = [at[0], at[1], at[2] - flames];
      put(LAMP_ROWS.place, i, [...at, reach]);
      put(LAMP_ROWS.colour, i, [...colour.map((value) => value * strength * brightness), castsShadow ? 1 : 0]);
      if (flames > 0) put(LAMP_ROWS.fire, this.fires++, [...foot, flames]);
      if (halo === 0) return;
      put(LAMP_ROWS.haloPlace, this.halos, [...foot, halo]);
      put(LAMP_ROWS.haloColour, this.halos++, colour.map((value) => value * 0.7 * brightness));
    });
    this.fill(this.numbers, this.rows);
    this.fill(this.lists, listLamps(view.matrix, seen));
  }

  /** Gives a program in use what it needs to find the lamps. */
  use(program: Program): Program {
    return program.texture("uLamps", this.numbers.handle).texture("uLampLists", this.lists.handle);
  }

  private fill({ handle, width, height }: Texture, numbers: Float32Array<ArrayBuffer>): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, handle);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.FLOAT, numbers);
  }
}

/** A fire shines from the middle of its flames. */
function lightOf({ at: [x, y, z], flames }: Lamp): Vec3 {
  return [x, y, z + flames];
}
