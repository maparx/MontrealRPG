import { type Smoothness, measureSmoothness, median } from "../core/frame-times.ts";
import { chooseLanguage, text } from "../app/text.ts";
import { type Models, loadModels, openStreet } from "../app/street.ts";
import { GraphicsUnavailableError } from "../engine/gl.ts";
import { type Detail, HIGH_DETAIL, LOW_DETAIL } from "../engine/look.ts";

// Measures how fast the street corner is drawn. Every device draws pictures of the same size, so results compare.

interface Level {
  readonly name: "computerQuality" | "phoneQuality";
  readonly detail: Detail;
  readonly size: readonly [number, number];
  /** Frames per second, from the budgets in docs/plans/custom-engine.md. */
  readonly target: number;
}

interface Result extends Smoothness {
  readonly level: Level;
  /** Milliseconds to draw one frame when nothing else waits. */
  readonly drawTime: number;
  readonly drawCalls: number;
  readonly card: string;
}

const LEVELS: readonly Level[] = [
  { name: "phoneQuality", detail: LOW_DETAIL, size: [1600, 900], target: 30 },
  { name: "computerQuality", detail: HIGH_DETAIL, size: [1920, 1080], target: 60 },
];
const FIRST_MOMENT = 10; // seconds. The figure walks past the fire and has left prints
const FEWEST_FRAMES = 3;

const language = chooseLanguage(navigator.languages);
const say = (key: Parameters<typeof text>[1]) => text(language, key);
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const button = find<HTMLButtonElement>("#start"), copy = find<HTMLButtonElement>("#copy");
const stage = find("#stage"), status = find("#status"), report = find("#report");
// `?seconds=1` makes the test shorter, for automatic checks.
const seconds = Number(new URLSearchParams(location.search).get("seconds") ?? 8);

class InterruptedError extends Error {}

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

async function measure(models: Models, level: Level): Promise<Result> {
  const canvas = document.createElement("canvas");
  stage.replaceChildren(canvas);
  const { renderer, draw } = openStreet(canvas, models, level.detail);
  try {
    const frames = async (length: number) => {
      const times: number[] = [], start = await nextFrame();
      let before = start, drawCalls = 0;
      while (before - start < length * 1000 || times.length < FEWEST_FRAMES) {
        drawCalls = draw(FIRST_MOMENT + (before - start) / 1000, ...level.size).drawCalls;
        const now = await nextFrame();
        if (document.hidden) throw new InterruptedError();
        times.push(now - before);
        before = now;
      }
      return { times, drawCalls };
    };
    await frames(seconds / 4); // the first frames prepare the ground and are slower
    const { times, drawCalls } = await frames(seconds);

    // The screen limits the frame rate. To see how much room is left, time single frames from start to finish.
    const drawTimes: number[] = [], start = performance.now();
    while (performance.now() - start < seconds * 250 || drawTimes.length < FEWEST_FRAMES) {
      await nextFrame();
      if (document.hidden) throw new InterruptedError();
      renderer.finish();
      const begin = performance.now();
      draw(FIRST_MOMENT + (begin - start) / 1000, ...level.size);
      renderer.finish();
      drawTimes.push(performance.now() - begin);
    }
    return { level, ...measureSmoothness(times), drawTime: median(drawTimes), drawCalls, card: renderer.card };
  } finally {
    renderer.release();
  }
}

function describe({ level, framesPerSecond, slowFrame, drawTime, drawCalls }: Result): readonly (readonly [string, string])[] {
  const number = (value: number, digits: number) =>
    value.toLocaleString(language, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return [
    [say("framesPerSecond"), `${number(framesPerSecond, 0)} (${say("target")} ${level.target})`],
    [say("slowFrame"), `${number(slowFrame, 1)} ms`],
    [say("drawTime"), `${number(drawTime, 1)} ms`],
    [say("drawCalls"), number(drawCalls, 0)],
  ];
}

function show(results: readonly Result[]): void {
  const heading = ({ level }: Result) => `${say(level.name)}, ${level.size.join(" × ")}`;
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
  const card = document.createElement("p");
  card.textContent = `${say("graphicsCard")}: ${results[0]!.card}`;
  report.append(card);
  const lines = results.flatMap((result) =>
    [heading(result), ...describe(result).map(([name, value]) => `- ${name}: ${value}`)]);
  copy.onclick = async () => {
    await navigator.clipboard.writeText([...lines, card.textContent].join("\n"));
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
    const models = await loadModels(), results: Result[] = [];
    for (const level of LEVELS) {
      status.textContent = `${say("measuring")} ${results.length + 1}/${LEVELS.length}`;
      await nextFrame(); // shows the line above before the page is busy
      results.push(await measure(models, level));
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
button.addEventListener("click", () => void run());
button.disabled = false;
