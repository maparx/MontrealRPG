import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import figures from "../content/models/figures.json";
import { type Pace, animateExplorer, stepsTaken, strideLength } from "../src/app/stride.ts";
import { clipLength, movePoint, poseFigure, restingBones } from "../src/core/animation.ts";
import { importFigure } from "../src/tools/import-figure.ts";

const { file, clips } = figures.civilian;
const civilian = importFigure(readFileSync(new URL(`../assets/${file}`, import.meta.url)), figures.civilian);
const paces: Pace[] = ([["walk", 1.2], ["run", 3.6], ["sprint", 5.4]] as const).map(([clip, at]) =>
  ({ clip, at, length: clipLength(civilian.clips[clip]!), speed: clips[clip].speed, steps: clips[clip].steps }));
const running = { endedFor: Infinity };

describe("the civilian", () => {
  test.each(paces)("puts the right foot under the body at each step of $clip", ({ clip, steps }) => {
    const rest = restingBones(civilian), pose = new Float32Array(civilian.parents.length * 12);
    for (const { time, side } of steps) {
      poseFigure(civilian, [{ clip, time, weight: 1 }], pose);
      const find = (name: string) => { const bone = civilian.boneNames.indexOf(name); return movePoint(pose, bone, rest[bone]!); };
      const down = find(side > 0 ? "foot_l" : "foot_r"), up = find(side > 0 ? "foot_r" : "foot_l");
      expect(down[2]).toBeLessThan(up[2]);
      expect(down[2]).toBeLessThan(0.2);
      expect(Math.abs(down[0] - find("pelvis")[0])).toBeLessThan(0.2);
    }
  });

  test("keeps its feet in step when it goes from walking to sprinting", () => {
    let stride = 0, sides: number[] = [];
    for (let i = 0; i < 300; i++) {
      const speed = 0.5 + (i / 300) * 4.9, next = stride + speed / 60 / strideLength(speed, paces);
      sides = sides.concat(stepsTaken(stride, next, speed, paces).map(({ side }) => Math.sign(side)));
      stride = next;
    }
    expect(sides.length).toBeGreaterThan(8);
    sides.slice(1).forEach((side, i) => expect(side).toBe(-sides[i]!));
  });

  test("blends its movements without a jump", () => {
    const weights = (speed: number, burst: Parameters<typeof animateExplorer>[4]) =>
      Object.fromEntries(animateExplorer(speed, 0.3, paces, 0, burst).map(({ clip, weight }) => [clip, weight]));
    expect(weights(0, running)).toEqual({ idle: 1 });
    expect(weights(3.6, running)).toEqual({ run: 1 });
    expect(weights(5.4, running)).toEqual({ sprint: 1 });
    expect(weights(3.6, { for: 0.2 })).toEqual({ dash: 1 });
    let before = weights(0, running);
    for (let speed = 0.02; speed < 6; speed += 0.02) {
      const now = weights(speed, running);
      expect(Object.values(now).reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1);
      for (const clip of new Set([...Object.keys(before), ...Object.keys(now)])) expect(Math.abs((now[clip] ?? 0) - (before[clip] ?? 0))).toBeLessThan(0.05);
      before = now;
    }
  });
});
