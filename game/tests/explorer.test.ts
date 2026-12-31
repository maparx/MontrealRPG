import { expect, test } from "vitest";
import numbers from "../content/balance/movement.json";
import corner from "../content/places/street-corner.json";
import { type PlaceFile, blockWildLand, isBlocked, readGround } from "../src/core/place.ts";
import { type Explorer, type ExplorerWish, isOverGap, startExplorer, stepExplorer } from "../src/rules/explorer.ts";
import type { Obstacles, Spot } from "../src/rules/obstacles.ts";
import { makeFirstLook } from "../src/tools/make-first-look.ts";
import { buildProps } from "../src/models/props.ts";

const models = buildProps("autumn"), envers = makeFirstLook(corner.scatter as PlaceFile["scatter"], "envers");
const grid = blockWildLand(readGround(envers, (model) => models[model]?.footprint), [], { steepest: 0.6, deepestWade: 0.45 });
const obstacles: Obstacles = { grid, round: [] }, gaps = envers.gaps!, [gap] = gaps, [near, far] = gap!.sides;
const across = Math.atan2(far[1] - near[1], far[0] - near[0]), away = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const to = (heading: number): Spot => [Math.cos(heading), Math.sin(heading)];

function play(hero: Explorer, seconds: number, wish: (time: number, hero: Explorer) => ExplorerWish, kind: "dodge" | "dash" = "dash", rate = 60) {
  const events: string[] = [];
  for (let i = 0; i < Math.round(seconds * rate); i++) {
    const step = stepExplorer(hero, wish(i / rate, hero), 1 / rate, obstacles, gaps, kind, numbers);
    hero = step.hero;
    events.push(...step.events.map((event) => event.kind));
  }
  return { hero, events };
}
const once = (heading: number) => (time: number): ExplorerWish => (time === 0 ? { burst: true, direction: to(heading) } : {});

test.each([30, 60, 144])("at %i steps per second, the hero reaches running speed in 0.2 seconds, and sprints faster", (rate) => {
  const start = startExplorer(near, across + Math.PI), direction = to(across + Math.PI);
  expect(play(start, 0.2, () => ({ direction }), "dash", rate).hero.speed).toBeCloseTo(numbers.run.speed);
  expect(play(start, 0.6, () => ({ direction, sprint: true }), "dash", rate).hero.speed).toBeCloseTo(numbers.sprint.speed);
});

test("a dash lands on the light in every direction within the aim, and misses the others that lead into the gap", () => {
  let landed = 0, missed = 0;
  for (let i = 0; i < 32; i++) {
    const off = (i / 32) * Math.PI * 2 - Math.PI, { hero, events } = play(startExplorer(near, 0), 0.4, once(across + off));
    if (Math.abs(off) <= (numbers.aim * Math.PI) / 180) {
      expect(away(hero.at, far)).toBeLessThan(0.01);
      landed++;
    } else {
      expect(gaps.some((gap) => isOverGap(gap, hero.at)) && !events.includes("miss")).toBe(false);
      if (events.includes("miss")) missed++;
    }
  }
  expect(landed).toBeGreaterThanOrEqual(5);
  expect(missed).toBeGreaterThan(0);
  expect(away(play(startExplorer(far, 0), 0.4, once(across + Math.PI + 0.3)).hero.at, near)).toBeLessThan(0.01);
});

test("after a miss the hero stands on safe ground within a second, and can dash again", () => {
  const miss = play(startExplorer(near, 0), 1.15, once(across + 1));
  expect(miss.events).toEqual(["dash", "miss", "return"]);
  expect(miss.hero.at).toEqual(near);
  expect(away(play(miss.hero, 0.4, once(across)).hero.at, far)).toBeLessThan(0.01);
});

test("nobody falls by walking, sprinting or dodging along the edge", () => {
  let hero = startExplorer(near, across);
  for (let i = 0; i < 60; i++) {
    const { hero: after, events } = play(hero, 1, (time) => ({ direction: to(across + Math.sin(i) * 1.4), sprint: i % 2 === 0, burst: time === 0 }), "dodge");
    hero = after;
    expect(events).not.toContain("miss");
    expect(isBlocked(grid, ...hero.at)).toBe(false);
    expect((hero.at[0] - far[0]) * Math.cos(across) + (hero.at[1] - far[1]) * Math.sin(across)).toBeLessThan(0);
  }
});

test("a dash never passes a wall, and the next one has to wait", () => {
  const [x, y] = envers.models.find(({ model }) => model === "mausoleum")!.at, front: Spot = [x + 3.75, y + 7];
  const { hero } = play(startExplorer(front, 0), 5, () => ({ burst: true, direction: [0, -1] }));
  expect(hero.at[1]).toBeGreaterThan(y + 6);
  const { events } = play(startExplorer(near, 0), 2, () => ({ burst: true, direction: to(across + Math.PI) }));
  expect(events.length).toBeLessThanOrEqual(Math.ceil(2 / (numbers.dash.time + numbers.rest)));
});

test("the gap is as wide as the design says, and the strip covers all of its steep ground", () => {
  expect(gap!.wide).toBeLessThanOrEqual(numbers.dash.far);
  expect(gap!.wide).toBeGreaterThan(numbers.dodge.far);
  for (const side of [near, far]) expect(isBlocked(grid, ...side)).toBe(false);
  // Straight across, at many places beside the path, there is always blocked ground in the way.
  for (let beside = -30; beside <= 30; beside += 0.25) {
    const at = (along: number): Spot => [near[0] + Math.cos(across) * along - Math.sin(across) * beside, near[1] + Math.sin(across) * along + Math.cos(across) * beside];
    const steps = Array.from({ length: 60 }, (_, i) => at((i / 60) * away(near, far)));
    expect(steps.some((spot) => isBlocked(grid, ...spot))).toBe(true);
    for (const spot of steps) if (isBlocked(grid, ...spot)) expect(isOverGap(gap!, spot)).toBe(true);
  }
});
