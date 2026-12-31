import type { Spot } from "./obstacles.ts";

/** A spot where the hero goes over into the other world. */
export interface CrossingSpot {
  readonly at: Spot;
  /** Metres from the spot at which it takes the hero. */
  readonly reach: number;
}

export interface CrossingNumbers {
  /** Seconds that time stands still. */
  readonly length: number;
  /** Metres that the hero has to go away before the spot works again. */
  readonly leave: number;
  /** Metres at which the other world gets ready. */
  readonly nearby: number;
}

export interface Crossing {
  /** Seconds since the crossing began, while it lasts. */
  readonly passed?: number;
  /** Whether the hero still has to leave the spot before it works again. */
  readonly isSpent: boolean;
}

export const NOT_CROSSING: Crossing = { isSpent: false };

/** Moves the crossing on. It begins in the step in which `passed` becomes 0. */
export function stepCrossing(before: Crossing, spot: CrossingSpot, hero: Spot, seconds: number, numbers: CrossingNumbers): Crossing {
  if (before.passed !== undefined) {
    const passed = before.passed + seconds;
    return passed < numbers.length ? { passed, isSpent: true } : { isSpent: true };
  }
  const away = Math.hypot(hero[0] - spot.at[0], hero[1] - spot.at[1]);
  if (before.isSpent) return { isSpent: away < numbers.leave };
  return away < spot.reach ? { passed: 0, isSpent: true } : before;
}
