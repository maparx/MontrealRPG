import type { Spot } from "./obstacles.ts";

// See `docs/design/systems/reading-and-saving.md`.

/** Something to read. Its text has the same name. */
export interface Find {
  readonly id: string;
  readonly at: Spot;
}

/** A gate that the hero opens once. Until then it stops everybody. */
export interface Gate {
  readonly id: string;
  readonly at: Spot;
  readonly turn: number;
  /** What the hero has to find first. */
  readonly needs?: string;
}

/** A spot where the loudspeakers begin to speak, once. */
export interface Voice {
  readonly id: string;
  readonly at: Spot;
  /** Metres. */
  readonly reach: number;
}

/** What a place has to read, open and hear. */
export interface StoryPlace {
  readonly finds?: readonly Find[];
  readonly gates?: readonly Gate[];
  readonly voices?: readonly Voice[];
}

/** What the hero has done so far, by the names of the things. */
export interface Progress {
  readonly found: readonly string[];
  readonly opened: readonly string[];
  readonly heard: readonly string[];
}

export const NOTHING_DONE: Progress = { found: [], opened: [], heard: [] };

const away = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** What a press of the button would do here: the nearest thing to read, or a gate that is still closed. */
export function thingNear({ finds = [], gates = [] }: StoryPlace, { opened }: Progress, hero: Spot, reach: number): { find: Find } | { gate: Gate } | undefined {
  const things = [...finds.map((find) => ({ find, at: find.at })), ...gates.filter(({ id }) => !opened.includes(id)).map((gate) => ({ gate, at: gate.at }))];
  return things.filter(({ at }) => away(at, hero) < reach).sort((a, b) => away(a.at, hero) - away(b.at, hero))[0];
}

/** Adds a name to one of the lists, once. */
export const mark = (progress: Progress, list: keyof Progress, id: string): Progress =>
  (progress[list].includes(id) ? progress : { ...progress, [list]: [...progress[list], id] });

export interface SpeechNumbers {
  /** Letters that a slow reader reads in a second. */
  readonly pace: number;
  /** Seconds that even a short line stays. */
  readonly shortest: number;
}

/** What the loudspeakers say now, and what they will say next. */
export interface Speech {
  readonly lines: readonly string[];
  /** Seconds since the first of them began. */
  readonly passed: number;
}

export const SILENCE: Speech = { lines: [], passed: 0 };

/** Moves the speech on. `id` names a voice that begins in this step. What is being said is finished first. */
export function stepSpeech(
  { lines, passed }: Speech, { voices = [] }: StoryPlace, { heard }: Progress, hero: Spot, textOf: (id: string) => readonly string[], seconds: number, { pace, shortest }: SpeechNumbers,
): { readonly speech: Speech; readonly id?: string } {
  const [line, ...rest] = lines, now = passed + seconds;
  const left = line === undefined ? SILENCE : now < Math.max(line.length / pace, shortest) ? { lines, passed: now } : { lines: rest, passed: 0 };
  const voice = voices.find(({ id, at, reach }) => !heard.includes(id) && away(at, hero) < reach);
  return voice ? { speech: { ...left, lines: [...left.lines, ...textOf(voice.id)] }, id: voice.id } : { speech: left };
}
