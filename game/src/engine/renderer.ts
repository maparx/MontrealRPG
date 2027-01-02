import type { Mat4, Vec3 } from "../core/matrix.ts";
import { mix, normalize, project } from "../core/matrix.ts";
import type { ModelPack } from "../core/model-pack.ts";
import type { GroundGrid, GroundSurface, Placement, Water } from "../core/place.ts";
import { surfaceAt } from "../core/place.ts";
import { landAt } from "../core/terrain.ts";
import { type Actor, FigureField, type FigureSource } from "./figure-field.ts";
import { type Footprint, Footprints } from "./footprints.ts";
import { GraphicsUnavailableError, type Program, Target, type Texture, createTexture, updateMipmaps } from "./gl.ts";
import { Ground } from "./ground.ts";
import { widthOf } from "./ground-tiles.ts";
import { type Lamp, LampField } from "./lamp-field.ts";
import type { Camera, Detail, LampKind, Look } from "./look.ts";
import { Scenery } from "./scenery.ts";
import { FIRE_KINDS, HIT_LASTS, MAX_DRAINED, MAX_HITS, type Programs, SPARKS_PER_HIT, createPrograms } from "./shaders.ts";
import { type Ball, FARTHEST, type View, createSunView, createView, isInView, placeSunShadows } from "./view.ts";

const GLOW_LEVELS = 5;
const TALL = 6; // metres from the middle of a turned circle to the top and the bottom of what stands in it
const POST = 0.6; // metres around a lamp post that hold its light
const SEAM: Vec3 = [0.5, 0.62, 0.85];
const NO_DRAINED = new Array<number>(MAX_DRAINED * 4).fill(0);
const NO_CIRCLE = [0, 0, 0, 0] as const;
const HIDDEN = 0.01; // the share of a colour that haze has to let through for a thing to be drawn

export interface Place {
  readonly grid: GroundGrid;
  readonly surfaces: Readonly<Record<string, GroundSurface>>;
  readonly placements: readonly Placement[];
  readonly water: readonly Water[];
  readonly lamps: Readonly<Record<string, LampKind>>;
  readonly look: Look;
  readonly figures: Readonly<Record<string, FigureSource>>;
}

/** What moves in the place. The app decides it anew for each frame. */
export interface Moment {
  readonly actors: readonly Actor[];
  readonly footprints: readonly Footprint[];
  /** Hits that throw sparks. */
  readonly hits?: readonly Hit[];
  /** Opens a round view through everything in front of a place. Its size goes from 0 to 1. */
  readonly opening?: { readonly at: Vec3; readonly size: number };
  readonly change?: Change;
  readonly turned?: Turned;
  /** Lamps that do not burn now, by where they stand, and how dark they are, from 0 to 1. */
  readonly drained?: readonly { readonly at: readonly [number, number]; readonly share: number }[];
  /** Darkens the picture, from 0 to 1. */
  readonly dark?: number;
}

/** A round piece of the ground that shows another world. */
export interface Turned {
  readonly world: World;
  readonly at: readonly [number, number];
  /** Metres. */
  readonly radius: number;
  /** How far its seam has frayed, from 0 to 1. */
  readonly loose: number;
}

/** A place with everything that is loaded for it. */
export interface World {
  place: Place;
  readonly ground: Ground;
  readonly scenery: Scenery;
}

/** The picture before `enter` gives way to the place that is drawn now. */
export interface Change {
  /** How far it has come, from 0 to 1. */
  readonly share: number;
  /** Where the new picture starts to spread. Without it, the new picture fades in evenly. */
  readonly from?: Vec3;
}

export interface Hit {
  readonly at: Vec3;
  /** The direction of the blow. */
  readonly turn: number;
  /** Seconds since the hit. */
  readonly age: number;
  /** Any number. Hits with different seeds throw their sparks differently. */
  readonly seed: number;
}

export interface FrameReport {
  readonly drawCalls: number;
  readonly width: number;
  readonly height: number;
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

/** Metres ahead of the camera after which haze hides everything. */
function findReach({ fog }: Look, { distance }: Camera): number {
  return Math.min(fog.start * distance - Math.log(HIDDEN) / fog.density, FARTHEST);
}

/** Draws one place at a time, and can keep others ready. Surfaces are drawn first, then lit all at once, so many lamps cost little. */
export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly programs: Programs;
  private readonly noise: Texture;
  private readonly shadowMap: Target;
  private readonly empty: WebGLVertexArrayObject;
  private readonly figures: FigureField;
  private readonly footprints: Footprints;
  private readonly lamps: LampField;
  private readonly sight: number;
  private readonly pack: ModelPack;
  private readonly detail: Detail;
  private readonly litter: Texture;
  private world: World;
  /** The last picture before the place changed. */
  private before: Target | undefined;
  private mixed: Target | undefined;
  /** The part of this frame that shows another world, with a ball around what stands in it. */
  private circle: (Turned & { readonly ball: Ball; readonly hole: Ball }) | undefined;
  private drained: readonly number[] = [];
  private isWarm = false;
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
    this.sight = detail.sight;
    this.pack = pack;
    this.detail = detail;
    this.empty = gl.createVertexArray();
    this.programs = createPrograms(gl, detail, pack.palette.length);
    this.noise = this.createPattern(this.programs.noise);
    this.shadowMap = this.createShadowMap(detail.shadowSize);
    this.litter = this.createPattern(this.programs.litter);
    this.footprints = new Footprints(gl, this.programs, this.noise, detail.footprintSize);
    this.figures = new FigureField(gl, place.figures);
    this.lamps = new LampField(gl);
    this.world = this.createWorld(place);
  }

  private get place(): Place {
    return this.world.place;
  }

  private get look(): Look {
    return this.world.place.look;
  }

  private get ground(): Ground {
    return this.world.ground;
  }

  private get scenery(): Scenery {
    return this.world.scenery;
  }

  private createWorld(place: Place, other?: World): World {
    const { gl, programs, noise, litter, pack, detail } = this;
    const ground = new Ground(gl, programs, noise, litter, place.grid, place.surfaces, place.look.snowCover, detail);
    return { place, ground, scenery: new Scenery(gl, pack, place.placements, place.lamps, ground.heights, place.grid, other?.scenery) };
  }

  /** Keeps another place besides the one that is drawn. It uses the same models. `enter` and `getReady` take what this returns. */
  addWorld(place: Place): World {
    return this.createWorld(place, this.world);
  }

  /** Puts another model where the placement with this number stands, such as an open gate. Call it between frames. */
  swap({ scenery }: World, number: number, model: string): void {
    scenery.swap(number, model);
  }

  /** Forgets a place that is not drawn any more, and gives its memory back. */
  removeWorld(world: World): void {
    if (world === this.world) throw new Error("The place that is drawn cannot be removed");
    world.ground.dispose();
    world.scenery.dispose();
  }

  /** The place that is drawn now. */
  get current(): World {
    return this.world;
  }

  /**
   * Prepares a little of what another place needs for the picture that this camera sees. Returns whether all is ready.
   * Call it between frames.
   */
  getReady({ place: { look }, ground, scenery }: World, camera: Camera, aspect: number): boolean {
    const view = createView(camera, aspect), reach = findReach(look, camera);
    return ground.getReady(view, reach) && scenery.getReady(camera, view, Math.min(reach, this.sight));
  }

  /** Draws another place from now on. The last picture is kept, so that `change` can lead over from it. */
  enter(world: World): void {
    this.world = world;
    if (!this.targets) return;
    const { graded } = this.targets, spare = this.before ?? this.createPicture(graded.width, graded.height);
    this.mixed ??= this.createPicture(graded.width, graded.height);
    this.before = graded;
    this.targets = { ...this.targets, graded: spare };
  }

  private createPicture(width: number, height: number): Target {
    return new Target(this.gl, [createTexture(this.gl, width, height, "colour")], undefined, true);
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

  /** Shows a changed map, for the editor. It has the same size and kinds of ground as before. */
  change({ grid, placements }: Pick<Place, "grid" | "placements">): void {
    this.world.place = { ...this.place, grid, placements };
    this.ground.change(grid);
    this.scenery.change(placements);
  }

  /** Draws one frame. `time` is in seconds, and `width` and `height` are in pixels. */
  draw(camera: Camera, { actors, footprints, hits = [], opening, change, turned, drained = [], dark = 0 }: Moment, time: number, width: number, height: number): FrameReport {
    const { canvas, gl, look, programs } = this;
    if (canvas.width !== width || canvas.height !== height || !this.targets) {
      canvas.width = width;
      canvas.height = height;
      this.resize(width, height);
    }
    const targets = this.targets!;
    const view = createView(camera, width / height), reach = findReach(look, camera);
    this.scenery.prepare(camera, view, Math.min(reach, this.sight));
    turned?.world.scenery.prepare(camera, view, Math.min(reach, this.sight));
    const ball = turned && { centre: [...turned.at, landAt(turned.world.place.grid, ...turned.at)] as Vec3, radius: Math.hypot(Math.max(turned.radius, 0), TALL) };
    this.circle = turned && ball && { ...turned, ball, hole: { ...ball, isHole: true } };
    this.drained = drained.slice(0, MAX_DRAINED).flatMap(({ at, share }) => [...at, POST, share]);
    this.lamps.prepare(this.burningLamps(drained), view, camera.target, time);
    const tiles = this.ground.prepare(view, reach), otherTiles = turned?.world.ground.prepare(view, reach).filter(({ place: [x, y, level] }) => {
      const width = widthOf(level), [atX, atY] = turned.at, reaches = (at: number, from: number) => Math.max(from * width - at, at - (from + 1) * width, 0);
      return Math.hypot(reaches(atX, x), reaches(atY, y)) < turned.radius + 0.2;
    });
    const { velocity } = look.snowfall;
    const wind: Vec3 = [velocity[0] * look.wind, velocity[1] * look.wind, 0];
    this.figures.prepare(actors, time, wind, (x, y) => this.standingHeight(x, y));

    let drawCalls = this.footprints.prepare(footprints, camera.target);

    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    const { at, half } = placeSunShadows(view, camera);
    const sunView = createSunView(look.sun.direction, [...at, this.landUnder(camera)], half, this.shadowMap.width);
    drawCalls += this.drawShadows(sunView, view.eye, time);

    if (!this.isWarm) this.warmUp(targets, view, time);
    targets.surfaces.bind();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // Things often hide each other, and their surfaces take long to work out. So find what is in front first. The
    // depths lie a little too far away, because two shaders may round the same point differently.
    gl.colorMask(false, false, false, false);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1, 2);
    drawCalls += this.drawThings("depth", view.matrix, view.eye, time, opening);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);
    drawCalls += this.drawThings("colours", view.matrix, view.eye, time, opening);
    drawCalls += this.figures.draw(programs.figures.use().set("uView", view.matrix), view.matrix);
    const groundProgram = turned ? programs.turnedGround : programs.ground;
    groundProgram.use().set("uView", view.matrix).set("uTurned", this.cut(false))
      .texture("uFootprints", this.footprints.map.handle).set("uFootprintArea", this.footprints.place);
    drawCalls += this.ground.draw(groundProgram, tiles);
    if (turned && otherTiles) drawCalls += turned.world.ground.draw(groundProgram.set("uTurned", this.cut(true)), otherTiles);

    gl.disable(gl.DEPTH_TEST);
    drawCalls += this.drawLight(targets, view, sunView, half, camera, time);
    if (turned) drawCalls += this.drawSeam(targets, view, turned, time);
    drawCalls += this.drawSeeThrough(targets, view, sunView, half, camera, time);
    drawCalls += this.drawAir(targets, view, camera, hits, time);
    drawCalls += this.finishPicture(targets, view, time, dark, change);
    return { drawCalls, width, height };
  }

  /**
   * Graphics cards finish a shader when it first draws, which can stop the game for a quarter of a second. So use the
   * shaders for opened houses and for hits once before the first picture. Only one pixel is drawn, and then cleared.
   */
  private warmUp(targets: Targets, view: View, time: number): void {
    const { gl } = this, { matrix, eye } = view;
    this.isWarm = true;
    for (const program of Object.values(this.programs)) program.use();
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, 1, 1);
    targets.surfaces.bind();
    gl.colorMask(false, false, false, false);
    this.drawThings("depth", matrix, eye, time, { at: eye, size: 1 });
    gl.colorMask(true, true, true, true);
    this.drawThings("colours", matrix, eye, time, { at: eye, size: 1 });
    gl.disable(gl.DEPTH_TEST);
    targets.light.bind();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.drawHits(targets, view, [{ at: eye, age: 0, turn: 0, seed: 0 }]);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.SCISSOR_TEST);
  }

  /** The lamps of this world outside the circle and of the other one inside it, except those that were drained. */
  private burningLamps(drained: NonNullable<Moment["drained"]>): readonly Lamp[] {
    const { circle } = this;
    if (!circle && drained.length === 0) return this.scenery.lamps;
    const away = ({ at }: Lamp, [x, y]: readonly [number, number]) => Math.hypot(at[0] - x, at[1] - y);
    const isTurned = (lamp: Lamp) => circle !== undefined && away(lamp, circle.at) < circle.radius;
    const lamps = [...this.scenery.lamps.filter((lamp) => !isTurned(lamp)), ...(circle?.world.scenery.lamps.filter(isTurned) ?? [])];
    return lamps.flatMap((lamp) => {
      const left = 1 - (drained.find(({ at }) => away(lamp, at) < POST)?.share ?? 0);
      return left === 1 ? [lamp] : left <= 0 ? [] : [{ ...lamp, strength: lamp.strength * left, halo: lamp.halo * left }];
    });
  }

  /** What `turned.glsl` needs to draw only what lies inside the circle, or only what lies outside it. */
  private cut(inside: boolean): readonly number[] {
    return this.circle ? [...this.circle.at, this.circle.radius, inside ? 1 : -1] : NO_CIRCLE;
  }

  /** Runs `draw` only for the part of the picture that the circle covers. */
  private inCircle({ width, height }: Target, { matrix }: View, { ball: { centre: [x, y, z] }, radius }: NonNullable<Renderer["circle"]>, draw: () => void): void {
    const { gl } = this, size = radius + 1.4;
    const corners = [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => project(matrix, [x + a * size, y + b * size, z + c * TALL]))));
    const range = (axis: 0 | 1, pixels: number) => {
      const all = corners.map((corner) => (corner[axis] * 0.5 + 0.5) * pixels), low = Math.max(Math.floor(Math.min(...all)), 0);
      return [low, Math.max(Math.min(Math.ceil(Math.max(...all)), pixels) - low, 0)] as const;
    };
    const [left, wide] = range(0, width), [bottom, high] = range(1, height);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(left, bottom, wide, high);
    draw();
    gl.disable(gl.SCISSOR_TEST);
  }

  private drawSeam(targets: Targets, view: View, { loose }: Turned, time: number): number {
    const { gl, circle } = this;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.inCircle(targets.light, view, circle!, () => {
      this.programs.seam.use().texture("uNoise", this.noise.handle).texture("uDepth", targets.surfaces.textures[3]!.handle)
        .set("uInverseView", view.inverse).set("uTurned", this.cut(true)).set("uColour", SEAM).set("uLoose", loose).set("uTime", time);
      this.fillPicture();
    });
    gl.disable(gl.BLEND);
    return 1;
  }

  /** How high a body stands at a point: on the land, and on stones and snow or stairs. */
  private standingHeight(x: number, y: number): number {
    const { circle } = this, isTurned = circle && Math.hypot(x - circle.at[0], y - circle.at[1]) < circle.radius;
    const { place: { grid, surfaces }, ground } = isTurned ? circle.world : this.world, { lift } = surfaces[surfaceAt(grid, x, y)]!;
    return landAt(grid, x, y) + (lift ?? ground.heights.heightAt(x, y));
  }

  private landUnder({ target }: Camera): number {
    return landAt(this.place.grid, target[0], target[1]);
  }

  private drawShadows(sunView: Mat4, eye: Vec3, time: number): number {
    const { gl } = this;
    this.shadowMap.bind();
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.6, 3); // keeps surfaces from shadowing themselves
    const calls = this.drawThings("shadows", sunView, eye, time) +
      this.figures.draw(this.programs.figureShadows.use().set("uView", sunView), sunView, false);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    return calls;
  }

  /** Draws what stands in the place, except figures and glass. */
  private drawThings(step: "shadows" | "depth" | "colours", matrix: Mat4, eye: Vec3, time: number, opening?: Moment["opening"]): number {
    const { programs, look, circle, scenery, ground } = this, isOpen = opening !== undefined && opening.size > 0;
    const cut = isOpen ? [...opening.at, opening.size] : [0, 0, 0, 0];
    const drawSome = (cuts: boolean, { scenery, ground }: Pick<World, "scenery" | "ground">, turned: readonly number[], within?: Ball) => {
      const [partProgram, pieceProgram] = step === "colours"
        ? cuts ? [programs.openParts, programs.openPieces] : [programs.parts, programs.pieces]
        : cuts ? [programs.openPartDepth, programs.openPieceDepth] : [programs.partDepth, programs.pieceDepth];
      const parts = partProgram.use();
      parts.set("uView", matrix).set("uEye", eye).set("uTime", time).set("uWind", look.wind);
      parts.set("uOpening", cut).set("uTurned", turned).texture("uLand", ground.land.handle).texture("uNoise", this.noise.handle);
      const calls = scenery.parts.draw(parts, matrix, eye, step !== "depth", within);
      const pieces = pieceProgram.use();
      pieces.set("uView", matrix).set("uEye", eye).set("uOpening", cut).set("uTurned", turned).texture("uNoise", this.noise.handle);
      pieces.texture("uLand", ground.land.handle);
      return calls + scenery.pieces.draw(pieces, matrix, eye, step === "shadows", within);
    };
    const here = { scenery, ground };
    if (!circle) return drawSome(isOpen, here, NO_CIRCLE);
    // Only what stands near the circle needs the slower shaders that can skip pixels.
    return drawSome(isOpen, here, NO_CIRCLE, circle.hole) + drawSome(true, here, this.cut(false), circle.ball) +
      drawSome(true, circle.world, this.cut(true), circle.ball);
  }

  private drawLight(
    targets: Targets, view: View, sunView: Mat4, sunHalf: number, camera: Camera, time: number,
  ): number {
    const { programs } = this;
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
    const light = (program: Program, { place, ground }: World) => this.useLighting(program.use(), targets, view, sunView, sunHalf, camera, time, place.look)
      .set("uDrained", this.drained.length > 0 ? [...this.drained, ...new Array(MAX_DRAINED * 4 - this.drained.length).fill(0)] : NO_DRAINED)
      .texture("uColours", colours.handle).texture("uNormals", normals.handle).texture("uLightInfo", lightInfo.handle)
      .texture("uContact", targets.contactBlur.textures[0]!.handle)
      .texture("uLand", ground.land.handle).set("uLandHeight", this.landUnder(camera)).set("uView", view.matrix);
    const { circle } = this;
    light(circle ? programs.turnedLight : programs.light, this.world).set("uTurned", this.cut(false));
    this.fillPicture();
    if (!circle) return 3;
    this.inCircle(targets.light, view, circle, () => {
      light(programs.turnedLight, circle.world).set("uTurned", this.cut(true));
      this.fillPicture();
    });
    return 4;
  }

  /** Gives a program in use what `lighting.glsl` needs. */
  private useLighting(
    program: Program, targets: Targets, view: View, sunView: Mat4, sunHalf: number, camera: Camera, time: number, look = this.look,
  ): Program {
    return this.lamps.use(program)
      .texture("uNoise", this.noise.handle).texture("uDepth", targets.surfaces.textures[3]!.handle)
      .texture("uShadowMap", this.shadowMap.textures[0]!.handle)
      .set("uInverseView", view.inverse).set("uSunView", sunView).set("uEye", view.eye)
      .set("uSunDirection", normalize(this.look.sun.direction)).set("uSunColour", look.sun.colour)
      .set("uSkyColour", look.skyColour).set("uGroundColour", look.groundColour).set("uFogColour", look.fog.colour)
      .set("uFog", [look.fog.start * camera.distance, look.fog.density, look.fog.mist])
      .set("uTime", time).set("uShadowBlur", 0.045 / sunHalf);
  }

  /** Water, then glass, drawn over the lit picture. They do not show in each other. */
  private drawSeeThrough(
    targets: Targets, view: View, sunView: Mat4, sunHalf: number, camera: Camera, time: number,
  ): number {
    const { gl, programs: { water, glass } } = this;
    const sheets = this.place.water.filter(({ at, size, level }) =>
      isInView(view.matrix, [at[0] + size[0] / 2, at[1] + size[1] / 2, level], Math.hypot(...size) / 2));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (sheets.length > 0) {
      this.useLighting(water.use(), targets, view, sunView, sunHalf, camera, time).set("uView", view.matrix);
      gl.bindVertexArray(this.empty);
      for (const { at, size, level } of sheets) {
        water.set("uArea", [...at, ...size]).set("uLevel", level);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
    this.useLighting(glass.use(), targets, view, sunView, sunHalf, camera, time)
      .set("uView", view.matrix).set("uWind", 0).texture("uLand", this.ground.land.handle);
    let calls = sheets.length + this.scenery.glass.draw(glass.set("uTurned", this.cut(false)), view.matrix, view.eye);
    const { circle } = this;
    if (circle) calls += circle.world.scenery.glass.draw(glass.set("uTurned", this.cut(true)), view.matrix, view.eye, true, circle.ball);
    gl.disable(gl.BLEND);
    return calls;
  }

  /** Halos, fires and falling snow, drawn over the lit picture. */
  private drawAir(targets: Targets, view: View, camera: Camera, hits: readonly Hit[], time: number): number {
    const { gl, programs, look, lamps } = this;
    const depth = targets.surfaces.textures[3]!.handle;
    let calls = 0;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.empty);
    if (lamps.halos > 0) {
      lamps.use(programs.halo.use()).texture("uDepth", depth)
        .set("uView", view.matrix).set("uInverseView", view.inverse).set("uEye", view.eye)
        .set("uRight", view.right).set("uUp", view.up);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lamps.halos);
      calls++;
    }
    const { flakes, velocity, kind: falling } = look.snowfall;
    const airColour = mix(look.skyColour, look.sun.colour, 0.25);
    if (lamps.fires > 0) {
      lamps.use(programs.fire.use()).texture("uDepth", depth).texture("uNoise", this.noise.handle)
        .set("uView", view.matrix).set("uInverseView", view.inverse).set("uEye", view.eye)
        .set("uRight", view.right).set("uUp", view.up).set("uWind", velocity).set("uTime", time)
        .set("uColour", airColour.map((value) => value * 0.45));
      FIRE_KINDS.forEach(([, perFire], kind) => {
        programs.fire.set("uKind", kind).set("uPerFire", perFire);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lamps.fires * perFire);
        calls++;
      });
    }
    calls += this.drawHits(targets, view, hits);
    if (flakes > 0) {
      const grey = (airColour[0] + airColour[1] + airColour[2]) / 3;
      const colour = airColour.map((value) => (falling === "ash" ? (value + grey) * 0.36 : value * 1.5));
      programs.snowfall.use().texture("uDepth", depth)
        .set("uRain", falling === "rain" ? 1 : 0).set("uAsh", falling === "ash" ? 1 : 0)
        .set("uView", view.matrix).set("uInverseView", view.inverse).set("uEye", view.eye)
        .set("uTarget", camera.target).set("uLandHeight", this.landUnder(camera)).set("uRight", view.right).set("uUp", view.up)
        .set("uWind", velocity).set("uTime", time).set("uColour", colour);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, flakes);
      calls++;
    }
    gl.disable(gl.BLEND);
    return calls;
  }

  /** The sparks of strikes that just hit. */
  private drawHits(targets: Targets, view: View, hits: readonly Hit[]): number {
    const { gl, programs } = this, sparking = hits.filter(({ age }) => age < HIT_LASTS).slice(-MAX_HITS);
    if (sparking.length === 0) return 0;
    programs.hitSparks.use().texture("uDepth", targets.surfaces.textures[3]!.handle)
      .set("uView", view.matrix).set("uInverseView", view.inverse).set("uEye", view.eye)
      .set("uKind", FIRE_KINDS.findIndex(([kind]) => kind === "spark"))
      .set("uHit", sparking.flatMap(({ at, age }) => [...at, age]))
      .set("uAway", sparking.flatMap(({ turn, seed }) => [turn, seed]));
    gl.bindVertexArray(this.empty);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sparking.length * SPARKS_PER_HIT);
    return 1;
  }

  /** Lets bright places glow, sets the mood of the colours, and smooths the edges. */
  private finishPicture(targets: Targets, view: View, time: number, dark: number, change?: Change): number {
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
    const grade = (program: Program, look: Look) => program.use()
      .texture("uNoise", this.noise.handle)
      .texture("uSource", targets.light.textures[0]!.handle).texture("uGlow", source.textures[0]!.handle)
      .set("uExposure", look.exposure * (1 - dark) ** 2).set("uSaturation", look.saturation).set("uTime", time)
      .set("uShadowTint", look.shadowTint).set("uHighlightTint", look.highlightTint);
    const { circle } = this;
    const gradeTurned = (look: Look, inside: boolean) => grade(programs.turnedGrade, look).texture("uDepth", targets.surfaces.textures[3]!.handle)
      .set("uInverseView", view.inverse).set("uTurned", this.cut(inside));
    if (circle) gradeTurned(look, false);
    else grade(programs.grade, look);
    this.fillPicture();
    if (circle) this.inCircle(targets.graded, view, circle, () => {
      gradeTurned(circle.world.place.look, true);
      this.fillPicture();
    });
    const picture = change && this.before ? this.leadOver(targets, this.before, view, change) : targets.graded;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, targets.graded.width, targets.graded.height);
    programs.smoothEdges.use().texture("uSource", picture.textures[0]!.handle)
      .set("uPixel", [1 / targets.graded.width, 1 / targets.graded.height]);
    this.fillPicture();
    return GLOW_LEVELS + (GLOW_LEVELS - 1) + (picture === targets.graded ? 2 : 3) + (circle ? 1 : 0);
  }

  /** Mixes the last picture of the place before with the one of this place. */
  private leadOver({ graded }: Targets, before: Target, { matrix }: View, { share, from }: Change): Target {
    const { look, programs } = this, mixed = this.mixed!, { colour } = look.sun, strongest = Math.max(...colour);
    const [x, y] = from ? project(matrix, from) : [0, 0];
    mixed.bind();
    programs.crossing.use().texture("uBefore", before.textures[0]!.handle).texture("uAfter", graded.textures[0]!.handle)
      .texture("uNoise", this.noise.handle).set("uShare", share).set("uAspect", graded.width / graded.height)
      .set("uFrom", [x * 0.5 + 0.5, y * 0.5 + 0.5]).set("uRim", colour.map((value) => value / strongest)).set("uSpreads", from ? 1 : 0);
    this.fillPicture();
    return mixed;
  }

  private fillPicture(): void {
    this.gl.bindVertexArray(this.empty);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  /** Draws a picture that repeats without a seam. */
  private createPattern(program: Program): Texture {
    const texture = createTexture(this.gl, 512, 512, "colour", { repeat: true, mipmaps: true });
    new Target(this.gl, [texture]).bind();
    program.use();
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
    this.before?.dispose();
    this.mixed?.dispose();
    this.before = this.mixed = undefined;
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
