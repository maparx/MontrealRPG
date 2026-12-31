import type { Motion } from "../core/animation.ts";
import type { StrikeNumbers, Fighter } from "../rules/fight.ts";
import type { Pace } from "./stride.ts";

/** What the game needs to know about a figure that fights. */
export interface Look {
  readonly figure: string;
  /** The running animation. Seconds, and metres per second at which its feet do not slide. */
  readonly runLength: number;
  readonly runSpeed: number;
  readonly steps: readonly { readonly time: number; readonly side: number }[];
  /** Metres. */
  readonly foot: { readonly length: number; readonly width: number };
  /** The attack animation: when the weapon passes the enemy, and when it ends. Seconds. */
  readonly strikeAt: number;
  readonly attackLength: number;
  /** Whether it has an animation for being hit. */
  readonly flinches: boolean;
  /** For a figure that explores: its ways to walk and run, from slow to fast. */
  readonly paces?: readonly Pace[];
}

const BLEND = 0.08; // seconds
const LIFT = 1.6; // most times faster than recorded that a weapon is raised. The start is skipped if that is not enough
const FLINCH = 0.35; // seconds

/** The time in the attack animation at which the weapon hits exactly when the rules say so. */
export function strikeTime(since: number, { length, hitsAfter }: StrikeNumbers, { strikeAt, attackLength }: Look): number {
  const start = Math.max(strikeAt - hitsAfter * LIFT, 0);
  if (since < hitsAfter) return start + (since / hitsAfter) * (strikeAt - start);
  return strikeAt + ((since - hitsAfter) / (length - hitsAfter)) * (attackLength - strikeAt);
}

/** The animations of a fighter at this moment. `time` drives the idle animation. */
export function animate(fighter: Fighter, fullSpeed: number, strike: StrikeNumbers, look: Look, time: number): Motion[] {
  const { fallen, hurt, speed, walked } = fighter;
  const run = Math.min(speed / (fullSpeed * 0.6), 1);
  const motions: Motion[] = [];
  let rest = 1;
  const add = (clip: string, at: number, share: number) => {
    motions.push({ clip, time: at, weight: rest * share });
    rest *= 1 - share;
  };
  const slope = (since: number, left = Infinity) => Math.min(Math.max(Math.min(since, left) / BLEND, 0), 1);
  if (fallen !== undefined) add("fall", fallen, slope(fallen + 0.02));
  if (fighter.strike !== undefined) {
    add("attack", strikeTime(fighter.strike, strike, look), slope(fighter.strike, strike.length - fighter.strike));
  }
  // During a strike there is no flinch, because the player must see the weapon come down.
  else if (look.flinches && hurt !== undefined && hurt < FLINCH) add("hurt", hurt, slope(hurt + 0.04, FLINCH - hurt));
  add("run", walked / look.runSpeed, run);
  add("idle", time, 1);
  return motions.filter(({ weight }) => weight > 0);
}
