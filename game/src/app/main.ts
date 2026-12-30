import sounds from "../../content/sounds/sounds.json";
import type { Ear } from "../core/hearing.ts";
import type { SoundRecipe } from "../core/synth.ts";
import { GraphicsUnavailableError } from "../engine/gl.ts";
import { HIGH_DETAIL, LOW_DETAIL } from "../engine/look.ts";
import { SoundPlayer } from "../engine/sound-player.ts";
import { Controls } from "./controls.ts";
import { HealthBars } from "./health-bars.ts";
import { addSoundSwitch } from "./sound-switch.ts";
import {
  CAMERA, LOW_CAMERA, type Models, PLACES, type PlayableFile, changeSeason, isSeason, loadDraft, loadModels, openStreet, pictureSize,
} from "./street.ts";
import { chooseLanguage, text } from "./text.ts";

const language = chooseLanguage(navigator.languages);
document.documentElement.lang = language;

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const soundButton = document.querySelector<HTMLButtonElement>("#sound")!;
const message = document.querySelector<HTMLElement>("#message")!;
const isPhone = matchMedia("(pointer: coarse)").matches;

function showMessage(key: "graphicsUnavailable" | "loadingFailed"): void {
  canvas.hidden = true;
  message.textContent = text(language, key);
  message.hidden = false;
}

function start(models: Models, file: PlayableFile): void {
  const detail = isPhone ? LOW_DETAIL : HIGH_DETAIL;
  // `?time=5` shows one still frame, so that tests and comparisons always get the same picture.
  const options = new URLSearchParams(location.search), stillTime = options.get("time");
  // `?low` looks along the ground, to try places with the horizon in view.
  const street = openStreet(canvas, models, detail, file, options.has("low") ? LOW_CAMERA : CAMERA);
  if (stillTime !== null && file.overlooks) {
    // Places with a path show the hero on their spot. `&at=30,40` moves it, in metres on the map.
    const at = options.get("at")?.split(",").map(Number) as [number, number] | undefined;
    const game = street.startGame(false, at), size = pictureSize(canvas, detail);
    canvas.dataset.drawCalls = String(street.renderer.draw(game.camera, game.moment(Number(stillTime)), Number(stillTime), ...size).drawCalls);
    return;
  }
  if (stillTime !== null) {
    const { drawCalls } = street.draw(Number(stillTime), ...pictureSize(canvas, detail));
    canvas.dataset.drawCalls = String(drawCalls);
    return;
  }
  // `?peaceful` leaves the enemies out, to look around or to test walking alone.
  const game = street.startGame(!options.has("peaceful")), controls = new Controls(canvas);
  const ear = (): Ear => ({ at: game.hero.at, right: CAMERA.yaw + Math.PI / 2 });
  const player = new SoundPlayer(sounds as unknown as Record<string, SoundRecipe>, street.steadySounds, ear());
  addSoundSwitch(soundButton, player, (key) => text(language, key));
  const bars = new HealthBars(document.querySelector<HTMLElement>("#health")!, text(language, "health"), text(language, "fallen"));
  let before: number | undefined;
  const frame = (milliseconds: number) => {
    const time = milliseconds / 1000, [width, height] = pictureSize(canvas, detail);
    const heard = game.advance(time - (before ?? time), controls.read(), width / height);
    before = time;
    street.renderer.draw(game.camera, game.moment(time), time, width, height);
    player.listenAt(ear());
    for (const { name, at } of heard) player.play(name, at);
    bars.show(game, width / height);
    canvas.dataset.enemies = String(game.enemiesLeft);
    canvas.dataset.opening = String(game.isBuildingOpen);
    canvas.dataset.hero = game.hero.at.map((value) => value.toFixed(2)).join();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

try {
  // `?place=` opens another place than the street corner, and `&draft` shows it as the editor left it.
  const options = new URLSearchParams(location.search), season = options.get("season"), name = options.get("place") ?? "street-corner";
  const load = () => (options.has("draft") ? loadDraft(name) : undefined) ?? (PLACES[name] ?? PLACES["street-corner"]!)();
  // `?season=summer` shows any place in summer.
  const file = await load();
  start(await loadModels(isSeason(season) ? season : file.season), isSeason(season) ? changeSeason(file, season) : file);
} catch (error) {
  showMessage(error instanceof GraphicsUnavailableError ? "graphicsUnavailable" : "loadingFailed");
  if (!(error instanceof GraphicsUnavailableError)) throw error;
}
