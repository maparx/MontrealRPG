import type { Motion } from "../core/animation.ts";

/** One way to walk or run: a recorded animation of a left and a right step. */
export interface Pace {
  readonly clip: string;
  /** Seconds, and metres per second at which the feet of the recording do not slide. */
  readonly length: number;
  readonly speed: number;
  /** When each foot stands under the body, in seconds, and how far to the left, in metres. */
  readonly steps: readonly { readonly time: number; readonly side: number }[];
  /** Metres per second in the game at which this pace is seen alone. */
  readonly at: number;
}

const STANDING = 0.6; // metres per second. Below it, the hero blends into standing still
const JOIN = 0.07; // seconds to blend into a dodge or dash
const PART = 0.16; // seconds to blend out of it
/** Where in the pace a dodge or dash lets go, so that the legs carry on: just before the next step lands. */
export const AFTER_BURST = 0.8;

/** How much of each pace is seen at a speed. The paces go from slow to fast. */
function shares(speed: number, paces: readonly Pace[]): number[] {
  return paces.map(({ at }, i) => {
    const slower = paces[i - 1]?.at, faster = paces[i + 1]?.at;
    if (speed < at) return slower === undefined ? 1 : Math.max((speed - slower) / (at - slower), 0);
    return faster === undefined ? 1 : Math.max((faster - speed) / (faster - at), 0);
  });
}

/** Metres that both steps together cover at a speed. All paces keep in step with each other, so they can blend. */
export function strideLength(speed: number, paces: readonly Pace[]): number {
  const seen = shares(speed, paces);
  return paces.reduce((sum, { length, speed: own }, i) => sum + seen[i]! * length * own, 0);
}

/** The feet that come down between two moments of the stride, counted in whole strides. */
export function stepsTaken(before: number, now: number, speed: number, paces: readonly Pace[]): { readonly side: number }[] {
  const seen = shares(speed, paces), { steps, length } = paces[seen.indexOf(Math.max(...seen))]!;
  return steps.filter(({ time }) => {
    const count = (stride: number) => Math.floor(stride - (time - steps[0]!.time) / length + 1e-9);
    return count(now) > count(before);
  });
}

/** What a hero who explores does now. `burst` tells how long a dodge or dash has lasted, or how long ago it ended, in seconds. */
export function animateExplorer(
  speed: number, stride: number, paces: readonly Pace[], time: number, burst: { readonly for: number } | { readonly endedFor: number },
): Motion[] {
  const during = "for" in burst ? Math.min((burst.for + 1 / 60) / JOIN, 1) : Math.max(1 - burst.endedFor / PART, 0);
  const moving = Math.min(speed / STANDING, 1), seen = shares(speed, paces);
  return [
    { clip: "dash", time: "for" in burst ? burst.for : Infinity, weight: during },
    ...paces.map(({ clip, length, steps }, i) => ({
      clip, time: (stride - Math.floor(stride)) * length + steps[0]!.time, weight: (1 - during) * moving * seen[i]!,
    })),
    { clip: "idle", time, weight: (1 - during) * (1 - moving) },
  ].filter(({ weight }) => weight > 0);
}
