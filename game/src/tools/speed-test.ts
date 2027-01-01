import turning from "../../content/balance/turning.json";
import { type Smoothness, measureSmoothness, median } from "../core/frame-times.ts";
import type { Held } from "../app/controls.ts";
import { chooseLanguage, text } from "../app/text.ts";
import { CAMERA, type Models, type PlayableFile, loadFirstLook, loadModels, loadTestArea, openStreet } from "../app/street.ts";
import { lowerCamera } from "../app/overlook.ts";
import { GraphicsUnavailableError } from "../engine/gl.ts";
import { type Detail, HIGH_DETAIL, LOW_DETAIL } from "../engine/look.ts";
import { PATH_LENGTH, heightAt, onPath } from "./make-first-look.ts";

// Measures how fast the street corner is drawn, quiet and during a fight, and then a trip across a large map. Every device draws pictures of the same size, so results compare.

interface Level {
  readonly name: "computerQuality" | "phoneQuality";
  readonly detail: Detail;
  readonly scene: "quietStreet" | "fight" | "largeMap" | "cemetery" | "otherWorld" | "turnedGround";
  readonly size: readonly [number, number];
  /** Frames per second, from the budgets in docs/plans/custom-engine.md. */
  readonly target: number;
}

interface Result extends Smoothness {
  readonly level: Level;
  /** Milliseconds. One frame in a hundred keeps the processor busy this long or longer, without the graphics card. */
  readonly slowWork: number;
  /** The slowest frames, so that a pause can be traced to a place on the way. Seconds since the measurement began, and milliseconds. */
  readonly pauses: readonly { readonly after: number; readonly length: number }[];
  /** Milliseconds to draw one frame when nothing else waits. */
  readonly drawTime: number;
  readonly drawCalls: number;
  readonly card: string;
}

const OLD_LAPTOP = { name: "phoneQuality", detail: LOW_DETAIL, size: [1280, 720], target: 30 } as const;
const PHONE = { name: "phoneQuality", detail: LOW_DETAIL, size: [1600, 900], target: 30 } as const;
const COMPUTER = { name: "computerQuality", detail: HIGH_DETAIL, size: [1920, 1080], target: 60 } as const;
const LEVELS: readonly Level[] = [
  { ...OLD_LAPTOP, scene: "cemetery" },
  { ...OLD_LAPTOP, scene: "otherWorld" },
  { ...OLD_LAPTOP, scene: "turnedGround" }, // the same way again, all the time with a circle that shows the other side
  ...[OLD_LAPTOP, PHONE, COMPUTER].flatMap((level) => (["quietStreet", "fight", "largeMap"] as const).map((scene) => ({ ...level, scene }))),
];
const PAUSES = 3; // how many of the slowest frames to name
const FIRST_MOMENT = 10; // seconds. The figure walks past the fire and has left prints
const TRIP_START = [100, 203] as const, TRIP_SPEED = 8; // metres, and metres per second: twice as fast as the hero
const PATH_START = 30, PATH_SPEED = 6; // metres along the path in the cemetery, and metres per second. It ends at the overlook

const language = chooseLanguage(navigator.languages);
const say = (key: Parameters<typeof text>[1]) => text(language, key);
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const button = find<HTMLButtonElement>("#start"), copy = find<HTMLButtonElement>("#copy");
const stage = find("#stage"), status = find("#status"), report = find("#report");
// `?quick` draws one small picture of each scene, for automatic checks.
const isQuick = new URLSearchParams(location.search).has("quick");
const seconds = isQuick ? 0.1 : 8, scale = isQuick ? 0.2 : 1, fewestFrames = isQuick ? 1 : 3;
const levels: readonly Level[] = isQuick ? [
  { ...OLD_LAPTOP, scene: "cemetery" }, { ...OLD_LAPTOP, scene: "turnedGround" }, { ...OLD_LAPTOP, scene: "fight" }, { ...PHONE, scene: "largeMap" }, { ...COMPUTER, scene: "quietStreet" },
] : LEVELS;
/** The commit that this page was built from, so that results from an old copy stand out. */
const version = import.meta.env["VITE_VERSION"]?.slice(0, 7) ?? "local";

/** What to draw. Without a file, it is the street corner. */
interface Scene {
  readonly models: Models;
  readonly file?: PlayableFile;
  /** The other side of the crossing, for a circle that shows it. */
  readonly across?: PlayableFile;
}

class InterruptedError extends Error {}

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

/** Runs in circles and strikes every two seconds, so that enemies follow from all sides and new ground comes into view. */
function playAlone(time: number): Held {
  const angle = time * 0.8;
  return { direction: [Math.cos(angle), Math.sin(angle)], strike: time % 2 < 0.6 };
}

async function measure({ models, file, across }: Scene, level: Level): Promise<Result> {
  const canvas = document.createElement("canvas");
  stage.replaceChildren(canvas);
  const { renderer, draw, startGame, crossing } = openStreet(canvas, models, level.detail, file, CAMERA, across);
  const [width, height] = level.size.map((length) => Math.round(length * scale)) as [number, number];
  const game = level.scene === "fight" ? startGame(true) : undefined;
  let played = 0;
  /** Draws the next frame and returns its number of draw calls. `passed` is in seconds. */
  const step = (passed: number): number => {
    played += passed;
    const time = FIRST_MOMENT + played;
    if (level.scene === "largeMap") {
      const camera = { ...CAMERA, target: [TRIP_START[0] + played * TRIP_SPEED, TRIP_START[1], CAMERA.target[2]] as const };
      return renderer.draw(camera, { actors: [], footprints: [] }, time, width, height).drawCalls;
    }
    if (["cemetery", "otherWorld", "turnedGround"].includes(level.scene)) {
      const along = Math.min(PATH_START + played * PATH_SPEED, PATH_LENGTH), [x, y] = onPath(along);
      const camera = { ...lowerCamera(CAMERA, file?.overlooks ?? [], [x, y]), target: [x, y, heightAt(x, y) + CAMERA.target[2]] as const };
      const turned = crossing && { world: crossing.otherWorld, at: onPath(along + turning.ahead), radius: turning.radius, loose: 0 };
      return renderer.draw(camera, { actors: [], footprints: [], ...(turned && { turned }) }, time, width, height).drawCalls;
    }
    if (!game) return draw(time, width, height).drawCalls;
    game.advance(passed, playAlone(played), width / height);
    return renderer.draw(game.camera, game.moment(time), time, width, height).drawCalls;
  };
  try {
    const frames = async (length: number) => {
      const times: number[] = [], work: number[] = [], ends: number[] = [], start = await nextFrame();
      let before = start, drawCalls = 0, passed = 0;
      while (before - start < length * 1000 || times.length < fewestFrames) {
        const begin = performance.now();
        drawCalls = step(passed);
        work.push(performance.now() - begin);
        const now = await nextFrame();
        if (document.hidden) throw new InterruptedError();
        times.push(now - before);
        ends.push(now - start);
        passed = (now - before) / 1000;
        before = now;
      }
      const pauses = times.map((length, i) => ({ length, after: ends[i]! / 1000 })).sort((a, b) => b.length - a.length).slice(0, PAUSES);
      return { times, work, drawCalls, pauses };
    };
    await frames(seconds / 4); // the first frames prepare the ground and are slower
    const { times, work, drawCalls, pauses } = await frames(seconds);

    // The screen limits the frame rate. To see how much room is left, time single frames from start to finish.
    const drawTimes: number[] = [], start = performance.now();
    while (performance.now() - start < seconds * 250 || drawTimes.length < fewestFrames) {
      await nextFrame();
      if (document.hidden) throw new InterruptedError();
      renderer.finish();
      const begin = performance.now();
      step(1 / 60);
      renderer.finish();
      drawTimes.push(performance.now() - begin);
    }
    return {
      level, ...measureSmoothness(times), slowWork: measureSmoothness(work).slowFrame, drawTime: median(drawTimes),
      drawCalls, pauses, card: renderer.card,
    };
  } finally {
    renderer.release();
  }
}

function describe({ level, framesPerSecond, slowFrame, slowWork, pauses, drawTime, drawCalls }: Result): readonly (readonly [string, string])[] {
  const number = (value: number, digits: number) =>
    value.toLocaleString(language, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return [
    [say("framesPerSecond"), `${number(framesPerSecond, 0)} (${say("target")} ${level.target})`],
    [say("slowFrame"), `${number(slowFrame, 1)} ms`],
    [say("slowWork"), `${number(slowWork, 1)} ms`],
    [say("pauses"), pauses.map(({ after, length }) => `${number(length, 0)} ms (${number(after, 1)} s)`).join(", ")],
    [say("drawTime"), `${number(drawTime, 1)} ms`],
    [say("drawCalls"), number(drawCalls, 0)],
  ];
}

function show(results: readonly Result[]): void {
  const heading = ({ level }: Result) => `${say(level.name)}, ${say(level.scene)}, ${level.size.join(" × ")}`;
  report.replaceChildren(...results.map((result) => {
    const section = document.createElement("section"), title = document.createElement("h2");
    const list = document.createElement("dl");
    title.textContent = heading(result);
    for (const [name, value] of describe(result)) {
      const term = document.createElement("dt"), detail = document.createElement("dd");
      term.textContent = name;
      detail.textContent = value;
      list.append(term, detail);
    }
    section.append(title, list);
    return section;
  }));
  const origin = [
    `${say("graphicsCard")}: ${results[0]!.card}`, `${say("browser")}: ${navigator.userAgent}`, `${say("version")}: ${version}`,
  ];
  report.append(...origin.map((line) => {
    const paragraph = document.createElement("p");
    paragraph.textContent = line;
    return paragraph;
  }));
  const lines = results.flatMap((result) =>
    [heading(result), ...describe(result).map(([name, value]) => `- ${name}: ${value}`)]);
  copy.onclick = async () => {
    await navigator.clipboard.writeText([...lines, ...origin].join("\n"));
    copy.textContent = say("copied");
  };
  copy.textContent = say("copyResults");
  copy.hidden = false;
}

async function run(): Promise<void> {
  button.disabled = true;
  copy.hidden = true;
  report.replaceChildren();
  status.textContent = say("loading");
  try {
    const [models, largeMap, autumn, cemetery, envers] = await Promise.all([
      loadModels(), loadTestArea(), loadModels("autumn"), loadFirstLook(), loadFirstLook("-envers"),
    ]), results: Result[] = [];
    const scenes: Readonly<Record<Level["scene"], Scene>> = {
      cemetery: { models: autumn, file: cemetery }, otherWorld: { models: autumn, file: envers },
      turnedGround: { models: autumn, file: envers, across: cemetery }, largeMap: { models, file: largeMap }, quietStreet: { models }, fight: { models },
    };
    for (const level of levels) {
      status.textContent = `${say("measuring")} ${results.length + 1}/${levels.length}`;
      await nextFrame(); // shows the line above before the page is busy
      results.push(await measure(scenes[level.scene], level));
    }
    show(results);
    status.textContent = say("finished");
  } catch (error) {
    if (error instanceof InterruptedError) status.textContent = say("interrupted");
    else {
      status.textContent = say(error instanceof GraphicsUnavailableError ? "graphicsUnavailable" : "loadingFailed");
      console.error(error);
    }
  } finally {
    stage.replaceChildren();
    button.disabled = false;
  }
}

document.documentElement.lang = language;
document.title = find("h1").textContent = say("speedTest");
find("#explanation").textContent = say("speedTestExplanation");
button.textContent = say("startTest");
status.textContent = `${say("version")}: ${version}`;
button.addEventListener("click", () => void run());
button.disabled = false;
