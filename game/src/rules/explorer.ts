import { type Circle, type Obstacles, type Spot, isInside, isSolid, slide } from "./obstacles.ts";
import { type WalkNumbers, type Walker, type Wish, stepWalker } from "./walker.ts";

interface BurstNumbers {
  /** Metres. */
  readonly far: number;
  /** Seconds. */
  readonly time: number;
}

/** See `docs/design/systems/movement.md`. */
export interface MovementNumbers {
  readonly run: WalkNumbers;
  readonly sprint: Pick<WalkNumbers, "speed" | "turnSpeed">;
  readonly dodge: BurstNumbers;
  readonly dash: BurstNumbers;
  /** Seconds between two dodges or dashes. */
  readonly rest: number;
  /** Seconds that a press of the button counts. */
  readonly remember: number;
  /** Degrees to each side of the landing in which a dash still arrives there. */
  readonly aim: number;
  /** Metres from one side of a gap within which a dash can lead to the other. */
  readonly startsWithin: number;
  /** Seconds that the hero sinks after a miss. */
  readonly fall: number;
  /** Seconds from the miss until the hero stands on safe ground again. */
  readonly return: number;
  /** Metres from the camera to the hero that the player can choose. */
  readonly zoom: { readonly nearest: number; readonly farthest: number };
}

/** A strip that nobody can walk into. */
export interface Gap {
  /** The landings on both sides. The hero can dash from each to the other. */
  readonly sides: readonly [Spot, Spot];
  /** Metres between the edges. */
  readonly wide: number;
  /** Metres to each side of the landings that it reaches. Without it, it never ends. */
  readonly long?: number;
  /** A circle in which there is ground. */
  readonly turned?: Circle;
}

/** What quick movement the place allows. */
export type Burst = "dodge" | "dash";

export interface Explorer extends Walker {
  /** A dodge or dash that is under way. */
  readonly burst?: {
    readonly kind: Burst;
    readonly heading: number;
    readonly passed: number;
    /** From where to where a dash over a gap flies. */
    readonly flight?: readonly [Spot, Spot];
  };
  /** Seconds since a dash missed the other side of a gap. */
  readonly missed?: number;
  /** Seconds until the next dodge or dash. */
  readonly rest: number;
  /** Seconds for which a press of the button still counts. */
  readonly pressed: number;
  /** Whether the hero stands on ground that shows the other world. */
  readonly onOther?: boolean;
  /** The last ground that is free in this world, without any circle that shows the other one. */
  readonly safe: Spot;
}

export interface ExplorerWish extends Wish {
  readonly sprint?: boolean;
  /** Dodge or dash now. */
  readonly burst?: boolean;
  /** Where the dodge or dash goes. Without it, it goes where the hero walks or looks. */
  readonly toward?: Spot;
}

export interface ExplorerEvent {
  readonly kind: Burst | "miss" | "return";
  readonly at: Spot;
}

export const startExplorer = (at: Spot, turn: number): Explorer => ({ at, turn, speed: 0, walked: 0, rest: 0, pressed: 0, safe: at });

const away = (from: Spot, to: Spot) => Math.hypot(to[0] - from[0], to[1] - from[1]);
const headingTo = (from: Spot, to: Spot) => Math.atan2(to[1] - from[1], to[0] - from[0]);
const difference = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Whether a point lies over a gap. */
export function isOverGap({ sides: [a, b], wide, long = Infinity, turned }: Gap, [x, y]: Spot): boolean {
  if (turned && isInside(turned, [x, y])) return false;
  const heading = headingTo(a, b), middle: Spot = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const [dx, dy] = [x - middle[0], y - middle[1]], c = Math.cos(heading), s = Math.sin(heading);
  return Math.abs(dx * c + dy * s) < wide / 2 && Math.abs(dy * c - dx * s) < long;
}

/** The landing that a dash in this direction leads to, the best aimed first. */
export function findLanding(at: Spot, heading: number, gaps: readonly Gap[], { aim, startsWithin }: MovementNumbers): Spot | undefined {
  const off = (to: Spot) => difference(heading, headingTo(at, to));
  return gaps.flatMap(({ sides: [a, b] }) => [[a, b], [b, a]] as const)
    .filter(([from, to]) => away(at, from) <= startsWithin && away(at, from) < away(at, to) && off(to) <= (aim * Math.PI) / 180 + 1e-6)
    .map(([, to]) => to).sort((a, b) => off(a) - off(b))[0];
}

/** Moves the hero on by a short time. `kind` is what the button does in this place. */
export function stepExplorer(
  before: Explorer, wish: ExplorerWish, seconds: number, obstacles: Obstacles, gaps: readonly Gap[], kind: Burst, numbers: MovementNumbers,
): { readonly hero: Explorer; readonly events: readonly ExplorerEvent[] } {
  let hero: Explorer = {
    ...before, rest: Math.max(before.rest - seconds, 0), pressed: wish.burst ? numbers.remember : Math.max(before.pressed - seconds, 0),
  };
  if (hero.missed !== undefined) return sink(hero, seconds, numbers);
  if (hero.burst) return moveBurst(hero, seconds, obstacles, gaps, numbers);
  // The ground that the hero stood on is gone, because a circle closed.
  const { onOther, ...own } = hero;
  if (onOther && isSolid(obstacles, hero.at) && !isSolid(obstacles, hero.safe)) return { hero: { ...own, missed: 0, speed: 0 }, events: [{ kind: "miss", at: hero.at }] };
  const { turned, ...always } = obstacles, isOther = turned !== undefined && isInside(turned, hero.at);
  hero = { ...own, ...(isOther && { onOther: true }), safe: isOther && isSolid(always, hero.at) ? hero.safe : hero.at };
  if (hero.pressed > 0 && hero.rest === 0) {
    const { direction, goal, toward = goal } = wish;
    const heading = direction && !wish.toward ? Math.atan2(direction[1], direction[0])
      : toward && away(hero.at, toward) > 0.05 ? headingTo(hero.at, toward) : hero.turn;
    const landing = kind === "dash" ? findLanding(hero.at, heading, gaps, numbers) : undefined;
    const way = landing ? headingTo(hero.at, landing) : heading;
    hero = {
      ...hero, turn: hero.turn + Math.atan2(Math.sin(way - hero.turn), Math.cos(way - hero.turn)), pressed: 0,
      burst: { kind, heading: way, passed: 0, ...(landing && { flight: [hero.at, landing] as const }) },
    };
    return { hero, events: [{ kind, at: hero.at }] };
  }
  const { run, sprint } = numbers;
  return { hero: { ...hero, ...stepWalker(hero, wish, seconds, obstacles, wish.sprint ? { ...run, ...sprint } : run) }, events: [] };
}

function moveBurst(
  hero: Explorer, seconds: number, obstacles: Obstacles, gaps: readonly Gap[], numbers: MovementNumbers,
): { hero: Explorer; events: ExplorerEvent[] } {
  const { kind, heading, passed: before, flight } = hero.burst!, { far, time } = numbers[kind];
  const passed = Math.min(before + seconds, time), { burst: _, ...rest } = hero;
  const move = (far / time) * (passed - before), step: Spot = [Math.cos(heading) * move, Math.sin(heading) * move];
  const share = passed / time;
  const at: Spot = flight
    ? [flight[0][0] + (flight[1][0] - flight[0][0]) * share, flight[0][1] + (flight[1][1] - flight[0][1]) * share]
    : slide(obstacles, hero.at, step, numbers.run.radius);
  // Reaching over the edge with a foot is already a miss.
  const ahead: Spot = [hero.at[0] + step[0] + Math.cos(heading) * numbers.run.radius, hero.at[1] + step[1] + Math.sin(heading) * numbers.run.radius];
  if (kind === "dash" && !flight && gaps.some((gap) => isOverGap(gap, ahead))) {
    return { hero: { ...rest, missed: 0, speed: far / time }, events: [{ kind: "miss", at: hero.at }] };
  }
  const moved = { ...rest, at, speed: Math.min(numbers.run.speed, away(hero.at, at) / seconds), walked: hero.walked + away(hero.at, at) };
  if (passed >= time) return { hero: { ...moved, rest: numbers.rest, ...(flight && { speed: 0 }) }, events: [] };
  return { hero: { ...moved, burst: { kind, heading, passed, ...(flight && { flight }) } }, events: [] };
}

/** The hero flies on over the edge while sinking, and then stands where the dash began. */
function sink(hero: Explorer, seconds: number, numbers: MovementNumbers): { hero: Explorer; events: ExplorerEvent[] } {
  const missed = hero.missed! + seconds, { missed: _, ...rest } = hero;
  if (missed >= numbers.return) return { hero: { ...rest, at: hero.safe, speed: 0 }, events: [{ kind: "return", at: hero.safe }] };
  const move = hero.speed * 0.25 * seconds * Math.max(1 - missed / numbers.fall, 0);
  return { hero: { ...hero, missed, at: [hero.at[0] + Math.cos(hero.turn) * move, hero.at[1] + Math.sin(hero.turn) * move] }, events: [] };
}
