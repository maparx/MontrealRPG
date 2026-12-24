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
import { GraphicsUnavailableError } from "../engine/gl.ts";
import { type Camera, HIGH_DETAIL, LOW_DETAIL } from "../engine/look.ts";
import { type Place, Renderer } from "../engine/renderer.ts";
import { type Gait, type StandIn, moveStandIn, standInFootprints } from "./stand-in.ts";
import { chooseLanguage, text } from "./text.ts";

const language = chooseLanguage(navigator.languages);
document.documentElement.lang = language;

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const message = document.querySelector<HTMLElement>("#message")!;
const isPhone = matchMedia("(pointer: coarse)").matches;

const CAMERA: Camera = { target: [14.5, 11.5, 0.625], distance: 23, pitch: 0.93, yaw: Math.PI / 4, fieldOfView: 0.5 };

function showMessage(key: "graphicsUnavailable" | "loadingFailed"): void {
  canvas.hidden = true;
  message.textContent = text(language, key);
  message.hidden = false;
}

async function load(name: string): Promise<ArrayBuffer> {
  const response = await fetch(`${import.meta.env.BASE_URL}models/${name}.bin`);
  if (!response.ok) throw new Error(`${name}.bin did not load: ${response.status}`);
  return response.arrayBuffer();
}

async function loadFigures(): Promise<Record<string, FigureSource>> {
  const loaded = Object.keys(figures).map(async (name) => {
    const figure = decodeFigure(await load(name));
    const file = new Blob([figure.picture], { type: figure.pictureType });
    // Keep the colours exactly as they are in the file.
    const picture = await createImageBitmap(file, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    return [name, { figure, picture }] as const;
  });
  return Object.fromEntries(await Promise.all(loaded));
}

function preparePlace(pack: ModelPack, sources: Record<string, FigureSource>): Place {
  const file = streetCorner as unknown as PlaceFile;
  const grid = readGround(file, (model) => pack.models[model]?.footprint);
  const placements = file.models.map(({ model, at, turn }) => ({ model, at, turn: turn ?? 0 }));
  placements.push(...scatter(grid, file.scatter));
  return { grid, placements, surfaces, lamps, look: winterDay, figures: sources } as unknown as Place;
}

function start(pack: ModelPack, sources: Record<string, FigureSource>): void {
  const detail = isPhone ? LOW_DETAIL : HIGH_DETAIL;
  const renderer = new Renderer(canvas, pack, preparePlace(pack, sources), detail);
  const standIns = (streetCorner.standIns as unknown as StandIn[]).map((standIn) => {
    const name = standIn.figure as keyof typeof figures;
    const { attack, walk } = sources[name]!.figure.clips, { foot, clips } = figures[name];
    const { speed: walkSpeed, steps } = clips.walk;
    const gait: Gait = { attackLength: clipLength(attack!), walkLength: clipLength(walk!), walkSpeed, steps, foot };
    return { standIn, gait };
  });
  // `?time=5` shows one still frame, so that tests and comparisons always get the same picture.
  const stillTime = new URLSearchParams(location.search).get("time");
  const draw = (time: number) => {
    const { clientWidth, clientHeight } = canvas;
    const scale = Math.min(devicePixelRatio, Math.sqrt(detail.mostPixels / Math.max(1, clientWidth * clientHeight)));
    const width = Math.max(16, Math.round(clientWidth * scale));
    const height = Math.max(16, Math.round(clientHeight * scale));
    const moment = {
      actors: standIns.map(({ standIn, gait }) => moveStandIn(standIn, gait, time)),
      footprints: standIns.flatMap(({ standIn, gait }) => standInFootprints(standIn, gait, time)),
    };
    const { drawCalls } = renderer.draw(CAMERA, moment, time, width, height);
    canvas.dataset.drawCalls = String(drawCalls);
  };
  if (stillTime !== null) {
    draw(Number(stillTime));
    return;
  }
  const frame = (milliseconds: number) => {
    draw(milliseconds / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

try {
  const [pack, sources] = await Promise.all([load("street").then(decodePack), loadFigures()]);
  start(pack, sources);
} catch (error) {
  showMessage(error instanceof GraphicsUnavailableError ? "graphicsUnavailable" : "loadingFailed");
  if (!(error instanceof GraphicsUnavailableError)) throw error;
}
