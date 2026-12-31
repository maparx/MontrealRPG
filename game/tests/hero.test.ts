import { describe, expect, test } from "vitest";
import fightFile from "../content/balance/fight.json";
import movement from "../content/balance/movement.json";
import obstacleSizes from "../content/models/obstacles.json";
import streetCorner from "../content/places/street-corner.json";
import { type Held, keyDirection, stickDirection } from "../src/app/controls.ts";
import { type Look, strikeTime } from "../src/app/animate.ts";
import { Game } from "../src/app/game.ts";
import { project } from "../src/core/matrix.ts";
import { type PlaceFile, readGround } from "../src/core/place.ts";
import { CELL } from "../src/core/units.ts";
import type { Camera } from "../src/engine/look.ts";
import { createView } from "../src/engine/view.ts";
import type { FightNumbers } from "../src/rules/fight.ts";
import { type Obstacles, type Spot, slide } from "../src/rules/obstacles.ts";
import { type Walker, type Wish, stepWalker } from "../src/rules/walker.ts";

const fightNumbers = fightFile as unknown as FightNumbers, numbers = fightNumbers.hero;

// An open square of 12 by 12 cells with a house of 2 by 2 in the middle, and a barrel.
const file = {
  ground: { legend: { s: "stone" }, outside: "stone", rows: Array(12).fill("s".repeat(12)) },
  models: [{ model: "house", at: [5 * CELL, 5 * CELL] }], scatter: { seed: 1, wildSurfaces: [], rules: [] },
} as PlaceFile;
const obstacles: Obstacles = { grid: readGround(file, () => [2, 2]), round: [{ at: [3, 10], radius: 0.4 }] };
const start: Walker = { at: [3, 3], turn: 0, speed: 0, walked: 0 };
const run = (hero: Walker, wish: Wish, seconds: number, step = 1 / 60) => {
  for (let i = 0; i < Math.round(seconds / step); i++) hero = stepWalker(hero, wish, step, obstacles, numbers);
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

  test("everyone at the street corner starts on a free spot", () => {
    const place = streetCorner as unknown as PlaceFile, sizes: Readonly<Record<string, number>> = obstacleSizes;
    const houses: Record<string, [number, number]> = {
      "row-house": [6, 6], "corner-house": [7, 6], "end-house": [5, 6], "side-house": [6, 7],
    };
    const round = place.models.flatMap(({ model, at }) => (sizes[model] ? [{ at, radius: sizes[model] }] : []));
    const grid = readGround(place, (model) => houses[model]);
    for (const at of [streetCorner.hero.at, ...streetCorner.enemies.at] as [number, number][]) {
      expect(slide({ grid, round }, at, [0, 0], fightNumbers.enemy.radius)).toEqual(at);
    }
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
  const look: Look = {
    figure: "warrior", runLength: 0.8, runSpeed: 3.15, foot: { length: 0.3, width: 0.2 },
    steps: [{ time: 0.16, side: 0.1 }, { time: 0.56, side: -0.1 }], strikeAt: 0.58, attackLength: 1.1, flinches: true,
  };
  const paces = [["walk", 1.6, 0.8, 1.2], ["run", 1, 2.7, 3.6], ["sprint", 0.8, 5, 5.4]] as const;
  const explorer: Look = {
    ...look, paces: paces.map(([clip, length, speed, at]) => ({
      clip, length, speed, at, steps: [{ time: length * 0.2, side: 0.1 }, { time: length * 0.7, side: -0.1 }],
    })),
  };
  const view: Camera = { target: [0, 0, 0.6], distance: 23, pitch: 0.93, yaw: Math.PI / 4, fieldOfView: 0.5 };
  const create = (at: Spot = [3, 3], enemies: readonly Spot[] = []) => new Game(
    { at, turn: 0, enemies, obstacles }, fightNumbers, movement, { hero: look, enemy: look }, view,
  );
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

  // The start is on the near side of a gap that leads straight up on the screen. The land under the gap is 5 m lower.
  const wayUp = -Math.SQRT1_2, sides = [[11, 11], [11 + 5.9 * wayUp, 11 + 5.9 * wayUp]] as const;
  const landAt = (x: number, y: number) => (Math.abs((11 - x + 11 - y) * Math.SQRT1_2 - 2.95) < 2 ? -5 : 0);
  const explore = (kind: "dodge" | "dash" = "dash") => new Game(
    { at: sides[0], turn: 0, enemies: [], obstacles: { ...obstacles, round: [] }, landAt, movement: kind, gaps: [{ sides, wide: 5 }] },
    fightNumbers, movement, { hero: explorer, enemy: look }, view,
  );
  const missesLanding = ({ hero: { at } }: Game) => Math.hypot(at[0] - sides[1][0], at[1] - sides[1][1]);

  test("the hero dashes over a gap with the keyboard alone and with the mouse alone, without sinking into it", () => {
    for (const press of [{ direction: [0, 1], strike: true }, { strike: true, aim: [0, 0.4] }] as const) {
      const game = explore();
      let lowest = 0;
      game.advance(1 / 60, press, 1.6);
      for (let i = 0; i < 40; i++) {
        game.advance(1 / 60, {}, 1.6);
        const [{ at, sunk }] = game.moment(0).actors as unknown as [{ at: Spot; sunk: number }];
        lowest = Math.min(lowest, landAt(...at) - sunk);
      }
      expect(missesLanding(game)).toBeLessThan(0.02);
      expect(lowest).toBeGreaterThan(-0.01);
    }
  });

  test("holding the button dashes once, and in Montreal it is only a dodge", () => {
    const game = explore();
    let dashes = 0;
    for (let i = 0; i < 180; i++) dashes += game.advance(1 / 60, { direction: [0, -1], strike: true }, 1.6).filter(({ name }) => name === "dash").length;
    expect(dashes).toBe(1);
    const aside = explore("dodge");
    aside.advance(1 / 60, { direction: [1, 0], strike: true }, 1.6);
    play(aside, 0.5, {});
    // A last step follows, because the body does not stop dead.
    const far = Math.hypot(aside.hero.at[0] - 11, aside.hero.at[1] - 11);
    expect(far).toBeGreaterThan(movement.dodge.far - 0.05);
    expect(far).toBeLessThan(movement.dodge.far + 0.3);
  });

  test("only a dash leaves traces of the body, and they fade within a second", () => {
    const traces = (game: Game) => game.moment(0).actors.flatMap(({ trace }) => trace ?? []);
    const [dash, dodge] = [explore(), explore("dodge")];
    for (const game of [dash, dodge]) {
      game.advance(1 / 60, { direction: [0, 1], strike: true }, 1.6);
      play(game, 0.2, {});
    }
    expect(traces(dodge)).toEqual([]);
    expect(traces(dash).length).toBeGreaterThan(2);
    expect(traces(dash)).toEqual([...traces(dash)].sort((a, b) => a - b));
    play(dash, 0.8, {});
    expect(traces(dash)).toEqual([]);
  });

  test("the picture darkens after a miss, and the hero is back when it brightens", () => {
    const game = explore();
    game.advance(1 / 60, { direction: [0.85, 0.52], strike: true }, 1.6);
    let darkest = 0;
    for (let i = 0; i < 100; i++) {
      game.advance(1 / 60, {}, 1.6);
      darkest = Math.max(darkest, game.moment(0).dark ?? 0);
    }
    expect(darkest).toBe(1);
    expect(game.moment(0).dark).toBeUndefined();
    expect(game.hero.at).toEqual(sides[0]);
  });

  test("the player zooms within limits, and holding the mouse near the edge of the picture sprints", () => {
    const game = explore();
    play(game, 1, { zoomSteps: -1 });
    expect(game.zoom).toBe(movement.zoom.nearest);
    expect(game.camera.distance).toBeCloseTo(movement.zoom.nearest, 1);
    play(game, 1, { zoomSpeed: 1 });
    play(game, 1, { zoomSpeed: 1 });
    expect(game.zoom).toBe(movement.zoom.farthest);
    play(game, 0.4, { point: [0, -0.5] });
    expect(game.hero.speed).toBeCloseTo(movement.run.speed);
    play(game, 0.4, { point: [0, -0.95] });
    expect(game.hero.speed).toBeCloseTo(movement.sprint.speed);
  });

  test("a building that hides the hero opens smoothly and closes again", () => {
    const isHidden = ([x]: readonly [number, number, number]) => x > 4;
    const game = new Game(
      { at: [3, 3], turn: 0, enemies: [], obstacles, isHidden }, fightNumbers, movement, { hero: look, enemy: look }, view,
    );
    const size = () => game.moment(0).opening!.size;
    play(game, 0.2, {});
    expect(size()).toBe(0);
    let before = 0, most = 0;
    for (let i = 0; i < 90; i++) {
      game.advance(1 / 60, { direction: [0, -1] }, 1.6);
      most = Math.max(most, size() - before);
      before = size();
    }
    expect(size()).toBe(1);
    expect(most).toBeLessThan(0.1);
    play(game, 2, { direction: [0, 1] });
    expect(size()).toBe(0);
  });

  test("gives up on a goal inside a house", () => {
    const game = create([5.5, 7.5]);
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

  /** The point of the picture where the middle of an enemy is. */
  const pointAt = (game: Game, [x, y]: Spot): Spot => {
    const [right, up] = project(createView(game.camera, 1.6).matrix, [x, y, 0.7]);
    return [right, up];
  };

  test("a tap on an enemy runs to it and strikes once, and holding goes on until it falls", () => {
    const heard = (hold: boolean) => {
      const game = create([3, 3], [[5.5, 3]]), names: string[] = [];
      const point = pointAt(game, [5.5, 3]);
      const listen = (held: Held) => names.push(...game.advance(1 / 60, held, 1.6).map(({ name }) => name));
      listen(hold ? { point } : { point, tapped: true });
      for (let i = 0; i < 150; i++) listen(hold ? { point } : {});
      return names.filter((name) => name === "hit" || name === "fall");
    };
    expect(heard(false)).toEqual(["hit"]);
    expect(heard(true)).toEqual(["hit", "hit", "hit", "fall"]);
  });

  test("one strike that hits three enemies sounds once", () => {
    const game = create([3, 3], [[4.2, 3], [3.9, 3.9], [3.9, 2.1]]);
    let hits = 0;
    for (const held of [{ strike: true }, ...Array<Held>(20).fill({})]) {
      hits += game.advance(1 / 60, held, 1.6).filter(({ name }) => name === "hit").length;
    }
    expect(hits).toBe(1);
    expect(game.enemyHealth(1.6)).toHaveLength(3);
    // The sparks fly on in the direction of the blow.
    const sparks = game.moment(0).hits!.map(({ at, turn }) => Math.cos(turn) * (at[0] - 3) + Math.sin(turn) * (at[1] - 3));
    expect(sparks).toHaveLength(3);
    for (const along of sparks) expect(along).toBeGreaterThan(0.8);
  });

  test("a short press of the strike button is never lost, at any frame rate", () => {
    for (const rate of [20, 60, 240]) {
      const game = create([3, 3], []);
      const swings = [{ strike: true }, ...Array<Held>(rate).fill({})]
        .flatMap((held) => game.advance(1 / rate, held, 1.6)).filter(({ name }) => name === "swing");
      expect(swings).toHaveLength(1);
    }
  });

  test("starts again after the hero falls, and sends a new group after all enemies have fallen", () => {
    const crowd: Spot[] = [[4.5, 3], [3, 4.5], [4, 4], [1.5, 3]], beaten = create([3, 3], crowd);
    let lowest = 1;
    for (let i = 0; i < 60 * 60 && beaten.heroHealth > 0; i++) {
      beaten.advance(1 / 60, {}, 1.6);
      lowest = Math.min(lowest, beaten.heroHealth);
    }
    expect(lowest).toBe(0);
    play(beaten, fightNumbers.startsAgainAfter + 0.1, {});
    expect(beaten.heroHealth).toBe(1);
    expect(beaten.hero.at).toEqual([3, 3]);

    const winning = create([3, 3], [[4.5, 3]]);
    play(winning, 3, { strike: true });
    expect(winning.enemiesLeft).toBe(0);
    play(winning, fightNumbers.nextGroupAfter, {});
    expect(winning.enemiesLeft).toBe(1);
  });

  test("the sword touches the enemy in the animation at the moment that the rules count the hit", () => {
    const { strike } = fightNumbers.hero;
    expect(strikeTime(strike.hitsAfter, strike, look)).toBeCloseTo(look.strikeAt);
    expect(strikeTime(strike.length, strike, look)).toBeCloseTo(look.attackLength);
  });
});
