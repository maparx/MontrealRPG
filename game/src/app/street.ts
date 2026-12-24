import surfaces from "../../content/ground/surfaces.json";
import lamps from "../../content/looks/lamps.json";
import winterDay from "../../content/looks/winter-day.json";
import figures from "../../content/models/figures.json";
import streetCorner from "../../content/places/street-corner.json";
import { clipLength } from "../core/animation.ts";
import { decodeFigure } from "../core/figure.ts";
import { type ModelPack, decodePack } from "../core/model-pack.ts";
import { type PlaceFile, readGround } from "../core/place.ts";
import { scatter } from "../core/scatter.ts";
import type { FigureSource } from "../engine/figure-field.ts";
import type { Camera, Detail } from "../engine/look.ts";
import { type FrameReport, type Place, Renderer } from "../engine/renderer.ts";
import type { SteadySound } from "../engine/sound-player.ts";
import { type Gait, type StandIn, moveStandIn, standInFootprints, standInSounds } from "./stand-in.ts";

export const CAMERA: Camera = {
  target: [14.5, 11.5, 0.625], distance: 23, pitch: 0.93, yaw: Math.PI / 4, fieldOfView: 0.5,
};

/** Every model and figure of the game. */
export interface Models {
  readonly pack: ModelPack;
  readonly figures: Readonly<Record<string, FigureSource>>;
}

async function load(name: string): Promise<ArrayBuffer> {
  const response = await fetch(`${import.meta.env.BASE_URL}models/${name}.bin`);
  if (!response.ok) throw new Error(`${name}.bin did not load: ${response.status}`);
  return response.arrayBuffer();
}

async function loadFigure(name: string): Promise<FigureSource> {
  const figure = decodeFigure(await load(name));
  const file = new Blob([figure.picture], { type: figure.pictureType });
  // Keep the colours exactly as they are in the file.
  const picture = await createImageBitmap(file, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  return { figure, picture };
}

export async function loadModels(): Promise<Models> {
  const names = Object.keys(figures);
  const [pack, ...sources] = await Promise.all([load("street").then(decodePack), ...names.map(loadFigure)]);
  return { pack, figures: Object.fromEntries(names.map((name, i) => [name, sources[i]!])) };
}

/** Puts a map in the light and weather of the game. */
export function preparePlace({ pack, figures: sources }: Models, file: PlaceFile): Place {
  const grid = readGround(file, (model) => pack.models[model]?.footprint);
  const placements = file.models.map(({ model, at, turn }) => ({ model, at, turn: turn ?? 0 }));
  placements.push(...scatter(grid, file.scatter));
  return { grid, placements, surfaces, lamps, look: winterDay, figures: sources } as unknown as Place;
}

export interface Street {
  /** Sounds that never stop. */
  readonly steadySounds: readonly SteadySound[];
  readonly renderer: Renderer;
  /** Draws the street as it is at this time in seconds. The size is in pixels. */
  draw(time: number, width: number, height: number): FrameReport;
  /** The sounds that begin after one moment and up to another. */
  soundsBetween(after: number, until: number): readonly { readonly name: string; readonly at: readonly [number, number] }[];
}

export function openStreet(canvas: HTMLCanvasElement, models: Models, detail: Detail): Street {
  const place = preparePlace(models, streetCorner as unknown as PlaceFile);
  const renderer = new Renderer(canvas, models.pack, place, detail);
  const standIns = (streetCorner.standIns as unknown as StandIn[]).map((standIn) => {
    const name = standIn.figure as keyof typeof figures;
    const { attack, walk } = models.figures[name]!.figure.clips, { foot, clips } = figures[name];
    const { speed: walkSpeed, steps } = clips.walk;
    const gait: Gait = {
      attackLength: clipLength(attack!), strike: clips.attack.strike, walkLength: clipLength(walk!), walkSpeed, steps, foot,
    };
    return { standIn, gait, sounds: { step: clips.walk.sound, strike: clips.attack.sound } };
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
    soundsBetween(after, until) {
      return standIns.flatMap(({ standIn, gait, sounds }) =>
        standInSounds(standIn, gait, after, until).map(({ event, at }) => ({ name: sounds[event], at })));
    },
  };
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
