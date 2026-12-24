import type { Mat4, Vec3 } from "../core/matrix.ts";
import { add, mix, normalize } from "../core/matrix.ts";
import type { ModelPack } from "../core/model-pack.ts";
import type { GroundGrid, GroundSurface, Placement } from "../core/place.ts";
import { UNITS_PER_METRE } from "../core/units.ts";
import { type Actor, FigureField, type FigureSource } from "./figure-field.ts";
import { type Footprint, Footprints } from "./footprints.ts";
import { GraphicsUnavailableError, Target, type Texture, createTexture, updateMipmaps } from "./gl.ts";
import { Ground } from "./ground.ts";
import type { Camera, Detail, LampKind, Look } from "./look.ts";
import { PartField } from "./part-field.ts";
import { PieceField } from "./piece-field.ts";
import { FIRE_KINDS, type Programs, createPrograms } from "./shaders.ts";
import { type View, createSunView, createView } from "./view.ts";

const GLOW_LEVELS = 5;

export interface Place {
  readonly grid: GroundGrid;
  readonly surfaces: Readonly<Record<string, GroundSurface>>;
  readonly placements: readonly Placement[];
  readonly lamps: Readonly<Record<string, LampKind>>;
  readonly look: Look;
  readonly figures: Readonly<Record<string, FigureSource>>;
}

/** What moves in the place. The app decides it anew for each frame. */
export interface Moment {
  readonly actors: readonly Actor[];
  readonly footprints: readonly Footprint[];
}

export interface FrameReport {
  readonly drawCalls: number;
  readonly width: number;
  readonly height: number;
}

interface Lamp extends LampKind {
  readonly at: Vec3;
  readonly phase: number;
}

interface Targets {
  /** Colour and roughness, normals, glow and reflection, depth. */
  readonly surfaces: Target;
  readonly contact: Target;
  readonly contactBlur: Target;
  readonly light: Target;
  readonly graded: Target;
  readonly glowDown: readonly Target[];
  readonly glowUp: readonly Target[];
}

/** Draws one place. Surfaces are drawn first, then lit all at once, so many lamps cost little. */
export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly detail: Detail;
  private readonly programs: Programs;
  private readonly noise: Texture;
  private readonly shadowMap: Target;
  private readonly empty: WebGLVertexArrayObject;
  private readonly parts: PartField;
  private readonly pieces: PieceField;
  private readonly figures: FigureField;
  private readonly ground: Ground;
  private readonly footprints: Footprints;
  private readonly lamps: readonly Lamp[];
  private readonly look: Look;
  private targets: Targets | undefined;

  constructor(canvas: HTMLCanvasElement, pack: ModelPack, place: Place, detail: Detail) {
    const gl = canvas.getContext("webgl2", {
      alpha: false, antialias: false, depth: false, powerPreference: "high-performance",
    });
    if (!gl) throw new GraphicsUnavailableError("WebGL 2 is not available");
    // Lets the graphics card draw light that is brighter than white. Without it, creating the targets fails.
    gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float");
    this.canvas = canvas;
    this.gl = gl;
    this.detail = detail;
    this.look = place.look;
    this.empty = gl.createVertexArray();
    this.programs = createPrograms(gl, detail, pack.palette.length);
    this.noise = this.createNoise();
    this.shadowMap = this.createShadowMap(detail.shadowSize);
    this.ground = new Ground(gl, this.programs, this.noise, place.grid, place.surfaces, place.look.snowCover, detail);
    this.footprints = new Footprints(gl, this.programs, this.noise, detail.footprintSize);
    this.parts = new PartField(gl);
    this.pieces = new PieceField(gl, pack);
    this.figures = new FigureField(gl, place.figures);
    this.lamps = this.placeModels(pack, place);
  }

  /** The name of the graphics card, as far as the browser tells. */
  get card(): string {
    const { gl } = this, info = gl.getExtension("WEBGL_debug_renderer_info");
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }

  /** Waits until the graphics card has drawn everything so far. This is slow, so use it only to measure. */
  finish(): void {
    // Browsers may ignore `gl.finish`, but they have to finish drawing before they can read a pixel.
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
    this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /** Gives the memory of the graphics card back at once. Nothing can be drawn afterwards. */
  release(): void {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  private placeModels(pack: ModelPack, { placements, lamps }: Place): Lamp[] {
    const placed: Lamp[] = [];
    for (const { model: name, at, turn } of placements) {
      const model = pack.models[name];
      if (!model) throw new Error(`There is no model called "${name}"`);
      // Buildings stand on their own base. Things made of pieces rest on the paving or snow.
      const rests = !model.footprint && model.pieces.length > 0;
      const height = rests ? Math.max(0, this.ground.heightAt(at[0], at[1]) - 0.05) : 0;
      const position: Vec3 = [at[0], at[1], height];
      this.parts.add(model, position, turn);
      this.pieces.add(model, position, turn);
      const c = Math.cos(turn), s = Math.sin(turn);
      for (const light of model.lights) {
        const kind = lamps[light.kind];
        if (!kind) throw new Error(`There is no kind of lamp called "${light.kind}"`);
        const [x, y, z] = light.at;
        const lampAt = add(position, [x * c - y * s, x * s + y * c, z], 1 / UNITS_PER_METRE);
        placed.push({ ...kind, at: lampAt, phase: placed.length * 2.4 });
      }
    }
    this.parts.finish();
    return placed;
  }

  /** Draws one frame. `time` is in seconds, and `width` and `height` are in pixels. */
  draw(camera: Camera, { actors, footprints }: Moment, time: number, width: number, height: number): FrameReport {
    const { canvas, gl, look, programs } = this;
    if (canvas.width !== width || canvas.height !== height || !this.targets) {
      canvas.width = width;
      canvas.height = height;
      this.resize(width, height);
    }
    const targets = this.targets!;
    const view = createView(camera, width / height);
    const lamps = this.nearestLamps(camera.target, time);
    const tiles = this.ground.prepare(view);
    const { velocity } = look.snowfall;
    const wind: Vec3 = [velocity[0] * look.wind, velocity[1] * look.wind, 0];
    this.figures.prepare(actors, time, wind, (x, y) => this.ground.heightAt(x, y));

    let drawCalls = this.footprints.prepare(footprints, camera.target);

    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    const half = camera.distance * 0.725;
    const sunView = createSunView(look.sun.direction, add(camera.target, [-1.5, -1.5, 0]), half, this.shadowMap.width);
    drawCalls += this.drawShadows(sunView, time);

    targets.surfaces.bind();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawCalls += this.drawSolids(view.matrix, view.eye, time, false);
    programs.ground.use().set("uView", view.matrix)
      .texture("uFootprints", this.footprints.map.handle).set("uFootprintArea", this.footprints.place);
    drawCalls += this.ground.draw(programs.ground, tiles);

    gl.disable(gl.DEPTH_TEST);
    drawCalls += this.drawLight(targets, view, sunView, half, camera, lamps, time);
    drawCalls += this.drawAir(targets, view, camera, lamps, time);
    drawCalls += this.finishPicture(targets, time);
    return { drawCalls, width, height };
  }

  private drawShadows(sunView: Mat4, time: number): number {
    const { gl } = this;
    this.shadowMap.bind();
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.6, 3); // keeps surfaces from shadowing themselves
    const calls = this.drawSolids(sunView, [0, 0, 0], time, true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    return calls;
  }

  private drawSolids(matrix: Mat4, eye: Vec3, time: number, forShadows: boolean): number {
    const { programs, look } = this;
    const parts = (forShadows ? programs.partShadows : programs.parts).use();
    parts.set("uView", matrix).set("uEye", eye).set("uTime", time).set("uWind", look.wind);
    parts.texture("uNoise", this.noise.handle);
    let calls = this.parts.draw(parts, matrix);
    const pieces = (forShadows ? programs.pieceShadows : programs.pieces).use();
    pieces.set("uView", matrix).set("uEye", eye).texture("uNoise", this.noise.handle);
    calls += this.pieces.draw(pieces, matrix, forShadows);
    const figures = (forShadows ? programs.figureShadows : programs.figures).use().set("uView", matrix);
    calls += this.figures.draw(figures, matrix);
    return calls;
  }

  private drawLight(
    targets: Targets, view: View, sunView: Mat4, sunHalf: number, camera: Camera, lamps: LampFrame, time: number,
  ): number {
    const { programs, look } = this;
    const [colours, normals, lightInfo, depth] = targets.surfaces.textures as [Texture, Texture, Texture, Texture];
    targets.contact.bind();
    programs.contact.use().texture("uDepth", depth.handle).texture("uNormals", normals.handle)
      .set("uInverseView", view.inverse).set("uScale", view.scale).set("uEye", view.eye);
    this.fillPicture();
    targets.contactBlur.bind();
    programs.contactBlur.use().texture("uSource", targets.contact.textures[0]!.handle).texture("uDepth", depth.handle)
      .set("uPixel", [1 / targets.contact.width, 1 / targets.contact.height]);
    this.fillPicture();

    targets.light.bind();
    programs.light.use()
      .texture("uNoise", this.noise.handle)
      .texture("uColours", colours.handle).texture("uNormals", normals.handle).texture("uLightInfo", lightInfo.handle)
      .texture("uDepth", depth.handle).texture("uContact", targets.contactBlur.textures[0]!.handle)
      .texture("uShadowMap", this.shadowMap.textures[0]!.handle)
      .set("uInverseView", view.inverse).set("uView", view.matrix).set("uSunView", sunView).set("uEye", view.eye)
      .set("uSunDirection", normalize(look.sun.direction)).set("uSunColour", look.sun.colour)
      .set("uSkyColour", look.skyColour).set("uGroundColour", look.groundColour).set("uFogColour", look.fog.colour)
      .set("uFog", [look.fog.start * camera.distance, look.fog.density, look.fog.mist])
      .set("uTime", time).set("uShadowBlur", 0.045 / sunHalf)
      .set("uLampCount", lamps.count).set("uLampPlace", lamps.places).set("uLampColour", lamps.colours);
    this.fillPicture();
    return 3;
  }

  /** Halos, fires and falling snow, drawn over the lit picture. */
  private drawAir(targets: Targets, view: View, camera: Camera, lamps: LampFrame, time: number): number {
    const { gl, programs, look } = this;
    const depth = targets.surfaces.textures[3]!.handle;
    let calls = 0;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.empty);
    if (lamps.halos > 0) {
      programs.halo.use().texture("uDepth", depth)
        .set("uView", view.matrix).set("uInverseView", view.inverse).set("uEye", view.eye)
        .set("uRight", view.right).set("uUp", view.up)
        .set("uPlace", lamps.haloPlaces).set("uColour", lamps.haloColours);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lamps.halos);
      calls++;
    }
    const { flakes, velocity } = look.snowfall;
    const airColour = mix(look.skyColour, look.sun.colour, 0.25);
    if (lamps.fires > 0) {
      programs.fire.use().texture("uDepth", depth).texture("uNoise", this.noise.handle)
        .set("uView", view.matrix).set("uInverseView", view.inverse).set("uEye", view.eye)
        .set("uRight", view.right).set("uUp", view.up).set("uWind", velocity).set("uTime", time)
        .set("uFire", lamps.firePlaces).set("uColour", airColour.map((value) => value * 0.45));
      FIRE_KINDS.forEach(([, perFire], kind) => {
        programs.fire.set("uKind", kind).set("uPerFire", perFire);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lamps.fires * perFire);
        calls++;
      });
    }
    if (flakes > 0) {
      const colour = airColour.map((value) => value * 1.5);
      programs.snowfall.use().texture("uDepth", depth)
        .set("uView", view.matrix).set("uInverseView", view.inverse).set("uEye", view.eye)
        .set("uTarget", camera.target).set("uRight", view.right).set("uUp", view.up)
        .set("uWind", velocity).set("uTime", time).set("uColour", colour);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, flakes);
      calls++;
    }
    gl.disable(gl.BLEND);
    return calls;
  }

  /** Lets bright places glow, sets the mood of the colours, and smooths the edges. */
  private finishPicture(targets: Targets, time: number): number {
    const { gl, programs, look } = this;
    let source = targets.light;
    targets.glowDown.forEach((target, level) => {
      target.bind();
      programs.glowDown.use().texture("uSource", source.textures[0]!.handle)
        .set("uPixel", [0.75 / source.width, 0.75 / source.height]).set("uThreshold", level === 0 ? 1.15 : 0);
      this.fillPicture();
      source = target;
    });
    for (let level = GLOW_LEVELS - 2; level >= 0; level--) {
      const target = targets.glowUp[level]!;
      target.bind();
      programs.glowUp.use().texture("uSource", source.textures[0]!.handle)
        .texture("uSharper", targets.glowDown[level]!.textures[0]!.handle)
        .set("uPixel", [1 / source.width, 1 / source.height]);
      this.fillPicture();
      source = target;
    }
    targets.graded.bind();
    programs.grade.use()
      .texture("uNoise", this.noise.handle)
      .texture("uSource", targets.light.textures[0]!.handle).texture("uGlow", source.textures[0]!.handle)
      .set("uExposure", look.exposure).set("uSaturation", look.saturation).set("uTime", time)
      .set("uShadowTint", look.shadowTint).set("uHighlightTint", look.highlightTint);
    this.fillPicture();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, targets.graded.width, targets.graded.height);
    programs.smoothEdges.use().texture("uSource", targets.graded.textures[0]!.handle)
      .set("uPixel", [1 / targets.graded.width, 1 / targets.graded.height]);
    this.fillPicture();
    return GLOW_LEVELS + (GLOW_LEVELS - 1) + 2;
  }

  /** The lamps closest to what the camera looks at, up to the number that the shader can hold. */
  private nearestLamps(target: Vec3, time: number): LampFrame {
    const away = ({ at }: Lamp) => (at[0] - target[0]) ** 2 + (at[1] - target[1]) ** 2;
    const nearest = [...this.lamps].sort((a, b) => away(a) - away(b)).slice(0, this.detail.lamps);
    const most = this.detail.lamps;
    const frame = {
      count: nearest.length, halos: 0, fires: 0,
      places: new Float32Array(most * 4), colours: new Float32Array(most * 4),
      haloPlaces: new Float32Array(most * 4), haloColours: new Float32Array(most * 3),
      firePlaces: new Float32Array(most * 4),
    };
    nearest.forEach(({ at, reach, colour, strength, flicker, phase, castsShadow, halo, flames }, i) => {
      const waver = 0.5 + 0.5 * Math.sin(time * 11 + phase * 7) * Math.sin(time * 6.3 + phase);
      const brightness = 1 - flicker * waver;
      // A fire shines from the middle of its flames.
      frame.places.set([at[0], at[1], at[2] + flames, reach], i * 4);
      frame.colours.set([...colour.map((value) => value * strength * brightness), castsShadow ? 1 : 0], i * 4);
      if (flames > 0) frame.firePlaces.set([...at, flames], frame.fires++ * 4);
      if (halo === 0) return;
      frame.haloPlaces.set([...at, halo], frame.halos * 4);
      frame.haloColours.set(colour.map((value) => value * 0.7 * brightness), frame.halos * 3);
      frame.halos++;
    });
    return frame;
  }

  private fillPicture(): void {
    this.gl.bindVertexArray(this.empty);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  private createNoise(): Texture {
    const texture = createTexture(this.gl, 512, 512, "colour", { repeat: true, mipmaps: true });
    new Target(this.gl, [texture]).bind();
    this.programs.noise.use();
    this.fillPicture();
    updateMipmaps(this.gl, texture);
    return texture;
  }

  private createShadowMap(size: number): Target {
    const { gl } = this;
    const depth = createTexture(gl, size, size, "depth");
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    return new Target(gl, [], depth);
  }

  private resize(width: number, height: number): void {
    const { gl } = this;
    if (this.targets) for (const target of Object.values(this.targets).flat()) (target as Target).dispose();
    const single = (w: number, h: number, format: "colour" | "light") =>
      new Target(gl, [createTexture(gl, Math.max(2, w), Math.max(2, h), format)]);
    const glow = (count: number) =>
      Array.from({ length: count }, (_, level) => single(width >> (level + 1), height >> (level + 1), "light"));
    this.targets = {
      surfaces: new Target(
        gl,
        [
          createTexture(gl, width, height, "colour"),
          createTexture(gl, width, height, "normal"),
          createTexture(gl, width, height, "colour"),
        ],
        createTexture(gl, width, height, "depth", { nearest: true }),
      ),
      contact: single(width >> 1, height >> 1, "colour"),
      contactBlur: single(width >> 1, height >> 1, "colour"),
      light: single(width, height, "light"),
      graded: single(width, height, "colour"),
      glowDown: glow(GLOW_LEVELS),
      glowUp: glow(GLOW_LEVELS - 1),
    };
  }
}

interface LampFrame {
  readonly count: number;
  readonly halos: number;
  readonly fires: number;
  readonly places: Float32Array;
  readonly colours: Float32Array;
  readonly haloPlaces: Float32Array;
  readonly haloColours: Float32Array;
  readonly firePlaces: Float32Array;
}
