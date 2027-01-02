import { expect, test } from "vitest";
import moves from "../content/balance/movement.json";
import numbers from "../content/balance/turning.json";
import obstacleSizes from "../content/models/obstacles.json";
import corner from "../content/places/street-corner.json";
import { type PlaceFile, blockWildLand, readGround } from "../src/core/place.ts";
import { CELL } from "../src/core/units.ts";
import { buildProps } from "../src/models/props.ts";
import { type Explorer, type ExplorerWish, startExplorer, stepExplorer } from "../src/rules/explorer.ts";
import { type Obstacles, type Spot, isSolid } from "../src/rules/obstacles.ts";
import { NOT_TURNED, type Turning, radiusOf, stepTurning, turnGround } from "../src/rules/turning.ts";
import { type World, makeFirstLook, onPath } from "../src/tools/make-first-look.ts";

const STEP = 1 / 60, models = buildProps("autumn"), sizes: Readonly<Record<string, number>> = obstacleSizes;
function read(world: World) {
  const file = makeFirstLook(corner.scatter as PlaceFile["scatter"], world);
  const grid = blockWildLand(readGround(file, (model) => models[model]?.footprint), [], { steepest: 0.6, deepestWade: 0.45 });
  const round = file.models.flatMap(({ model, at }) => (sizes[model] ? [{ at, radius: sizes[model] }] : []));
  return {
    gaps: file.gaps ?? [], obstacles: { grid, round } as Obstacles, lamps: file.models.filter(({ model }) => model === "street-lamp").map(({ at }) => at as Spot),
  };
}
const envers = read("envers"), montreal = read("montreal"), [near, far] = envers.gaps[0]!.sides;
const away = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]), heading = (a: Spot, b: Spot) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const nook = envers.lamps.at(-2)!; // the last one stands at the way out

/** Plays in L'Envers. The player presses the button at the times in `presses`. */
function play(hero: Explorer, seconds: number, presses: readonly number[], wish: (time: number, hero: Explorer) => ExplorerWish, turning: Turning = NOT_TURNED) {
  const events: string[] = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    const press = presses.some((time) => Math.round(time / STEP) === i) ? hero.turn : undefined;
    const turned = stepTurning(turning, press, hero.at, envers.lamps, montreal.lamps, STEP, numbers);
    turning = turned.turning;
    const { circle } = turning, ground = circle ? turnGround(envers, montreal, circle.at, radiusOf(turning, numbers)) : envers;
    const moved = stepExplorer(hero, wish(i * STEP, hero), STEP, ground.obstacles, ground.gaps, "dash", moves);
    hero = moved.hero;
    events.push(...turned.events.map(({ kind }) => kind), ...moved.events.map(({ kind }) => kind));
  }
  return { hero, turning, events };
}
const go = (to: Spot) => (): ExplorerWish => ({ goal: to }), stay = (): ExplorerWish => ({});

test("the circle grows, stays, shrinks and ends, and the power comes back later", () => {
  const sizeAfter = (seconds: number) => radiusOf(play(startExplorer(onPath(45), 0), seconds, [0], stay).turning, numbers);
  expect(sizeAfter(0.05)).toBeLessThan(numbers.radius / 2);
  expect(sizeAfter(numbers.opens + 0.05)).toBe(numbers.radius);
  expect(sizeAfter(numbers.lasts - numbers.closes / 2)).toBeLessThan(numbers.radius);
  const { turning, events } = play(startExplorer(onPath(45), 0), numbers.rest + 0.1, [0, numbers.lasts + 1, numbers.rest + 0.05], stay);
  expect(events).toEqual(["turn", "close", "refuse", "turn"]);
  expect(turning.circle).toBeDefined();
});

test("the hedge of roots closes L'Envers from edge to edge, and nothing closes Montreal", () => {
  const reaches = ({ obstacles }: { obstacles: Obstacles }, to: Spot) => {
    const step = CELL / 4, key = ([x, y]: Spot) => `${Math.round(x / step)},${Math.round(y / step)}`;
    const start = onPath(44), seen = new Set([key(start)]), open: Spot[] = [start], radius = moves.run.radius;
    const nearby = obstacles.round.filter(({ at }) => Math.abs(at[0] + at[1] - to[0] - to[1]) < 60);
    const free = (spot: Spot) => !isSolid({ grid: obstacles.grid, round: [] }, spot) && !nearby.some(({ at, radius: size }) => away(at, spot) < size + radius);
    while (open.length > 0) {
      const [x, y] = open.pop()!;
      if (away([x, y], to) < 0.5) return true;
      for (const next of [[x + step, y], [x - step, y], [x, y + step], [x, y - step]] as Spot[]) {
        if (seen.has(key(next)) || !free(next)) continue;
        seen.add(key(next));
        open.push(next);
      }
    }
    return false;
  };
  expect(reaches(montreal, onPath(53))).toBe(true);
  expect(reaches(envers, onPath(53))).toBe(false);
}, 30_000);

test("the hero walks through the hedge only after turning the ground", () => {
  const start = startExplorer(onPath(47.5), heading(onPath(47.5), onPath(53)));
  expect(away(play(start, 4, [], go(onPath(53))).hero.at, onPath(53))).toBeGreaterThan(3);
  expect(away(play(start, 4, [0.2], go(onPath(53))).hero.at, onPath(53))).toBeLessThan(0.3);
});

test("the hero walks over the gap without a dash, and falls nowhere", () => {
  const { hero, events } = play(startExplorer(near, heading(near, far)), 4, [0.1], go(far));
  expect(away(hero.at, far)).toBeLessThan(0.3);
  expect(events).toEqual(["turn"]);
  for (const side of [near, far]) expect(isSolid(envers.obstacles, side)).toBe(false);
});

test("a dash into ground that is turned over is no miss", () => {
  const across = heading(near, far), along = (off: number): Spot => [near[0] + Math.cos(across) * 2.6 - Math.sin(across) * off, near[1] + Math.sin(across) * 2.6 + Math.cos(across) * off];
  const { events } = play(startExplorer(along(-2), across + Math.PI / 2), 1.5, [], (time) => (time === 0 ? { burst: true } : {}),
    { circle: { at: along(0), passed: 1 }, rest: 9, drained: [] });
  expect(events).toEqual(["dash"]);
});

test.each([-2, 0, 1.5])("a hero who stays over the gap until the circle closes is back on safe ground within a second (%f m aside)", (aside) => {
  const across = heading(near, far), middle: Spot = [(near[0] + far[0]) / 2 - Math.sin(across) * aside, (near[1] + far[1]) / 2 + Math.cos(across) * aside];
  const closed = play(startExplorer(near, across), numbers.lasts + 0.1, [0.1], go(middle));
  const { hero, events } = play(closed.hero, 1, [], stay, closed.turning);
  expect([...closed.events, ...events]).toEqual(expect.arrayContaining(["turn", "close", "miss", "return"]));
  expect(isSolid(envers.obstacles, hero.at)).toBe(false);
  expect(hero.missed).toBeUndefined();
});

test("the ring of roots holds the hero, and its lamp leads out again", () => {
  const [x, y] = nook, path = onPath(57), out = heading(nook, path), at = (far: number): Spot => [x + Math.cos(out) * far, y + Math.sin(out) * far];
  const inside = play(startExplorer(at(1), out), 5, [], go(path));
  expect(away(inside.hero.at, nook)).toBeLessThan(3);
  // The power rests. The first press drains the lamp, and the second turns the ground.
  const { hero, events, turning } = play(startExplorer(at(1), out), 6, [0.1, 0.3], go(path), { rest: 10, drained: [] });
  expect(events).toEqual(["drain", "turn"]);
  expect(away(hero.at, nook)).toBeGreaterThan(4);
  expect(turning.drained).toHaveLength(1);
});

test("a drained lamp burns again later, and a lamp of the other world counts only inside the circle", () => {
  const spot = montreal.lamps.find((at) => !envers.lamps.some((other) => away(at, other) < 1))!, hero: Spot = [spot[0] + 1, spot[1]];
  const press = (turning: Turning) => stepTurning(turning, 0, hero, envers.lamps, montreal.lamps, STEP, numbers);
  expect(press({ rest: 5, drained: [] }).events.map(({ kind }) => kind)).toEqual(["refuse"]);
  const { turning, events } = press({ circle: { at: spot, passed: 2 }, rest: 5, drained: [] });
  expect(events).toEqual([{ kind: "drain", at: spot }]);
  expect(turning.rest).toBe(0);
  expect(turning.drained).toHaveLength(1);
  const later = stepTurning(turning, undefined, hero, [], [], numbers.relight, numbers).turning;
  expect(later.drained).toEqual([]);
});
