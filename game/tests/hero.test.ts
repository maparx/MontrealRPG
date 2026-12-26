import { describe, expect, test } from "vitest";
import numbers from "../content/balance/hero.json";
import obstacleSizes from "../content/models/obstacles.json";
import streetCorner from "../content/places/street-corner.json";
import { keyDirection, stickDirection } from "../src/app/controls.ts";
import { Game, type Stride } from "../src/app/game.ts";
import { type PlaceFile, readGround } from "../src/core/place.ts";
import { CELL } from "../src/core/units.ts";
import type { Camera } from "../src/engine/look.ts";
import { type Hero, type Wish, stepHero } from "../src/rules/hero.ts";
import { type Obstacles, type Spot, slide } from "../src/rules/obstacles.ts";

// An open square of 12 by 12 cells with a house of 2 by 2 in the middle, and a barrel.
const file = {
  ground: { legend: { s: "stone" }, outside: "stone", rows: Array(12).fill("s".repeat(12)) },
  models: [{ model: "house", at: [5 * CELL, 5 * CELL] }], scatter: { seed: 1, wildSurfaces: [], rules: [] },
} as PlaceFile;
const obstacles: Obstacles = { grid: readGround(file, () => [2, 2]), round: [{ at: [3, 10], radius: 0.4 }] };
const start: Hero = { at: [3, 3], turn: 0, speed: 0, walked: 0 };
const run = (hero: Hero, wish: Wish, seconds: number, step = 1 / 60) => {
  for (let i = 0; i < Math.round(seconds / step); i++) hero = stepHero(hero, wish, step, obstacles, numbers);
  return hero;
};

describe("the hero", () => {
  test("reaches full speed soon, stops soon, and turns the way it walks", () => {
    const running = run(start, { direction: [0, 1] }, 1);
    expect(running.speed).toBeCloseTo(numbers.speed);
    expect(running.turn).toBeCloseTo(Math.PI / 2);
    const stopped = run(running, {}, numbers.startTime + 0.05);
    expect(stopped.speed).toBe(0);
    expect(stopped.at[1] - running.at[1]).toBeLessThan(0.4);
  });

  test("walks slowly with a stick that is tilted a little", () => {
    expect(run(start, { direction: [0.5, 0] }, 1).speed).toBeCloseTo(numbers.speed / 2);
  });

  test("stops on a goal without running past it", () => {
    let hero = start;
    for (let i = 0; i < 120; i++) {
      hero = run(hero, { goal: [5, 3] }, 1 / 60);
      expect(hero.at[0]).toBeLessThanOrEqual(5 + 1e-6);
    }
    expect(hero.at[0]).toBeCloseTo(5, 1);
  });

  test("turns the short way round", () => {
    const { turn } = run({ ...start, turn: 3 }, { direction: [Math.cos(-3), Math.sin(-3)] }, 1 / 60);
    expect(turn).toBeGreaterThan(3);
  });

  test("gets to the same spot with small and large steps of time", () => {
    const fine = run(start, { direction: [0, 1] }, 1, 1 / 120), coarse = run(start, { direction: [0, 1] }, 1, 1 / 30);
    expect(Math.abs(fine.at[1] - coarse.at[1])).toBeLessThan(0.1);
  });

  test("steps around a barrel or a lamp that is exactly in the way to its goal", () => {
    for (const from of [[1, 10], [3, 12], [1.5, 8.5]] as const) {
      const goal: Spot = [6 - from[0], 20 - from[1]], { at } = run({ ...start, at: from }, { goal }, 3);
      expect(Math.hypot(at[0] - goal[0], at[1] - goal[1])).toBeLessThan(0.1);
    }
  });

  test("stands still against a wall instead of running on the spot", () => {
    const hero = run({ ...start, at: [5.5, 7] }, { direction: [1, 0] }, 1);
    expect(hero.at[0]).toBeCloseTo(5 * CELL - numbers.radius, 3);
    expect(hero.speed).toBeCloseTo(0, 3);
  });
});

describe("obstacles", () => {
  const isFree = ([x, y]: Spot) => {
    const awayX = Math.max(5 * CELL - x, x - 7 * CELL, 0), awayY = Math.max(5 * CELL - y, y - 7 * CELL, 0);
    return Math.hypot(awayX, awayY) > numbers.radius - 1e-3 && Math.hypot(x - 3, y - 10) > 0.4 + numbers.radius - 1e-3
      && Math.min(x, y) > numbers.radius - 1e-3 && Math.max(x, y) < 12 * CELL - numbers.radius + 1e-3;
  };

  test("nothing walks through walls, barrels or the edge of the map, from any side or at any speed", () => {
    for (let i = 0; i < 64; i++) {
      const angle = (i / 64) * Math.PI * 2;
      for (const far of [0.05, 1, 30]) {
        let at: Spot = [3, 3];
        for (let step = 0; step < 40; step++) {
          at = slide(obstacles, at, [Math.cos(angle) * far, Math.sin(angle) * far], numbers.radius);
          expect(isFree(at)).toBe(true);
        }
      }
    }
  });

  test("a slanted move slides along a wall", () => {
    const [x, y] = slide(obstacles, [5 * CELL - numbers.radius, 6.5], [1, 1], numbers.radius);
    expect(x).toBeCloseTo(5 * CELL - numbers.radius, 3);
    expect(y).toBeCloseTo(7.5, 3);
  });

  test("the hero of the street corner starts on a free spot", () => {
    const place = streetCorner as unknown as PlaceFile, sizes: Readonly<Record<string, number>> = obstacleSizes;
    const houses: Record<string, [number, number]> = {
      "row-house": [6, 6], "corner-house": [7, 6], "end-house": [5, 6], "side-house": [6, 7],
    };
    const round = place.models.flatMap(({ model, at }) => (sizes[model] ? [{ at, radius: sizes[model] }] : []));
    const at = streetCorner.hero.at as [number, number];
    const free = slide({ grid: readGround(place, (model) => houses[model]), round }, at, [0, 0], numbers.radius);
    expect(free).toEqual(at);
  });
});

describe("controls", () => {
  test("keys add up, cancel out, and are not faster slanted", () => {
    expect(keyDirection(["KeyW"])).toEqual([0, 1]);
    expect(keyDirection(["KeyA", "ArrowRight"])).toBeUndefined();
    expect(Math.hypot(...keyDirection(["KeyW", "KeyD", "ArrowUp"])!)).toBeCloseTo(1);
    expect(keyDirection(["KeyM"])).toBeUndefined();
  });

  test("a stick at rest does nothing, and a full tilt is full speed", () => {
    expect(stickDirection(0.1, -0.1)).toBeUndefined();
    expect(stickDirection(0, -1)![1]).toBeCloseTo(1);
  });
});

describe("the game", () => {
  const stride: Stride = {
    figure: "knight", length: 0.8, speed: 3.15, foot: { length: 0.3, width: 0.2 }, sound: "step",
    steps: [{ time: 0.16, side: 0.1 }, { time: 0.56, side: -0.1 }],
  };
  const view: Camera = { target: [0, 0, 0.6], distance: 23, pitch: 0.93, yaw: Math.PI / 4, fieldOfView: 0.5 };
  const create = () => new Game({ at: [3, 3], turn: 0 }, obstacles, numbers, stride, view);
  const play = (game: Game, seconds: number, held: Parameters<Game["advance"]>[1], frame = 1 / 60) => {
    let feet = 0;
    for (let i = 0; i < Math.round(seconds / frame); i++) feet += game.advance(frame, held, 1.6).length;
    return feet;
  };

  test("up on the screen leads away from the camera, and the camera follows", () => {
    const game = create();
    play(game, 1, { direction: [0, -1] });
    const { at } = game.hero, { target } = game.camera;
    expect(at[0]).toBeGreaterThan(5);
    expect(at[1]).toBeCloseTo(at[0]);
    play(game, 1.5, {});
    expect(Math.hypot(game.hero.at[0] - game.camera.target[0], game.hero.at[1] - game.camera.target[1])).toBeLessThan(0.01);
    expect(target[0]).toBeGreaterThan(4);
  });

  test("runs equally far at 30 and at 144 frames per second", () => {
    const slow = create(), fast = create();
    play(slow, 1, { direction: [1, 0] }, 1 / 30);
    play(fast, 1, { direction: [1, 0] }, 1 / 144);
    expect(slow.hero.at[1]).toBeCloseTo(fast.hero.at[1], 1);
  });

  test("a click leads to its spot, and letting go after a long press stops", () => {
    const clicked = create(), held = create();
    // A slow computer can draw several frames between press and release. It is a click all the same.
    play(clicked, 0.2, { point: [0, -0.3] }, 1 / 10);
    clicked.advance(1 / 10, { point: [0, -0.3], tapped: true }, 1.6);
    play(clicked, 2, {});
    expect(Math.hypot(clicked.hero.at[0] - 3, clicked.hero.at[1] - 3)).toBeGreaterThan(1.5);
    expect(clicked.hero.speed).toBeCloseTo(0, 1);
    play(held, 0.5, { point: [0, -0.9] });
    play(held, 0.3, {});
    const { at } = held.hero;
    play(held, 0.5, {});
    expect(held.hero.at).toEqual(at);
  });

  test("gives up on a goal inside a house", () => {
    const game = new Game({ at: [5.5, 7.5], turn: 0 }, obstacles, numbers, stride, view);
    game.advance(1 / 60, { point: [-0.05, -0.2], tapped: true }, 1.6);
    play(game, 3, {});
    expect(game.hero.speed).toBeCloseTo(0, 3);
  });

  test("each step leaves one print, by turns left and right", () => {
    const game = create(), feet = play(game, 1.5, { direction: [0, -1] });
    expect(feet).toBeGreaterThanOrEqual(3);
    const { footprints } = game.moment(0);
    expect(footprints).toHaveLength(feet);
    const sides = footprints.map(({ at }) => Math.sign(at[1] - at[0]));
    for (let i = 1; i < sides.length; i++) expect(sides[i]).toBe(-sides[i - 1]!);
  });
});
