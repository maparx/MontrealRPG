import type { Spot } from "./obstacles.ts";

/** A spot that leads to a place with another map. See `docs/design/systems/ways.md`. */
export interface Way {
  readonly at: Spot;
  /** Metres from the spot at which it takes the hero. */
  readonly reach: number;
  /** The name of the other place. */
  readonly to: string;
  /** Where the hero stands there, and the direction they look in. */
  readonly arrive: Spot;
  readonly turn: number;
}

export interface WayNumbers {
  /** Seconds until the picture is dark, and until it is back. */
  readonly fade: number;
  /** Metres beyond the reach of a way that the hero has to go away before any way works again. */
  readonly leave: number;
}

/** Moving from one map to another. */
export interface Travel {
  /** The way that takes the hero now. */
  readonly way?: Way;
  /** From 0 to 1. */
  readonly dark: number;
  /** Whether the hero just arrived, and still stands on a way. */
  readonly isSpent: boolean;
}

export const NOT_TRAVELLING: Travel = { dark: 0, isSpent: true };

/** Moves the picture towards dark or back. Once it is dark with a way, the caller changes the place and calls `arrive`. */
export function stepTravel(before: Travel, ways: readonly Way[], hero: Spot, seconds: number, { fade, leave }: WayNumbers): Travel {
  if (before.way) return { ...before, dark: Math.min(before.dark + seconds / fade, 1) };
  const dark = Math.max(before.dark - seconds / fade, 0);
  const isNear = (more: number) => ways.find(({ at, reach }) => Math.hypot(at[0] - hero[0], at[1] - hero[1]) < reach + more);
  if (before.isSpent) return { dark, isSpent: isNear(leave) !== undefined };
  const way = isNear(0);
  return { ...(way && { way }), dark, isSpent: false };
}

export const arrive = ({ dark }: Travel): Travel => ({ dark, isSpent: true });
