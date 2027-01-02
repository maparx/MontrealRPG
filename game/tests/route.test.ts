import { expect, test } from "vitest";
import moves from "../content/balance/movement.json";
import numbers from "../content/balance/turning.json";
import en from "../content/text/chapter.en.json";
import fr from "../content/text/chapter.fr.json";
import obstacleSizes from "../content/models/obstacles.json";
import type { PlayableFile } from "../src/app/street.ts";
import { blockWildLand, readGround } from "../src/core/place.ts";
import { CELL, UNITS_PER_METRE } from "../src/core/units.ts";
import { buildProps } from "../src/models/props.ts";
import { type Explorer, startExplorer, stepExplorer } from "../src/rules/explorer.ts";
import { type Obstacles, type Spot, isSolid } from "../src/rules/obstacles.ts";
import { type Ground, NOT_TURNED, type Turning, radiusOf, stepTurning, turnGround } from "../src/rules/turning.ts";
import { makeFirstLook, onPath, onSidePath } from "../src/tools/make-first-look.ts";
import { MOUNTAIN_ROUTE, MOUNTAIN_TURNS, makeMountain } from "../src/tools/make-mountain.ts";
import { UNDERGROUND_ROUTE, makeUnderground } from "../src/tools/make-underground.ts";

// Walks the route of the chapter from one end of each map to the other, by the rules of the game.

const STEP = 1 / 60, models = buildProps("autumn"), sizes: Readonly<Record<string, number>> = obstacleSizes;
const away = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** `opened` says whether the gates stand open. */
function read(file: PlayableFile, opened = true): Ground & { obstacles: Obstacles } {
  const grid = blockWildLand(readGround(file, (model) => models[model]?.footprint), file.water ?? [], { steepest: 0.6, deepestWade: 0.45 });
  const gates = (file.story?.gates ?? []).map(({ at, turn }) => ({ model: opened ? "iron-gate-open" : "iron-gate", at, turn }));
  const round = [...file.models, ...gates].flatMap(({ model, at: [x, y], turn = 0 }) => {
    const c = Math.cos(turn), s = Math.sin(turn), { solids = [] } = models[model]!;
    return [
      ...(sizes[model] ? [{ at: [x, y] as Spot, radius: sizes[model] }] : []),
      ...solids.map((solid) => solid.map((value) => value / UNITS_PER_METRE) as [number, number, number])
        .map(([dx, dy, radius]) => ({ at: [x + dx * c - dy * s, y + dx * s + dy * c] as Spot, radius })),
    ];
  });
  return { gaps: file.gaps ?? [], obstacles: { grid, round } };
}

/** Walks from spot to spot, and returns the first one that the hero does not reach. Before the spots in `turnAt` they turn the ground, and to those in `dashTo` they dash. */
function walk(here: Ground, there: Ground | undefined, route: readonly Spot[], turnAt: readonly Spot[] = [], dashTo: readonly Spot[] = []): { missed: Spot | undefined; seconds: number } {
  let hero: Explorer = startExplorer(route[0]!, 0), turning: Turning = NOT_TURNED, seconds = 0;
  for (const goal of route.slice(1)) {
    let press = turnAt.includes(goal), left = away(hero.at, goal) / moves.run.speed + 2 + (press ? numbers.rest : 0);
    for (; left > 0 && away(hero.at, goal) > 0.35; left -= STEP, seconds += STEP) {
      let ground = here;
      if (there) {
        const ready = press && turning.rest === 0;
        turning = stepTurning(turning, ready ? Math.atan2(goal[1] - hero.at[1], goal[0] - hero.at[0]) : undefined, hero.at, [], [], STEP, numbers).turning;
        if (ready) press = false;
        if (turning.circle) ground = turnGround(here, there, turning.circle.at, radiusOf(turning, numbers));
      }
      hero = stepExplorer(hero, press ? {} : { goal, burst: dashTo.includes(goal) && seconds > 0 }, STEP, ground.obstacles, ground.gaps, dashTo.length > 0 ? "dash" : "dodge", moves).hero;
    }
    if (left <= 0) return { missed: goal, seconds };
  }
  return { missed: undefined, seconds };
}

/** Every spot that the hero can reach on foot, one for each half of a ground square. */
function flood({ obstacles: { grid, round } }: { obstacles: Obstacles }, start: Spot): (spot: Spot) => boolean {
  const step = CELL / 2, key = (x: number, y: number) => `${Math.round(x / step)},${Math.round(y / step)}`, { radius } = moves.run;
  const taken = new Set<string>();
  for (const { at: [x, y], radius: size } of round) {
    const reach = size + radius;
    for (let dx = -Math.ceil(reach / step); dx <= Math.ceil(reach / step); dx++) for (let dy = -Math.ceil(reach / step); dy <= Math.ceil(reach / step); dy++) {
      const spot: Spot = [(Math.round(x / step) + dx) * step, (Math.round(y / step) + dy) * step];
      if (away(spot, [x, y]) < reach) taken.add(key(...spot));
    }
  }
  const seen = new Set<string>(), open: Spot[] = [start.map((value) => Math.round(value / step) * step) as [number, number]];
  while (open.length > 0) {
    const [x, y] = open.pop()!;
    if (seen.has(key(x, y)) || taken.has(key(x, y)) || isSolid({ grid, round: [] }, [x, y])) continue;
    seen.add(key(x, y));
    open.push([x + step, y], [x - step, y], [x, y + step], [x, y - step]);
  }
  return ([x, y]) => seen.has(key(x, y));
}

const under = { montreal: makeUnderground("montreal"), envers: makeUnderground("envers") };

test.each(["montreal", "envers"] as const)("the hero walks the whole way under the city in %s", (world) => {
  const route = UNDERGROUND_ROUTE[world], { missed, seconds } = walk(read(under[world]), undefined, route);
  expect(missed).toBeUndefined();
  expect(seconds).toBeGreaterThan(20);
  const { at, reach } = world === "montreal" ? under.montreal.crossing! : under.envers.ways![0]!;
  expect(away(route.at(-1)!, at)).toBeLessThan(reach);
});

test("the way under the city stays closed on every side, and behind the hero", () => {
  const border = (1.5 * CELL);
  for (const world of ["montreal", "envers"] as const) {
    const ground = read(under[world]), isReached = flood(ground, UNDERGROUND_ROUTE[world][0]!), most = under[world].ground.rows.length * CELL - border;
    for (let along = border; along < most; along += CELL / 2) for (const spot of [[along, border], [along, most], [border, along], [most, along]] as Spot[]) expect(isReached(spot)).toBe(false);
  }
  expect(flood(read(under.envers), UNDERGROUND_ROUTE.envers[0]!)([130, 165])).toBe(false);
  expect(under.envers.crossing!.reach).toBe(0);
});

const mountain = { montreal: read(makeMountain("montreal")), envers: read(makeMountain("envers")) };
const SPLIT: Spot = MOUNTAIN_ROUTE[8]!;

test("the hero climbs the mountain from the foot to the summit, and turns the ground three times", () => {
  const { missed, seconds } = walk(mountain.envers, mountain.montreal, MOUNTAIN_ROUTE, MOUNTAIN_TURNS, [SPLIT]);
  expect(missed).toBeUndefined();
  expect(seconds).toBeGreaterThan(60);
});

test.each(MOUNTAIN_TURNS.map((spot) => [spot] as const))("nothing but turning the ground leads to %s", (spot) => {
  const from = MOUNTAIN_ROUTE[MOUNTAIN_ROUTE.indexOf(spot) - 1]!;
  expect(flood(mountain.envers, from)(spot)).toBe(false);
  expect(walk(mountain.envers, undefined, [from, spot], [], [spot]).missed).toBe(spot);
  expect(flood(mountain.montreal, from)(spot)).toBe(true);
});

test("the road of Montreal is closed above the foot of the mountain", () => {
  const isReached = flood(mountain.montreal, MOUNTAIN_ROUTE[0]!);
  expect(isReached([155, 145])).toBe(true);
  expect(isReached([155, 125])).toBe(false);
});

test("nobody leaves the road of the mountain", () => {
  const legs = [0, 5, 9, 11, 17, 20].map((i) => flood(mountain.envers, MOUNTAIN_ROUTE[i]!)), most = 144 * CELL - 2;
  for (const isReached of legs) for (let along = 2; along < most; along += CELL / 2) {
    for (const spot of [[along, 2], [along, most], [2, along], [most, along]] as Spot[]) expect(isReached(spot)).toBe(false);
  }
});

test.each(["montreal", "envers"] as const)("the side path leads from the overlook to the way in %s", (world) => {
  const file = makeFirstLook({ seed: 77, wildSurfaces: [], rules: [] }, world), [way] = file.ways!;
  expect(walk(read(file), undefined, [onSidePath(0), onSidePath(11.5)]).missed).toBeUndefined();
  expect(away(onSidePath(11.5), way!.at)).toBeLessThan(way!.reach);
  expect(away(onSidePath(9), way!.at)).toBeGreaterThan(way!.reach);
});

test("the ways join every map from the tunnel to the summit, and every arrival is free ground", () => {
  const scatter = { seed: 77, wildSurfaces: [], rules: [] };
  const files: Record<string, PlayableFile> = {
    "underground-envers": under.envers, "first-look": makeFirstLook(scatter, "montreal"), "first-look-envers": makeFirstLook(scatter, "envers"),
    "mountain": makeMountain("montreal"), "mountain-envers": makeMountain("envers"),
  };
  for (const [name, { ways = [] }] of Object.entries(files)) for (const { to, arrive } of ways) {
    const next = files[to]!, ground = read(next);
    expect(next, `${name} leads to ${to}`).toBeDefined();
    expect(isSolid({ ...ground.obstacles, round: ground.obstacles.round.map((it) => ({ ...it, radius: it.radius + moves.run.radius })) }, arrive)).toBe(false);
    for (const back of next.ways ?? []) expect(away(back.at, arrive)).toBeGreaterThan(back.reach);
  }
  expect(["underground-envers", "first-look-envers"].map((name) => files[name]!.ways![0]!.to)).toEqual(["first-look-envers", "mountain-envers"]);
});

test("the gate at the stairs stops the hero, and the keys are on this side of it", () => {
  const { story, ways } = under.envers, isReached = flood(read(under.envers, false), UNDERGROUND_ROUTE.envers[0]!);
  expect(isReached(ways![0]!.at)).toBe(false);
  const keys = story!.finds!.find(({ id }) => id === story!.gates![0]!.needs)!;
  expect(isReached(keys.at)).toBe(true);
  expect(flood(read(under.envers), UNDERGROUND_ROUTE.envers[0]!)(ways![0]!.at)).toBe(true);
});

test("everything to read and open can be reached, and has its texts in both languages", () => {
  const scatter = { seed: 77, wildSurfaces: [], rules: [] };
  const files: [PlayableFile, Spot[]][] = [
    [under.montreal, [UNDERGROUND_ROUTE.montreal[0]!]], [under.envers, [UNDERGROUND_ROUTE.envers[0]!]],
    [makeFirstLook(scatter, "montreal"), [onPath(3)]], [makeFirstLook(scatter, "envers"), [onPath(3)]],
    [makeMountain("montreal"), [MOUNTAIN_ROUTE[0]!]], [makeMountain("envers"), [0, 5, 9, 11, 13, 17, 20].map((i) => MOUNTAIN_ROUTE[i]!)],
  ];
  const named = { finds: new Set<string>(), gates: new Set<string>(), voices: new Set<string>() };
  for (const [file, starts] of files) {
    const flooded = (opened: boolean) => starts.map((start) => flood(read(file, opened), start)), legs = flooded(false), { finds = [], gates = [], voices = [] } = file.story!;
    for (const { id, at: [x, y] } of [...finds, ...gates]) {
      // From some spot around it, near enough to press the button.
      const near = Array.from({ length: 8 }, (_, i): Spot => [x + Math.cos(i * Math.PI / 4) * 1.2, y + Math.sin(i * Math.PI / 4) * 1.2]);
      expect(legs.some((isReached) => near.some(isReached)), id).toBe(true);
    }
    const openLegs = gates.length > 0 ? flooded(true) : legs; // a voice may wait behind a gate
    for (const { id, at } of voices) expect(openLegs.some((isReached) => isReached(at)), id).toBe(true);
    for (const { id } of finds) named.finds.add(id);
    for (const { id } of gates) named.gates.add(id);
    for (const { id } of voices) named.voices.add(id);
  }
  for (const texts of [en, fr]) for (const kind of ["finds", "gates", "voices"] as const) expect(Object.keys(texts[kind]).sort(), kind).toEqual([...named[kind]].sort());
});
