import type { Gap } from "./explorer.ts";
import type { Obstacles, Spot } from "./obstacles.ts";

/** See `docs/design/systems/turning.md`. Metres and seconds. */
export interface TurningNumbers {
  readonly radius: number;
  /** From the hero to the middle of the circle. */
  readonly ahead: number;
  /** How long the circle grows. */
  readonly opens: number;
  /** How long it is there, from the press to the end. */
  readonly lasts: number;
  /** How long it shrinks at the end. */
  readonly closes: number;
  /** From one turn to the next. */
  readonly rest: number;
  /** How near a lamp has to be to drain it. */
  readonly reach: number;
  /** Until a drained lamp burns again. */
  readonly relight: number;
}

export interface Turning {
  /** A piece of ground that shows the other world. */
  readonly circle?: { readonly at: Spot; readonly passed: number };
  /** Until the power is ready. */
  readonly rest: number;
  /** Lamps that are dark for now, and for how long. */
  readonly drained: readonly { readonly at: Spot; readonly left: number }[];
}

export type TurningEvent = { readonly kind: "turn" | "close" | "drain" | "refuse"; readonly at: Spot };

export interface Ground {
  readonly obstacles: Obstacles;
  readonly gaps: readonly Gap[];
}

export const NOT_TURNED: Turning = { rest: 0, drained: [] };

const away = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** How large the circle is now. */
export function radiusOf({ circle }: Turning, { radius, opens, lasts, closes }: TurningNumbers): number {
  if (!circle) return 0;
  return radius * Math.sqrt(Math.max(Math.min(circle.passed / opens, (lasts - circle.passed) / closes, 1), 0));
}

/** The burning lamp that a press would drain. `here` are the lamps of this world, and `there` those of the other one. */
export function findLamp(
  { circle, drained }: Turning, hero: Spot, here: readonly Spot[], there: readonly Spot[], radius: number, { reach }: TurningNumbers,
): Spot | undefined {
  const isTurned = (at: Spot) => circle !== undefined && away(at, circle.at) < radius;
  return [...here.filter((at) => !isTurned(at)), ...there.filter(isTurned)]
    .filter((at) => away(at, hero) <= reach && !drained.some((lamp) => away(lamp.at, at) < 0.01))
    .sort((a, b) => away(a, hero) - away(b, hero))[0];
}

/** Moves the power on by a short time. `press` holds the direction in which the hero turns the ground, in radians. */
export function stepTurning(
  before: Turning, press: number | undefined, hero: Spot, here: readonly Spot[], there: readonly Spot[], seconds: number, numbers: TurningNumbers,
): { readonly turning: Turning; readonly events: readonly TurningEvent[] } {
  const events: TurningEvent[] = [], { ahead, lasts, relight } = numbers;
  let { circle } = before, rest = Math.max(before.rest - seconds, 0);
  let drained = before.drained.map(({ at, left }) => ({ at, left: left - seconds })).filter(({ left }) => left > 0);
  if (circle) {
    circle = { ...circle, passed: circle.passed + seconds };
    if (circle.passed >= lasts) {
      events.push({ kind: "close", at: circle.at });
      circle = undefined;
    }
  }
  if (press !== undefined) {
    const now: Turning = { ...(circle && { circle }), rest, drained };
    const lamp = rest > 0 ? findLamp(now, hero, here, there, radiusOf(now, numbers), numbers) : undefined;
    if (rest === 0) {
      circle = { at: [hero[0] + Math.cos(press) * ahead, hero[1] + Math.sin(press) * ahead], passed: 0 };
      rest = numbers.rest;
      events.push({ kind: "turn", at: circle.at });
    } else if (lamp) {
      rest = 0;
      drained = [...drained, { at: lamp, left: relight }];
      events.push({ kind: "drain", at: lamp });
    } else events.push({ kind: "refuse", at: hero });
  }
  return { turning: { ...(circle && { circle }), rest, drained }, events };
}

/** What stops a body while a circle shows the other world. */
export function turnGround({ obstacles, gaps }: Ground, other: Pick<Ground, "obstacles">, at: Spot, radius: number): Ground {
  if (radius <= 0) return { obstacles, gaps };
  return { obstacles: { ...obstacles, turned: { at, radius, obstacles: other.obstacles } }, gaps: gaps.map((gap) => ({ ...gap, turned: { at, radius } })) };
}
