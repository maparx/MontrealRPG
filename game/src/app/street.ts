import fightNumbers from "../../content/balance/fight.json";
import surfaces from "../../content/ground/surfaces.json";
import lamps from "../../content/looks/lamps.json";
import winterDay from "../../content/looks/winter-day.json";
import winterMorning from "../../content/looks/winter-morning.json";
import figures from "../../content/models/figures.json";
import obstacleSizes from "../../content/models/obstacles.json";
import montrealStreet from "../../content/places/montreal-street.json";
import streetCorner from "../../content/places/street-corner.json";
import { clipLength } from "../core/animation.ts";
import { type Picture, decodeFigure } from "../core/figure.ts";
import { type ModelPack, decodePack } from "../core/model-pack.ts";
import { type PlaceFile, blockWildLand, readGround } from "../core/place.ts";
import { type Building, createSight } from "../core/sight.ts";
import { scatter } from "../core/scatter.ts";
import type { Vec3 } from "../core/matrix.ts";
import { landAt } from "../core/terrain.ts";
import { CELL, UNITS_PER_METRE } from "../core/units.ts";
import type { FigureSource } from "../engine/figure-field.ts";
import type { Camera, Detail } from "../engine/look.ts";
import { type FrameReport, type Place, Renderer } from "../engine/renderer.ts";
import type { SteadySound } from "../engine/sound-player.ts";
import type { FightNumbers } from "../rules/fight.ts";
import type { Obstacles, Spot } from "../rules/obstacles.ts";
import type { Look } from "./animate.ts";
import { type FightPlace, Game } from "./game.ts";
import { type Gait, type StandIn, moveStandIn, standInFootprints } from "./stand-in.ts";

export const CAMERA: Camera = {
  target: [14.5, 11.5, 0.625], distance: 23, pitch: 0.93, yaw: Math.PI / 4, fieldOfView: 0.5,
};

/** Every model and figure of the game. */
export interface Models {
  readonly pack: ModelPack;
  readonly figures: Readonly<Record<string, FigureSource>>;
}

async function load(name: string): Promise<Response> {
  const response = await fetch(`${import.meta.env.BASE_URL}models/${name}`);
  if (!response.ok) throw new Error(`${name} did not load: ${response.status}`);
  return response;
}

const loadBytes = async (name: string) => (await load(`${name}.bin`)).arrayBuffer();

/** Light and weather. A place names one of them. */
const LOOKS = { "winter-day": winterDay, "winter-morning": winterMorning } as const;

/** A map with the people who start on it. */
export interface PlayableFile extends PlaceFile {
  /** Without it, the place has the light of a winter day. */
  readonly look?: keyof typeof LOOKS;
  readonly hero: Start;
  readonly enemies?: { readonly figure: string; readonly at: readonly Spot[] };
  readonly standIns?: readonly StandIn[];
}

interface Start {
  readonly figure: string;
  readonly at: Spot;
  readonly turn: number;
}

const STREET_CORNER = streetCorner as unknown as PlayableFile;

/** A residential street with triplexes. */
export const MONTREAL_STREET = montrealStreet as unknown as PlayableFile;

/** 500 by 500 metres of streets, made by `src/tools/make-test-area.ts`. */
export async function loadTestArea(): Promise<PlayableFile> {
  const file = await (await load("test-area.json")).json() as PlaceFile;
  return { ...file, hero: { ...STREET_CORNER.hero, at: [203, 203] } };
}

async function loadFigure(name: string): Promise<FigureSource> {
  const figure = decodeFigure(await loadBytes(name));
  // Keep the numbers exactly as they are in the file.
  const open = ({ bytes, type }: Picture) =>
    createImageBitmap(new Blob([bytes], { type }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const pictures = await Promise.all(
    Object.entries(figure.pictures).map(async ([kind, picture]) => [kind, await open(picture)] as const),
  );
  return { figure, pictures: Object.fromEntries(pictures) };
}

export async function loadModels(): Promise<Models> {
  const names = Object.keys(figures);
  const [pack, ...sources] = await Promise.all([loadBytes("street").then(decodePack), ...names.map(loadFigure)]);
  return { pack, figures: Object.fromEntries(names.map((name, i) => [name, sources[i]!])) };
}

/** Puts a map in the light and weather of the game. */
export function preparePlace({ pack, figures: sources }: Models, file: PlaceFile & Pick<PlayableFile, "look">): Place {
  const grid = readGround(file, (model) => pack.models[model]?.footprint);
  const placements = file.models.map(({ model, at, turn }) => ({ model, at, turn: turn ?? 0 }));
  placements.push(...scatter(grid, file.scatter));
  return { grid, placements, water: file.water ?? [], surfaces, lamps, look: LOOKS[file.look ?? "winter-day"], figures: sources } as unknown as Place;
}

export interface Street {
  /** Sounds that never stop. */
  readonly steadySounds: readonly SteadySound[];
  readonly renderer: Renderer;
  /**
   * Draws the street with a figure that walks to and fro, as it is at this time in seconds. The same time always gives
   * the same picture, for tests and speed measurements. The size is in pixels.
   */
  draw(time: number, width: number, height: number): FrameReport;
  /** Starts a game with the hero on their first spot. */
  startGame(withEnemies: boolean): Game;
}

export function openStreet(canvas: HTMLCanvasElement, models: Models, detail: Detail, file = STREET_CORNER): Street {
  const place = preparePlace(models, file);
  const renderer = new Renderer(canvas, models.pack, place, detail);
  const isHidden = createSight(findBuildings(models.pack, place));
  const standIns = (file.standIns ?? []).map((standIn) => {
    const { attack, walk } = models.figures[standIn.figure]!.figure.clips, { foot, clips } = figures.warrior;
    const { speed: walkSpeed, steps } = clips.walk;
    const gait: Gait = {
      attackLength: clipLength(attack!), walkLength: clipLength(walk!), walkSpeed, steps, foot,
    };
    return { standIn, gait };
  });
  return {
    steadySounds: findSteadySounds(models.pack, place),
    renderer,
    draw(time, width, height) {
      const moment = {
        actors: standIns.map(({ standIn, gait }) => moveStandIn(standIn, gait, time)),
        footprints: standIns.flatMap(({ standIn, gait }) => standInFootprints(standIn, gait, time)),
      };
      return renderer.draw(CAMERA, moment, time, width, height);
    },
    startGame(withEnemies) {
      const { hero, enemies = { figure: "fiend", at: [] } } = file;
      const start: FightPlace = {
        at: hero.at, turn: hero.turn, enemies: withEnemies ? enemies.at : [], obstacles: findObstacles(models.pack, place),
        landAt: (x, y) => landAt(place.grid, x, y), isHidden,
      };
      const looks = { hero: findLook(models, hero.figure), enemy: findLook(models, enemies.figure) };
      return new Game(start, fightNumbers as unknown as FightNumbers, looks, CAMERA);
    },
  };
}

function findLook(models: Models, name: string): Look {
  const { foot, clips: { run, attack } } = figures[name as keyof typeof figures], { clips } = models.figures[name]!.figure;
  return {
    figure: name, runLength: clipLength(clips["run"]!), runSpeed: run.speed, steps: run.steps, foot,
    strikeAt: attack.strike, attackLength: clipLength(clips["attack"]!), flinches: "hurt" in clips,
  };
}

/** The ground that each building covers, and its height. */
function findBuildings(pack: ModelPack, { grid, placements }: Place): Building[] {
  return placements.flatMap(({ model, at: [x, y] }) => {
    const { footprint, pieces } = pack.models[model]!;
    if (!footprint) return [];
    const top = pieces.reduce((most, { at }) => Math.max(most, at[2]), 0) / UNITS_PER_METRE;
    const land = landAt(grid, x, y);
    return [{ low: [x, y, land], high: [x + footprint[0] * CELL, y + footprint[1] * CELL, land + top] }];
  });
}

function findObstacles(pack: ModelPack, { grid, placements, water }: Place): Obstacles {
  const sizes: Readonly<Record<string, number>> = obstacleSizes;
  const round = placements.flatMap(({ model, at, turn }) => {
    const radius = sizes[model], c = Math.cos(turn), s = Math.sin(turn);
    const solids = (pack.models[model]!.solids ?? []).map((solid) => {
      const [x, y, size] = solid.map((value) => value / UNITS_PER_METRE) as unknown as Vec3;
      return { at: [at[0] + x * c - y * s, at[1] + x * s + y * c] as const, radius: size };
    });
    return radius === undefined ? solids : [{ at, radius }, ...solids];
  });
  return { grid: blockWildLand(grid, water, fightNumbers), round };
}

/** The weather, and every lamp that makes a sound. */
function findSteadySounds(pack: ModelPack, { placements }: Place): SteadySound[] {
  const kinds = lamps as Readonly<Record<string, { readonly sound?: string }>>;
  const heard = placements.flatMap(({ model, at: [x, y] }) =>
    (pack.models[model]?.lights ?? []).flatMap(({ kind }): SteadySound[] => {
      const name = kinds[kind]?.sound;
      return name ? [{ name, at: [x, y] }] : [];
    }));
  return [{ name: winterDay.sound }, ...heard];
}

/** The size in pixels of a picture that fills the canvas, but has no more pixels than the detail allows. */
export function pictureSize({ clientWidth, clientHeight }: HTMLCanvasElement, { mostPixels }: Detail): [number, number] {
  const scale = Math.min(devicePixelRatio, Math.sqrt(mostPixels / Math.max(1, clientWidth * clientHeight)));
  return [Math.max(16, Math.round(clientWidth * scale)), Math.max(16, Math.round(clientHeight * scale))];
}
