import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import figures from "../content/models/figures.json";
import corner from "../content/places/street-corner.json";
import { type Gait, moveStandIn, standInFootprints } from "../src/app/stand-in.ts";
import { type Motion, clipLength, poseFigure } from "../src/core/animation.ts";
import { type Figure, decodeFigure, encodeFigure } from "../src/core/figure.ts";
import { importFigure } from "../src/tools/import-figure.ts";

const REST = 1; // seconds that the stand-in waits before and after it attacks

const file = readFileSync(new URL(`../assets/${figures.warrior.file}`, import.meta.url));
const warrior = importFigure(file, figures.warrior);

/** Where the pose puts every point of the figure. */
function movePoints(figure: Figure, motions: readonly Motion[]): Float32Array {
  const pose = new Float32Array(figure.parents.length * 12);
  poseFigure(figure, motions, pose);
  const { positions, bones, weights } = figure.mesh;
  return Float32Array.from(positions, (_, i) => {
    const point = Math.floor(i / 3), row = (i % 3) * 4;
    let sum = 0;
    for (let k = point * 4; k < point * 4 + 4; k++) {
      const at = bones[k]! * 12 + row;
      const [a, b, c, d] = pose.subarray(at, at + 4);
      const moved = a! * positions[point * 3]! + b! * positions[point * 3 + 1]! + c! * positions[point * 3 + 2]! + d!;
      sum += (moved * weights[k]!) / 255;
    }
    return sum;
  });
}

function averageAxis(points: Float32Array, axis: number, figure: Figure, bone: string): number {
  const number = figure.boneNames.indexOf(bone);
  let sum = 0, count = 0;
  for (let point = 0; point < points.length / 3; point++) {
    if (figure.mesh.bones[point * 4] !== number) continue;
    sum += points[point * 3 + axis]!;
    count++;
  }
  return sum / count;
}

function largestGap(a: Float32Array, b: Float32Array): number {
  return a.reduce((most, value, i) => Math.max(most, Math.abs(value - b[i]!)), 0);
}

describe("the imported warrior", () => {
  const standing = movePoints(warrior, [{ clip: "idle", time: 0, weight: 1 }]);

  test("stands on the ground, is as tall as a person and faces x", () => {
    const head = warrior.boneNames.indexOf("head");
    let low = Infinity, high = -Infinity;
    for (let i = 2; i < standing.length; i += 3) {
      low = Math.min(low, standing[i]!);
      // The sword reaches higher than the helmet.
      if (warrior.mesh.bones[Math.floor(i / 3) * 4] === head) high = Math.max(high, standing[i]!);
    }
    expect(low).toBeCloseTo(0, 1);
    expect(high).toBeGreaterThan(1.7);
    expect(high).toBeLessThan(2.1);
    expect(averageAxis(standing, 0, warrior, "ball_l")).toBeGreaterThan(0);
    expect(averageAxis(standing, 1, warrior, "hand_l")).toBeGreaterThan(averageAxis(standing, 1, warrior, "hand_r"));
  });

  test("holds the sword with both hands while it attacks", () => {
    for (const time of [0, 0.2, 0.4, 0.6, 0.8]) {
      const points = movePoints(warrior, [{ clip: "attack", time, weight: 1 }]);
      const gap = [0, 1, 2].map((axis) => averageAxis(points, axis, warrior, "hand_l") - averageAxis(points, axis, warrior, "hand_r"));
      expect(Math.hypot(...gap)).toBeLessThan(0.35);
    }
  });

  test("survives being written to our own file and read back", () => {
    expect(decodeFigure(encodeFigure(warrior).buffer as ArrayBuffer)).toEqual(warrior);
  });

  test("lists parents before their children, so one pass places every bone", () => {
    warrior.parents.forEach((parent, bone) => expect(parent).toBeLessThan(bone));
  });
});

describe("the pictures of a figure", () => {
  const fiend = importFigure(readFileSync(new URL(`../assets/${figures.fiend.file}`, import.meta.url)), figures.fiend);

  test("hold bumps and metal, and glow only where the file has it", () => {
    expect(Object.keys(warrior.pictures).sort()).toEqual(["bumps", "colour", "surface"]);
    expect(Object.keys(fiend.pictures).sort()).toEqual(["bumps", "colour", "glow", "surface"]);
    for (const { bytes, type } of Object.values(fiend.pictures)) {
      expect(type).toBe("image/jpeg");
      expect([...bytes.subarray(0, 2)]).toEqual([0xff, 0xd8]);
    }
  });

  test("a figure without a colour picture is refused", () => {
    const text = new TextDecoder("latin1").decode(file).replace("baseColorTexture", "noneColorTexture");
    const changed = Uint8Array.from(text, (letter) => letter.charCodeAt(0));
    expect(() => importFigure(changed, figures.warrior)).toThrow("colour picture");
  });
});

describe("animation", () => {
  const { walk, attack } = warrior.clips as { walk: NonNullable<Figure["clips"][string]>; attack: typeof walk };

  test("a looping clip starts again without a jump", () => {
    const length = clipLength(walk);
    const end = movePoints(warrior, [{ clip: "walk", time: length - 0.001, weight: 1 }]);
    const start = movePoints(warrior, [{ clip: "walk", time: length + 0.001, weight: 1 }]);
    expect(largestGap(end, start)).toBeLessThan(0.02);
  });

  test("a clip that does not loop holds its first and last pose", () => {
    const at = (time: number) => movePoints(warrior, [{ clip: "attack", time, weight: 1 }]);
    expect(largestGap(at(-1), at(0))).toBe(0);
    expect(largestGap(at(99), at(clipLength(attack)))).toBeLessThan(1e-5);
  });

  test("two motions blend by weight", () => {
    const idle = { clip: "idle", time: 0, weight: 3 }, swing = { clip: "attack", time: 0.4, weight: 0.001 };
    const nearlyIdle = movePoints(warrior, [idle, swing]);
    expect(largestGap(nearlyIdle, movePoints(warrior, [idle]))).toBeLessThan(0.01);
    expect(largestGap(nearlyIdle, movePoints(warrior, [swing]))).toBeGreaterThan(0.2);
  });

  test("an unknown clip or a pose without weight is refused", () => {
    expect(() => movePoints(warrior, [{ clip: "fly", time: 0, weight: 1 }])).toThrow('"fly"');
    expect(() => movePoints(warrior, [])).toThrow("at least one motion");
  });
});

describe("importing a file that the game cannot use", () => {
  test("a file that Git LFS has not downloaded says what to do", () => {
    const pointer = new TextEncoder().encode("version https://git-lfs.github.com/spec/v1\noid sha256:0\nsize 1\n");
    expect(() => importFigure(pointer, figures.warrior)).toThrow("git lfs pull");
  });

  test("a missing clip lists the clips that exist", () => {
    const recipe = { ...figures.warrior, clips: { fly: { source: "Flying", loops: true } } };
    expect(() => importFigure(file, recipe)).toThrow(/"Flying".*attack/);
  });
});

describe("the stand-in on the street corner", () => {
  const standIn = corner.standIns[0]! as unknown as Parameters<typeof moveStandIn>[0];
  const { speed: walkSpeed, steps } = figures.warrior.clips.walk;
  const gait: Gait = {
    attackLength: clipLength(warrior.clips["attack"]!), walkLength: clipLength(warrior.clips["walk"]!), walkSpeed, steps,
    foot: figures.warrior.foot,
  };
  const move = (time: number) => moveStandIn(standIn, gait, time);
  const distance = Math.hypot(standIn.to[0] - standIn.from[0], standIn.to[1] - standIn.from[1]);
  const trip = distance / standIn.speed + gait.attackLength + 2 * REST;

  test("moves without jumps, never faster than its speed, and always has a pose", () => {
    for (let time = 0; time < 30; time += 1 / 60) {
      const before = move(time), after = move(time + 1 / 60);
      expect(Math.hypot(after.at[0] - before.at[0], after.at[1] - before.at[1])).toBeLessThan(standIn.speed / 60 + 1e-6);
      const turn = Math.abs(Math.sin((after.turn - before.turn) / 2));
      expect(turn).toBeLessThan(0.1);
      expect(before.motions.reduce((sum, { weight }) => sum + weight, 0)).toBeCloseTo(1);
    }
  });

  test("faces where it walks, there and back", () => {
    for (const time of [1, trip + 1]) {
      const { at, turn } = move(time), next = move(time + 0.1).at;
      expect(Math.cos(turn) * (next[0] - at[0]) + Math.sin(turn) * (next[1] - at[1])).toBeCloseTo(0.1 * standIn.speed, 3);
    }
  });

  test("leaves a print under the foot that stands on the ground, on the way there and back", () => {
    for (const start of [0, trip]) for (const { time, side } of steps) {
      const moment = start + ((gait.walkLength + time) * walkSpeed) / standIn.speed + 1e-6;
      const { at, turn } = move(moment), newest = standInFootprints(standIn, gait, moment)
        .reduce((a, b) => (a.depth > b.depth ? a : b));
      const [x, y] = [newest.at[0] - at[0], newest.at[1] - at[1]];
      expect(x * Math.cos(turn) + y * Math.sin(turn)).toBeCloseTo(0, 3);
      expect(y * Math.cos(turn) - x * Math.sin(turn)).toBeCloseTo(side, 3);
    }
  });

  test("its prints fill with snow, so their number stops growing", () => {
    expect(standInFootprints(standIn, gait, 0)).toEqual([]);
    const early = standInFootprints(standIn, gait, 100), late = standInFootprints(standIn, gait, 10_000);
    expect(early.length).toBeGreaterThan(20);
    expect(late.length).toBeLessThan(early.length * 1.5);
    for (const { depth } of late) expect(depth).toBeGreaterThan(0);
  });
});
