import { expect, test } from "vitest";
import numbers from "../content/balance/story.json";
import en from "../content/text/chapter.en.json";
import fr from "../content/text/chapter.fr.json";
import { readSave } from "../src/app/save.ts";
import type { Spot } from "../src/rules/obstacles.ts";
import { NOTHING_DONE, SILENCE, type Speech, type StoryPlace, mark, stepSpeech, thingNear } from "../src/rules/story.ts";

const place: StoryPlace = {
  finds: [{ id: "note", at: [0, 0] }, { id: "book", at: [1, 0] }], gates: [{ id: "gate", at: [5, 0], turn: 0, needs: "note" }],
  voices: [{ id: "hello", at: [0, 0], reach: 2 }, { id: "bye", at: [10, 0], reach: 2 }],
};

test("the button is for the nearest thing within reach, and an open gate needs none", () => {
  expect(thingNear(place, NOTHING_DONE, [0.7, 0], 1.9)).toMatchObject({ find: { id: "book" } });
  expect(thingNear(place, NOTHING_DONE, [0, 3], 1.9)).toBeUndefined();
  expect(thingNear(place, NOTHING_DONE, [5, 1], 1.9)).toMatchObject({ gate: { id: "gate" } });
  expect(thingNear(place, mark(NOTHING_DONE, "opened", "gate"), [5, 1], 1.9)).toBeUndefined();
});

test("marking twice counts once", () => {
  const once = mark(NOTHING_DONE, "found", "note");
  expect(once.found).toEqual(["note"]);
  expect(mark(once, "found", "note")).toBe(once);
});

test("a voice speaks once, line by line, and lets another finish first", () => {
  const texts: Record<string, string[]> = { hello: ["One.", "A line that is long enough to take its own time to read, by its letters."], bye: ["Three."] };
  let speech: Speech = SILENCE, progress = NOTHING_DONE;
  const step = (hero: Spot, seconds: number) => {
    const next = stepSpeech(speech, place, progress, hero, (id) => texts[id]!, seconds, numbers);
    speech = next.speech;
    if (next.id) progress = mark(progress, "heard", next.id);
    return speech.lines[0];
  };
  expect(step([20, 20], 0.1)).toBeUndefined();
  expect(step([1, 0], 0.1)).toBe("One.");
  expect(step([10, 0], 1)).toBe("One.");
  expect(step([10, 0], numbers.shortest)).toBe(texts["hello"]![1]);
  expect(step([10, 0], numbers.shortest)).toBe(texts["hello"]![1]);
  expect(step([10, 0], texts["hello"]![1]!.length / numbers.pace)).toBe("Three.");
  expect(step([1, 0], numbers.shortest)).toBeUndefined();
});

test("French and English have the same lines, all filled in", () => {
  for (const [id, lines] of Object.entries(en.voices)) expect(fr.voices[id as keyof typeof fr.voices].length, id).toBe(lines.length);
  const all = [en, fr].flatMap(({ finds, voices, gates }) => [...Object.values(finds).flatMap(({ title, text }) => [title, ...text.split("\n")]), ...Object.values(voices).flat(), ...Object.values(gates)]);
  for (const line of all) expect(line.trim()).not.toBe("");
});

const save = { version: 1, place: "here", at: [1, 2], turn: 0.5, canTurn: true, progress: { found: ["note"], opened: [], heard: ["hello"] } };
const isPlace = (name: string) => name === "here";

test("a save is read back as it was", () => {
  expect(readSave(JSON.stringify(save), isPlace)).toEqual(save);
});

test.each([
  ["nothing", null], ["no JSON", "{"], ["a list", "[]"], ["null", "null"],
  ...Object.entries({ "another version": { version: 2 }, "an unknown place": { place: "there" }, "half a spot": { at: [1] }, "no number": { at: [1, null] }, "no turn": { turn: "left" }, "a broken list": { progress: { found: "note" } } })
    .map(([name, change]) => [name, JSON.stringify({ ...save, ...change })]),
] as [string, string | null][])("%s counts as no save", (_, text) => {
  expect(readSave(text, isPlace)).toBeUndefined();
});
