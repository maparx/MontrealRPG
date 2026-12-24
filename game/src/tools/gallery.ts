import { chooseLanguage, text } from "../app/text.ts";
import { type Models, loadModels, pictureSize, preparePlace } from "../app/street.ts";
import { GraphicsUnavailableError } from "../engine/gl.ts";
import { type Camera, HIGH_DETAIL, LOW_DETAIL } from "../engine/look.ts";
import { Renderer } from "../engine/renderer.ts";
import { layOutGallery } from "./gallery-layout.ts";

// Shows every model and figure one by one, all in the light of the game.

const language = chooseLanguage(navigator.languages);
const say = (key: Parameters<typeof text>[1]) => text(language, key);
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const canvas = find<HTMLCanvasElement>("#view"), message = find("#message");
const modelList = find<HTMLSelectElement>("#model"), clipList = find<HTMLSelectElement>("#clip");
const zoom = find<HTMLInputElement>("#zoom");
const detail = matchMedia("(pointer: coarse)").matches ? LOW_DETAIL : HIGH_DETAIL;

const FIELD_OF_VIEW = 0.5; // radians, as in the game
const TURN_SPEED = 0.008; // radians for each pixel that the player drags
const LOWEST = 0.12, HIGHEST = 1.5; // radians above the horizon

function start(models: Models): void {
  const { file, exhibits } = layOutGallery(models.pack, Object.keys(models.figures));
  const renderer = new Renderer(canvas, models.pack, preparePlace(models, file), detail);
  let yaw = Math.PI / 4, pitch = 0.6;

  const current = () => exhibits.find(({ name }) => name === modelList.value) ?? exhibits[0]!;
  const choose = () => {
    const clips = Object.keys(models.figures[current().name]?.figure.clips ?? {});
    clipList.replaceChildren(...clips.map((name) => new Option(name)));
    clipList.closest("label")!.hidden = clips.length === 0;
    zoom.value = "1";
    history.replaceState(null, "", `#${current().name}`);
  };
  modelList.replaceChildren(...exhibits.map(({ name }) => new Option(name)));
  const readAddress = () => {
    const wanted = decodeURIComponent(location.hash.slice(1));
    if (exhibits.some(({ name }) => name === wanted)) modelList.value = wanted;
    choose();
  };
  readAddress();
  addEventListener("hashchange", readAddress);
  modelList.addEventListener("change", choose);
  canvas.addEventListener("pointerdown", ({ pointerId }) => canvas.setPointerCapture(pointerId));
  canvas.addEventListener("pointermove", ({ pointerId, movementX, movementY }) => {
    if (!canvas.hasPointerCapture(pointerId)) return;
    yaw -= movementX * TURN_SPEED;
    pitch = Math.min(Math.max(pitch + movementY * TURN_SPEED, LOWEST), HIGHEST);
  });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoom.valueAsNumber *= Math.exp(-event.deltaY * 0.001);
  }, { passive: false });

  const draw = (time: number) => {
    const { name, at, height, reach } = current(), [pictureWidth, pictureHeight] = pictureSize(canvas, detail);
    // Fit it into the narrower side of the picture.
    const narrow = Math.min(pictureWidth / pictureHeight, 1), size = Math.max(Math.hypot(reach, height / 2), 0.5);
    const distance = (size * 1.5) / Math.tan((FIELD_OF_VIEW / 2) * narrow) / zoom.valueAsNumber;
    const camera: Camera = { target: [at[0], at[1], height / 2], distance, pitch, yaw, fieldOfView: FIELD_OF_VIEW };
    // Figures stay on their spot, except the one in view, which can move.
    const actors = exhibits.filter((exhibit) => exhibit.name in models.figures).map((exhibit) => ({
      id: exhibit.name, figure: exhibit.name, at: exhibit.at, turn: Math.PI / 4,
      motions: [{ clip: exhibit.name === name ? clipList.value : "idle", time, weight: 1 }],
    }));
    const { drawCalls } = renderer.draw(camera, { actors, footprints: [] }, time, pictureWidth, pictureHeight);
    canvas.dataset.drawCalls = String(drawCalls);
  };
  // `?time=5` shows one still frame of the model in the address, for tests and comparisons.
  const stillTime = new URLSearchParams(location.search).get("time");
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

document.documentElement.lang = language;
document.title = say("gallery");
for (const label of document.querySelectorAll<HTMLElement>("[data-text]")) {
  label.textContent = say(label.dataset["text"] as Parameters<typeof text>[1]);
}
try {
  start(await loadModels());
} catch (error) {
  message.textContent = say(error instanceof GraphicsUnavailableError ? "graphicsUnavailable" : "loadingFailed");
  message.hidden = false;
  if (!(error instanceof GraphicsUnavailableError)) throw error;
}
