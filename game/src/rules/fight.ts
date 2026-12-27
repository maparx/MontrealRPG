import type { Random } from "../core/random.ts";
import { type Obstacles, type Spot, slide } from "./obstacles.ts";
import { type WalkNumbers, type Walker, type Wish, stepWalker } from "./walker.ts";

type Range = readonly [number, number];

export interface StrikeNumbers {
  readonly damage: Range;
  /** Seconds. */
  readonly length: number;
  readonly hitsAfter: number;
  /** Metres from the middle of one body to the edge of the other. */
  readonly reach: number;
  /** Degrees, half to each side. */
  readonly angle: number;
}

interface FighterNumbers extends WalkNumbers {
  readonly health: number;
  readonly strike: StrikeNumbers;
}

/** See `docs/design/systems/combat.md`. */
export interface FightNumbers {
  readonly hero: FighterNumbers;
  readonly enemy: FighterNumbers & {
    /** Seconds between two strikes. */
    readonly pause: Range;
    /** Metres. */
    readonly notices: number;
    readonly waitsAt: number;
    readonly push: number;
    /** Seconds without control after a hit. */
    readonly hurtTime: number;
  };
  readonly attackersAtOnce: number;
  /** Seconds. */
  readonly bodyStays: number;
  readonly startsAgainAfter: number;
  readonly nextGroupAfter: number;
}

export interface Fighter extends Walker {
  readonly id: string;
  readonly health: number;
  /** Seconds since the strike began. */
  readonly strike?: number;
  /** Seconds since the last hit that it took. */
  readonly hurt?: number;
  /** Seconds since it fell. */
  readonly fallen?: number;
}

export interface Enemy extends Fighter {
  readonly awake: boolean;
  /** Seconds until it may strike again. */
  readonly pause: number;
  /** The way that the last hit pushes it. */
  readonly pushed: Spot;
}

export interface Fight {
  readonly hero: Fighter;
  readonly enemies: readonly Enemy[];
}

/** What the player wants. */
export interface HeroWish extends Wish {
  /** Run to this enemy and strike it. */
  readonly target?: string;
  /** Strike now, at an enemy within reach or straight ahead. */
  readonly strike?: boolean;
}

/** What happened, for sounds and effects. */
export interface FightEvent {
  readonly kind: "swing" | "hit" | "fall";
  /** Who swings, or who is hit or falls. */
  readonly id: string;
  readonly at: Spot;
  /** The direction of the blow, for a hit. */
  readonly heading?: number;
}

const PUSH_TIME = 0.15; // seconds
const TURN_AFTER = 0.5; // share of the time before a hit in which an enemy still turns to the hero

export function startFight(at: Spot, turn: number, enemies: readonly Spot[], numbers: FightNumbers): Fight {
  const still = { speed: 0, walked: 0 };
  return {
    hero: { ...still, id: "hero", at, turn, health: numbers.hero.health },
    enemies: enemies.map((spot, i) => ({
      ...still, id: `enemy ${i}`, at: spot, turn: Math.atan2(at[1] - spot[1], at[0] - spot[0]),
      health: numbers.enemy.health, awake: false, pause: 0, pushed: [0, 0],
    })),
  };
}

const isUp = ({ health }: Fighter) => health > 0;
const distance = (a: Fighter, b: Fighter) => Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]);
const headingTo = (a: Fighter, b: Fighter) => Math.atan2(b.at[1] - a.at[1], b.at[0] - a.at[0]);
const pick = ([low, high]: Range, random: Random) => low + (high - low) * random();

/** Whether a strike of one fighter would touch the other. */
export function reaches(from: Fighter, to: Fighter, { reach, angle }: StrikeNumbers, radius: number): boolean {
  if (distance(from, to) > reach + radius) return false;
  // Slightly generous, so that an enemy exactly at the side counts on every computer.
  return Math.cos(headingTo(from, to) - from.turn) >= Math.cos((angle * Math.PI) / 360) - 1e-6;
}

/** Moves the whole fight on by a short time. */
export function stepFight(
  fight: Fight, wish: HeroWish, seconds: number, obstacles: Obstacles, numbers: FightNumbers, random: Random,
): { readonly fight: Fight; readonly events: readonly FightEvent[] } {
  const events: FightEvent[] = [];
  const age = <T extends Fighter>(fighter: T): T => ({
    ...fighter,
    ...(fighter.strike !== undefined && { strike: fighter.strike + seconds }),
    ...(fighter.hurt !== undefined && { hurt: fighter.hurt + seconds }),
    ...(fighter.fallen !== undefined && { fallen: fighter.fallen + seconds }),
  });
  let hero = age(fight.hero), enemies = fight.enemies.map(age);

  // First find out which strikes land, then count them, so that two hits at the same moment both count.
  const lands = (before: Fighter, now: Fighter, { hitsAfter }: StrikeNumbers) =>
    isUp(now) && before.strike !== undefined && before.strike < hitsAfter && now.strike! >= hitsAfter;
  const heroLands = lands(fight.hero, hero, numbers.hero.strike);
  const hitEnemies = enemies.filter((enemy) =>
    heroLands && isUp(enemy) && reaches(hero, enemy, numbers.hero.strike, numbers.enemy.radius));
  const hitsOnHero = isUp(hero) ? enemies.filter((enemy, i) => lands(fight.enemies[i]!, enemy, numbers.enemy.strike)
    && reaches(enemy, hero, numbers.enemy.strike, numbers.hero.radius)) : [];
  const hurt = <T extends Fighter>(fighter: T, damage: Range, heading: number): T => {
    const amount = Math.round(pick(damage, random)), health = Math.max(fighter.health - amount, 0);
    events.push({ kind: "hit", id: fighter.id, at: fighter.at, heading });
    if (health > 0) return { ...fighter, health, hurt: 0 };
    events.push({ kind: "fall", id: fighter.id, at: fighter.at });
    const { strike: _, ...rest } = fighter;
    return { ...rest, health, hurt: 0, fallen: 0, speed: 0 } as T;
  };
  for (const enemy of hitsOnHero) {
    if (isUp(hero)) hero = hurt(hero, numbers.enemy.strike.damage, headingTo(enemy, hero));
  }
  enemies = enemies.map((enemy) => {
    if (!hitEnemies.includes(enemy)) return enemy;
    const heading = headingTo(hero, enemy);
    const after = { ...hurt(enemy, numbers.hero.strike.damage, heading), awake: true, speed: 0 };
    // A raised weapon comes down all the same. Otherwise a hero who keeps striking would never be in danger.
    return { ...after, pushed: after.strike === undefined ? [Math.cos(heading), Math.sin(heading)] : [0, 0] };
  });

  if (isUp(hero)) hero = moveHero(hero, enemies, wish, seconds, obstacles, numbers, events);
  enemies = moveEnemies(hero, enemies, seconds, obstacles, numbers, random, events)
    .filter(({ fallen }) => fallen === undefined || fallen < numbers.bodyStays);
  return { fight: { hero, enemies }, events };
}

function moveHero(
  hero: Fighter, enemies: readonly Enemy[], wish: HeroWish, seconds: number, obstacles: Obstacles,
  { hero: numbers, enemy: { radius } }: FightNumbers, events: FightEvent[],
): Fighter {
  const { reach, length, hitsAfter } = numbers.strike;
  const target = enemies.find((enemy) => enemy.id === wish.target && isUp(enemy));
  if (hero.strike !== undefined) {
    const wantsToGo = wish.direction !== undefined || (wish.goal !== undefined && !target);
    if (hero.strike < length && !(hero.strike >= hitsAfter && wantsToGo)) return { ...hero, speed: 0 };
    const { strike: _, ...rest } = hero;
    hero = rest;
  }
  const swing = (turn: number): Fighter => {
    events.push({ kind: "swing", id: hero.id, at: hero.at });
    return { ...hero, turn: nearestTurn(hero.turn, turn), speed: 0, strike: 0 };
  };
  if (wish.strike) {
    const near = enemies.filter((enemy) => isUp(enemy) && distance(hero, enemy) <= reach + radius)
      .sort((a, b) => distance(hero, a) - distance(hero, b))[0];
    return swing(near ? headingTo(hero, near) : hero.turn);
  }
  if (target) {
    // Come a little closer than needed, because the enemy may step away.
    if (distance(hero, target) <= reach + radius * 0.5) return swing(headingTo(hero, target));
    return { ...hero, ...stepWalker(hero, { goal: target.at }, seconds, obstacles, numbers) };
  }
  return { ...hero, ...stepWalker(hero, wish, seconds, obstacles, numbers) };
}

function moveEnemies(
  hero: Fighter, enemies: readonly Enemy[], seconds: number, obstacles: Obstacles, all: FightNumbers, random: Random,
  events: FightEvent[],
): Enemy[] {
  const { enemy: numbers, attackersAtOnce } = all, { reach, length, hitsAfter } = numbers.strike;
  // The ones who already strike keep their place, and the nearest others take the rest.
  const front = new Set(enemies.filter((enemy) => isUp(enemy) && enemy.awake)
    .sort((a, b) => Number(b.strike !== undefined) - Number(a.strike !== undefined) || distance(hero, a) - distance(hero, b))
    .slice(0, attackersAtOnce).map(({ id }) => id));
  const moved = enemies.map((enemy): Enemy => {
    if (enemy.hurt !== undefined && enemy.hurt < PUSH_TIME) {
      const far = (numbers.push / PUSH_TIME) * seconds;
      enemy = { ...enemy, at: slide(obstacles, enemy.at, [enemy.pushed[0] * far, enemy.pushed[1] * far], numbers.radius) };
    }
    enemy = { ...enemy, pause: Math.max(enemy.pause - seconds, 0) };
    if (!isUp(enemy)) return enemy;
    if (enemy.strike === undefined && enemy.hurt !== undefined && enemy.hurt < numbers.hurtTime) return enemy;
    if (!enemy.awake) {
      if (isUp(hero) && distance(hero, enemy) < numbers.notices) return { ...enemy, awake: true, pause: random() };
      return enemy;
    }
    if (enemy.strike !== undefined) {
      if (enemy.strike < length) {
        return enemy.strike < hitsAfter * TURN_AFTER ? { ...enemy, turn: turnTo(enemy, hero, numbers.turnSpeed * seconds) } : enemy;
      }
      const { strike: _, ...rest } = enemy;
      return { ...rest, pause: pick(numbers.pause, random) };
    }
    if (!isUp(hero)) return { ...enemy, ...stepWalker(enemy, {}, seconds, obstacles, numbers) };
    const away = distance(hero, enemy), stop = front.has(enemy.id) ? reach + all.hero.radius * 0.5 : numbers.waitsAt;
    if (away > stop) return { ...enemy, ...stepWalker(enemy, { goal: hero.at }, seconds, obstacles, numbers) };
    const ready = { ...enemy, ...stepWalker(enemy, {}, seconds, obstacles, numbers), turn: turnTo(enemy, hero, numbers.turnSpeed * seconds) };
    if (!front.has(enemy.id) || enemy.pause > 0 || !reaches(ready, hero, numbers.strike, all.hero.radius)) return ready;
    events.push({ kind: "swing", id: enemy.id, at: enemy.at });
    return { ...ready, speed: 0, strike: 0 };
  });
  return keepApart(hero, moved, obstacles, all);
}

/** Bodies do not overlap. Enemies give way to the hero, so a crowd slows no one down for good. */
function keepApart(hero: Fighter, enemies: Enemy[], obstacles: Obstacles, { hero: { radius: wide }, enemy: { radius } }: FightNumbers): Enemy[] {
  const shift = enemies.map((): [number, number] => [0, 0]);
  const push = (i: number, from: Spot, room: number, share: number) => {
    const { at } = enemies[i]!, x = at[0] - from[0], y = at[1] - from[1], far = Math.hypot(x, y);
    if (far >= room) return;
    // Two bodies on the same spot part in a direction of their own.
    const [toX, toY] = far > 1e-6 ? [x / far, y / far] : [Math.cos(i * 2.4), Math.sin(i * 2.4)];
    shift[i]![0] += toX * (room - far) * share;
    shift[i]![1] += toY * (room - far) * share;
  };
  enemies.forEach((enemy, i) => {
    if (!isUp(enemy)) return;
    if (isUp(hero)) push(i, hero.at, wide + radius, 1);
    enemies.forEach((other, j) => {
      if (i !== j && isUp(other)) push(i, other.at, radius * 2, 0.5);
    });
  });
  return enemies.map((enemy, i) => {
    const [x, y] = shift[i]!;
    return x === 0 && y === 0 ? enemy : { ...enemy, at: slide(obstacles, enemy.at, [x, y], radius) };
  });
}

/** The same direction as `wanted`, written so that it is less than half a turn from `turn`. */
function nearestTurn(turn: number, wanted: number): number {
  return turn + Math.atan2(Math.sin(wanted - turn), Math.cos(wanted - turn));
}

function turnTo(from: Fighter, to: Fighter, most: number): number {
  const wanted = nearestTurn(from.turn, headingTo(from, to));
  return from.turn + Math.min(Math.max(wanted - from.turn, -most), most);
}
