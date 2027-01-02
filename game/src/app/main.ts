import storyNumbers from "../../content/balance/story.json";
import sounds from "../../content/sounds/sounds.json";
import type { Ear } from "../core/hearing.ts";
import type { SoundRecipe } from "../core/synth.ts";
import { GraphicsUnavailableError, checkGraphics } from "../engine/gl.ts";
import type { Change } from "../engine/renderer.ts";
import { HIGH_DETAIL, LOW_DETAIL } from "../engine/look.ts";
import { SoundPlayer } from "../engine/sound-player.ts";
import { NOTHING_DONE } from "../rules/story.ts";
import { Controls } from "./controls.ts";
import { HealthBars } from "./health-bars.ts";
import { Journey } from "./journey.ts";
import { PowerButton } from "./power-button.ts";
import { type Save, keepSave, loadSave, recall, remember } from "./save.ts";
import { addSoundSwitch } from "./sound-switch.ts";
import {
  CAMERA, LOW_CAMERA, type Models, PLACES, type Pair, type PlayableFile, changeSeason, figuresIn, isSeason, loadDraft, loadModels, openStreet, pictureSize,
} from "./street.ts";
import { askToStart } from "./start-screen.ts";
import { Story } from "./story.ts";
import { type TextKey, chooseLanguage, text } from "./text.ts";

const language = chooseLanguage(navigator.languages);
document.documentElement.lang = language;

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const soundButton = document.querySelector<HTMLButtonElement>("#sound")!;
const message = document.querySelector<HTMLElement>("#message")!;
const isPhone = matchMedia("(pointer: coarse)").matches;

const ZOOM_KEY = "zoom";

/** Where the chapter begins. */
const START = "underground";

const label = (key: TextKey) => text(language, key);

function showMessage(key: "graphicsUnavailable" | "loadingFailed"): void {
  canvas.hidden = true;
  document.querySelector<HTMLDialogElement>("#start")!.close();
  message.textContent = text(language, key);
  message.hidden = false;
}

/** `open` loads another place by its name. With `isSaving`, the browser keeps how far the hero is, and `save` is where they go on. */
function start(models: Models, { name, file, across }: Pair, open: (name: string) => Promise<Pair>, isSaving = false, save?: Save): void {
  const detail = isPhone ? LOW_DETAIL : HIGH_DETAIL;
  // `?time=5` shows one still frame, so that tests and comparisons always get the same picture.
  const options = new URLSearchParams(location.search), stillTime = options.get("time");
  // `?low` looks along the ground, to try places with the horizon in view.
  const street = openStreet(canvas, models, detail, file, options.has("low") ? LOW_CAMERA : CAMERA, across, name, save?.progress.opened);
  // `&at=30,40` starts the hero on another spot, in metres on the map.
  const at = options.get("at")?.split(",").map(Number) as [number, number] | undefined;
  if (stillTime !== null && file.movement) {
    // Places to explore show the hero on their spot.
    const game = street.startGame(false, at), size = pictureSize(canvas, detail);
    const show = (change?: Change) =>
      street.renderer.draw(game.camera, { ...game.moment(Number(stillTime)), ...(change && { change }) }, Number(stillTime), ...size).drawCalls;
    let drawCalls = show();
    // `&crossed=0.5` shows the crossing halfway.
    const crossed = options.get("crossed");
    if (crossed !== null && street.crossing) {
      street.crossing.cross(game);
      drawCalls = show(street.crossing.changeAt(Number(crossed)));
    }
    // `&turned=2` shows the ground that the hero turned this many seconds ago, and `&turned=2&drained` a lamp drained right then.
    const turnedFor = options.get("turned");
    if (turnedFor !== null && street.crossing) {
      game.play(Number(turnedFor), options.has("drained"));
      const turned = street.crossing.turnedBy(game);
      drawCalls = street.renderer.draw(game.camera, { ...game.moment(Number(stillTime)), ...(turned && { turned }) }, Number(stillTime), ...size).drawCalls;
    }
    canvas.dataset.drawCalls = String(drawCalls);
    return;
  }
  if (stillTime !== null) {
    const { drawCalls } = street.draw(Number(stillTime), ...pictureSize(canvas, detail));
    canvas.dataset.drawCalls = String(drawCalls);
    return;
  }
  // `?peaceful` leaves the enemies out, to look around or to test walking alone.
  const game = street.startGame(!options.has("peaceful"), save?.at ?? at, save?.turn), controls = new Controls(canvas), journey = new Journey(street, open);
  if (save) game.canTurn = save.canTurn;
  const story = new Story(language, label, save?.progress ?? NOTHING_DONE, () => controls.act(), (id) => street.openGate(id));
  const ear = (): Ear => ({ at: game.hero.at, right: CAMERA.yaw + Math.PI / 2 });
  const player = new SoundPlayer(sounds as unknown as Record<string, SoundRecipe>, street.steadySounds, ear());
  addSoundSwitch(soundButton, player, label);
  const bars = file.movement ? undefined : new HealthBars(document.querySelector<HTMLElement>("#health")!, text(language, "health"), text(language, "fallen"));
  const button = new PowerButton(document.querySelector<HTMLButtonElement>("#turn")!, document.querySelector<HTMLElement>("#hint")!, label, () => controls.turn());
  // The distance of the camera is the player's choice, so it stays until the next visit.
  const kept = Number(recall(ZOOM_KEY));
  if (kept > 0) game.zoom = kept;
  let zoom = game.zoom;
  let before: number | undefined;
  let unsaved = 0, isWarned = false; // seconds since the last save
  const saveNow = () => {
    const rest = game.restingPlace;
    if (!isSaving || !rest || journey.isStill || street.crossing?.isStill) return;
    unsaved = 0;
    if (keepSave({ place: street.name, ...rest, canTurn: game.canTurn, progress: story.progress }) || isWarned) return;
    isWarned = true;
    story.say("notSaved");
  };
  addEventListener("pagehide", saveNow);
  const frame = (milliseconds: number) => {
    const time = milliseconds / 1000, [width, height] = pictureSize(canvas, detail);
    const passed = time - (before ?? time), held = controls.read();
    if (journey.advance(game, passed, width / height)) {
      player.change(street.steadySounds);
      story.enter();
    }
    const { crossing } = street;
    if (!journey.isStill && crossing?.advance(game, passed, width / height)) player.play("crossing", game.hero.at);
    const isStill = crossing?.isStill || journey.isStill, told = isStill ? [] : story.advance(street.story, game.hero.at, passed, held.act ?? false);
    const heard = isStill || story.isStill ? told : [...told, ...game.advance(passed, held, width / height)], change = crossing?.change;
    unsaved += passed;
    if (unsaved > storyNumbers.savesEvery) saveNow();
    before = time;
    if (game.zoom !== zoom) remember(ZOOM_KEY, String((zoom = game.zoom)));
    const turned = crossing?.turnedBy(game);
    const moment = game.moment(time), dark = Math.max(moment.dark ?? 0, journey.dark);
    const { drawCalls } = street.renderer.draw(game.camera, { ...moment, dark, ...(change && { change }), ...(turned && { turned }) }, time, width, height);
    canvas.dataset.drawCalls = String(drawCalls);
    button.show(game.power);
    player.listenAt(ear());
    for (const { name, at } of heard) player.play(name, at);
    bars?.show(game, width / height);
    canvas.dataset.enemies = String(game.enemiesLeft);
    canvas.dataset.opening = String(game.isBuildingOpen);
    if (crossing) {
      canvas.dataset.crossings = String(crossing.count);
      canvas.dataset.otherWorldReady = String(crossing.isReady);
    }
    canvas.dataset.place = street.name;
    canvas.dataset.maps = String(journey.count);
    canvas.dataset.hero = game.hero.at.map((value) => value.toFixed(2)).join();
    canvas.dataset.power = game.power?.share.toFixed(2) ?? "";
    canvas.dataset.circle = game.circle?.radius.toFixed(1) ?? "";
    canvas.dataset.zoom = zoom.toFixed(1);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

try {
  // `?place=` opens one place to try it, without saving, and `&draft` shows it as the editor left it.
  const options = new URLSearchParams(location.search), season = options.get("season"), name = options.get("place");
  // `?season=summer` shows any place in summer.
  const inSeason = (it: PlayableFile) => (isSeason(season) ? changeSeason(it, season) : it);
  const complete = async (name: string, file: PlayableFile): Promise<Pair> => ({ name, file: inSeason(file), across: file.crossing && inSeason(await PLACES[file.crossing.to]!()) });
  const open = async (to: string) => complete(to, await PLACES[to]!());
  const loadFor = ({ file }: Pair) => loadModels(isSeason(season) ? season : file.season, figuresIn(file));
  if (name === null) {
    checkGraphics();
    const save = loadSave((place) => place in PLACES), first = open(save?.place ?? START);
    // Every place of the chapter shows the same models, so they can load while the player reads the first screen.
    const models = first.then(loadFor);
    // `race` shows a problem at once, and not only after a press.
    const isGoingOn = await Promise.race([askToStart(save !== undefined, label), models.then(() => new Promise<never>(() => undefined))]);
    start(await models, isGoingOn ? await first : await open(START), open, true, isGoingOn ? save : undefined);
  } else {
    const draft = options.has("draft") ? loadDraft(name) : undefined, pair = draft ? await complete(name, draft) : await open(name in PLACES ? name : "street-corner");
    start(await loadFor(pair), pair, open);
  }
} catch (error) {
  showMessage(error instanceof GraphicsUnavailableError ? "graphicsUnavailable" : "loadingFailed");
  if (!(error instanceof GraphicsUnavailableError)) throw error;
}
