import { describe, expect, test } from "vitest";
import fightFile from "../content/balance/fight.json";
import { type PlaceFile, readGround } from "../src/core/place.ts";
import { seededRandom } from "../src/core/random.ts";
import { CELL } from "../src/core/units.ts";
import {
  type Enemy, type Fight, type FightEvent, type FightNumbers, type HeroWish, startFight, stepFight,
} from "../src/rules/fight.ts";
import type { Obstacles, Spot } from "../src/rules/obstacles.ts";

const numbers = fightFile as unknown as FightNumbers;
const { hero: { strike }, enemy } = numbers;
const SIZE = 24 * CELL;
const field: Obstacles = {
  grid: readGround({
    ground: { legend: { s: "stone" }, outside: "stone", rows: Array(24).fill("s".repeat(24)) },
    models: [], scatter: { seed: 1, wildSurfaces: [], rules: [] },
  } as PlaceFile, () => undefined),
  round: [],
};
const MIDDLE: Spot = [15, 15];

/** Plays on, and calls `watch` after each step. */
function play(
  fight: Fight, wish: HeroWish | ((fight: Fight) => HeroWish), seconds: number,
  watch: (fight: Fight, events: readonly FightEvent[]) => void = () => undefined, random = seededRandom(5),
): Fight {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const result = stepFight(fight, typeof wish === "function" ? wish(fight) : wish, 1 / 60, field, numbers, random);
    fight = result.fight;
    watch(fight, result.events);
  }
  return fight;
}

const begin = (...places: Spot[]) => startFight(MIDDLE, 0, places.map(([x, y]): Spot => [15 + x, 15 + y]), numbers);
const ring = (count: number, far: number) => Array.from({ length: count }, (_, i): Spot => {
  const angle = (i / count) * Math.PI * 2;
  return [Math.cos(angle) * far, Math.sin(angle) * far];
});
const change = (fight: Fight, changes: Partial<Enemy>): Fight =>
  ({ ...fight, enemies: fight.enemies.map((other) => ({ ...other, ...changes })) });

describe("the fight", () => {
  test("one strike hits everyone in front once, and no one behind or out of reach", () => {
    const hits: string[] = [];
    play(begin([1.2, 0], [0.9, 0.9], [0.9, -0.9], [-1.2, 0], [3, 0]), (fight) => ({ strike: fight.hero.strike === undefined }),
      strike.length - 0.05, (_, events) => hits.push(...events.filter(({ kind }) => kind === "hit").map(({ id }) => id)));
    expect(hits.sort()).toEqual(["enemy 0", "enemy 1", "enemy 2"]);
  });

  test("an enemy falls after 3 strikes, whatever the luck", () => {
    for (let seed = 1; seed <= 50; seed++) {
      let hits = 0, falls = 0;
      play(begin([1.2, 0]), { target: "enemy 0" }, 4, (_, events) => {
        hits += events.filter(({ kind, id }) => kind === "hit" && id !== "hero").length;
        falls += events.filter(({ kind }) => kind === "fall").length;
      }, seededRandom(seed));
      expect([hits, falls]).toEqual([3, 1]);
    }
  });

  test("the hero gets away from a raised weapon by running", () => {
    let hits = 0;
    const raised = change(begin([1.2, 0]), { awake: true, strike: 0, turn: Math.PI });
    play(raised, { direction: [-1, 0] }, enemy.strike.hitsAfter + 0.1, (_, events) =>
      hits += events.filter(({ kind }) => kind === "hit").length);
    expect(hits).toBe(0);
    play(raised, {}, enemy.strike.hitsAfter + 0.1, (_, events) => hits += events.filter(({ kind }) => kind === "hit").length);
    expect(hits).toBe(1);
  });

  test("a hero who only strikes loses to 20 enemies, and one who steps away from raised weapons wins", () => {
    const alive = ({ enemies }: Fight) => enemies.filter(({ health }) => health > 0);
    const away = ({ hero }: Fight, { at: [x, y] }: Enemy) => Math.hypot(x - hero.at[0], y - hero.at[1]);
    const chase = (fight: Fight): HeroWish => {
      const near = alive(fight).sort((a, b) => away(fight, a) - away(fight, b))[0];
      return near ? { target: near.id } : {};
    };
    const careful = (fight: Fight): HeroWish => {
      const raised = alive(fight).filter((other) =>
        (other.strike ?? Infinity) < enemy.strike.hitsAfter && away(fight, other) < 1.9);
      if (raised.length === 0) return chase(fight);
      const [x, y] = [0, 1].map((axis) => raised.reduce((sum, { at }) => sum + fight.hero.at[axis]! - at[axis]!, 0)) as [number, number];
      const far = Math.hypot(x, y) || 1;
      return { direction: [x / far, y / far] };
    };
    const groups: Spot[] = [[-10, 0], [0, -10], [10, 0], [0, 10]];
    const places = groups.flatMap(([x, y]) => ring(5, 1.5).map(([a, b]): Spot => [x + a, y + b]));
    expect(play(begin(...places), chase, 90).hero.health).toBe(0);
    const won = play(begin(...places), careful, 90);
    expect(won.hero.health).toBeGreaterThan(0);
    expect(alive(won)).toHaveLength(0);
  });

  test("no more than 4 of 20 enemies attack at once, and all of them come", () => {
    let most = 0;
    const strikers = new Set<string>();
    const end = play(begin(...ring(20, 7)), {}, 12, ({ enemies }) => {
      const striking = enemies.filter((other) => other.strike !== undefined);
      most = Math.max(most, striking.length);
      striking.forEach(({ id }) => strikers.add(id));
    });
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(numbers.attackersAtOnce);
    expect(strikers.size).toBeGreaterThanOrEqual(numbers.attackersAtOnce);
    expect(end.enemies.every(({ awake }) => awake)).toBe(true);
  });

  test("enemies sleep until the hero is near, or until they are hit", () => {
    expect(play(begin([enemy.notices + 1, 0]), {}, 2).enemies[0]!.awake).toBe(false);
    expect(play(begin([enemy.notices - 1, 0]), {}, 0.1).enemies[0]!.awake).toBe(true);
  });

  test("two hits at the same moment both count", () => {
    const start = change(begin([1.2, 0]), { awake: true, health: 1, turn: Math.PI, strike: enemy.strike.hitsAfter - 0.01 });
    const { hero, enemies } = play({ ...start, hero: { ...start.hero, strike: strike.hitsAfter - 0.01 } }, {}, 1 / 60);
    expect(enemies[0]!.health).toBe(0);
    expect(hero.health).toBeLessThan(numbers.hero.health);
  });

  test("the fallen are not hit again, do not strike, and leave after a while", () => {
    const fallen = change(begin([1.2, 0]), { health: 0, fallen: 0, awake: true });
    const kinds = new Set<string>();
    const after = play(fallen, { strike: true }, numbers.bodyStays - 0.1, (_, events) => events.forEach(({ kind }) => kinds.add(kind)));
    expect([...kinds]).toEqual(["swing"]);
    expect(after.enemies).toHaveLength(1);
    expect(play(after, {}, 0.2).enemies).toHaveLength(0);
  });

  test("a hit pushes an enemy back, but not off the map", () => {
    const edge = SIZE - enemy.radius, at: Spot = [edge - 0.1, 15];
    const start = startFight([edge - 1.3, 15], 0, [at], numbers);
    let farthest = 0;
    play(start, { target: "enemy 0" }, 3, ({ enemies }) => {
      for (const other of enemies) farthest = Math.max(farthest, other.at[0]);
    });
    expect(farthest).toBeGreaterThan(edge - 0.01);
    expect(farthest).toBeLessThanOrEqual(edge + 1e-6);
  });

  test("a crowd keeps its distance from each other and from the hero", () => {
    const { hero, enemies } = play(begin(...ring(20, 6)), {}, 6);
    const everyone = [hero, ...enemies];
    everyone.forEach((a, i) => everyone.slice(i + 1).forEach((b) =>
      expect(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])).toBeGreaterThan(enemy.radius * 1.5)));
  });

  test("the same seed gives the same fight", () => {
    const wish = ({ enemies }: Fight): HeroWish => ({ target: enemies.find(({ health }) => health > 0)?.id ?? "" });
    const once = () => play(begin(...ring(8, 5)), wish, 8);
    expect(once()).toEqual(once());
  });

  test("20 enemies take little of the time of a frame", () => {
    const start = performance.now();
    play(begin(...ring(20, 5)), {}, 10);
    expect((performance.now() - start) / 600).toBeLessThan(1); // milliseconds per step. A frame has 16.7
  });
});
