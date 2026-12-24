import sounds from "../../content/sounds/sounds.json";
import type { Ear } from "../core/hearing.ts";
import type { SoundRecipe } from "../core/synth.ts";
import { GraphicsUnavailableError } from "../engine/gl.ts";
import { HIGH_DETAIL, LOW_DETAIL } from "../engine/look.ts";
import { SoundPlayer } from "../engine/sound-player.ts";
import { addSoundSwitch } from "./sound-switch.ts";
import { CAMERA, type Models, loadModels, openStreet, pictureSize } from "./street.ts";
import { chooseLanguage, text } from "./text.ts";

const language = chooseLanguage(navigator.languages);
document.documentElement.lang = language;

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const soundButton = document.querySelector<HTMLButtonElement>("#sound")!;
const message = document.querySelector<HTMLElement>("#message")!;
const isPhone = matchMedia("(pointer: coarse)").matches;

const EAR: Ear = { at: [CAMERA.target[0], CAMERA.target[1]], right: CAMERA.yaw + Math.PI / 2 };
const LONGEST_FRAME = 0.5; // seconds. After a longer pause, the sounds that were missed are not played

function showMessage(key: "graphicsUnavailable" | "loadingFailed"): void {
  canvas.hidden = true;
  message.textContent = text(language, key);
  message.hidden = false;
}

function start(models: Models): void {
  const detail = isPhone ? LOW_DETAIL : HIGH_DETAIL;
  const street = openStreet(canvas, models, detail);
  const draw = (time: number) => {
    const { drawCalls } = street.draw(time, ...pictureSize(canvas, detail));
    canvas.dataset.drawCalls = String(drawCalls);
  };
  // `?time=5` shows one still frame, so that tests and comparisons always get the same picture.
  const stillTime = new URLSearchParams(location.search).get("time");
  if (stillTime !== null) {
    draw(Number(stillTime));
    return;
  }
  const player = new SoundPlayer(sounds as unknown as Record<string, SoundRecipe>, street.steadySounds, EAR);
  addSoundSwitch(soundButton, player, (key) => text(language, key));
  let before = Infinity;
  const frame = (milliseconds: number) => {
    const time = milliseconds / 1000;
    draw(time);
    if (time - before < LONGEST_FRAME) {
      for (const { name, at } of street.soundsBetween(before, time)) player.play(name, at);
    }
    before = time;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

try {
  start(await loadModels());
} catch (error) {
  showMessage(error instanceof GraphicsUnavailableError ? "graphicsUnavailable" : "loadingFailed");
  if (!(error instanceof GraphicsUnavailableError)) throw error;
}
