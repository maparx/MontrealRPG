import { describe, expect, test } from "vitest";
import lamps from "../content/looks/lamps.json";
import winterDay from "../content/looks/winter-day.json";
import figures from "../content/models/figures.json";
import sounds from "../content/sounds/sounds.json";
import { type Ear, hear } from "../src/core/hearing.ts";
import { seededRandom } from "../src/core/random.ts";
import { type SoundRecipe, synthesize } from "../src/core/synth.ts";
import { createView } from "../src/engine/view.ts";

const RATE = 48_000;
const recipes = sounds as unknown as Record<string, SoundRecipe>;
const loudness = (samples: Float32Array) => Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);

describe.each(Object.entries(recipes))("the sound %s", (_, recipe) => {
  const samples = synthesize(recipe, RATE, seededRandom(1));

  test("can be heard and does not distort", () => {
    const peak = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    expect(peak).toBeGreaterThan(0.05);
    expect(peak).toBeLessThan(0.95);
  });

  if (recipe.loop !== undefined) {
    test("repeats without a click or a gap", () => {
      const jump = Math.abs(samples[0]! - samples.at(-1)!);
      let largest = 0;
      for (let i = 1; i < samples.length; i++) largest = Math.max(largest, Math.abs(samples[i]! - samples[i - 1]!));
      expect(jump).toBeLessThanOrEqual(largest);
      const part = RATE / 4, seam = Float32Array.from([...samples.subarray(-part), ...samples.subarray(0, part)]);
      expect(loudness(seam)).toBeGreaterThan(loudness(samples) * 0.4);
    });
  } else {
    test("starts and ends in silence", () => {
      expect(Math.abs(samples[0]!)).toBeLessThan(0.01);
      expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.01);
    });
  }
});

test("every sound that the content names exists", () => {
  const { walk, attack } = figures.warrior.clips;
  const lampSounds = Object.values(lamps).flatMap((lamp) => ("sound" in lamp ? [lamp.sound] : []));
  for (const name of [winterDay.sound, walk.sound, attack.sound, ...lampSounds]) expect(recipes).toHaveProperty(name);
});

test("a sound is softer from afar, gone far away, and comes from its side of the screen", () => {
  const camera = { target: [3, 4, 0], distance: 20, pitch: 0.9, yaw: Math.PI / 4, fieldOfView: 0.5 } as const;
  const { right } = createView(camera, 1.6);
  const ear: Ear = { at: [3, 4], right: camera.yaw + Math.PI / 2 };
  const beside = (metres: number) => hear(ear, [3 + right[0] * metres, 4 + right[1] * metres]);
  expect(beside(0)).toEqual({ loudness: 1, side: 0 });
  expect(beside(3).loudness).toBeGreaterThan(beside(9).loudness);
  expect(beside(40).loudness).toBe(0);
  expect(beside(6).side).toBeCloseTo(0.4);
  expect(beside(-6).side).toBeCloseTo(-0.4);
});
