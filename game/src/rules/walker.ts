import { type Obstacles, type Spot, slide } from "./obstacles.ts";

/** See `docs/design/systems/combat.md`, "Moving". */
export interface WalkNumbers {
  /** Metres per second. */
  readonly speed: number;
  /** Seconds from standing still to full speed, and back. */
  readonly startTime: number;
  /** Radians per second. */
  readonly turnSpeed: number;
  /** Metres. */
  readonly radius: number;
}

/** What a walker wants: to go in a direction, or to a spot. With neither, the walker stops. */
export interface Wish {
  /** Its length, up to 1, sets the speed. */
  readonly direction?: Spot;
  readonly goal?: Spot;
}

export interface Walker {
  readonly at: Spot;
  /** Radians, counterclockwise on the map. */
  readonly turn: number;
  /** Metres per second. */
  readonly speed: number;
  /** Metres walked since the start. */
  readonly walked: number;
}

const ASIDE = 1; // radians

/** Moves the walker on by a short time. */
export function stepWalker(
  walker: Walker, { direction, goal }: Wish, seconds: number, obstacles: Obstacles, numbers: WalkNumbers,
): Walker {
  const change = (numbers.speed / numbers.startTime) * seconds;
  const wanted: Spot = direction ?? (goal ? [goal[0] - walker.at[0], goal[1] - walker.at[1]] : [0, 0]);
  const length = Math.hypot(...wanted);
  // Slow down in time to stop on the goal.
  const most = direction ? numbers.speed * Math.min(length, 1)
    : Math.min(numbers.speed, Math.sqrt((2 * numbers.speed * length) / numbers.startTime));
  const gradual = Math.min(Math.max(most, walker.speed - change), walker.speed + change);
  const speed = goal && !direction ? Math.min(gradual, length / seconds) : gradual;
  if (length < 1e-6) {
    // Without a direction, a last step straight ahead looks like slowing down.
    return speed > 0 ? walk(walker, walker.turn, walker.turn, speed, seconds, obstacles, numbers) : { ...walker, speed: 0 };
  }
  const heading = Math.atan2(wanted[1], wanted[0]);
  const rest = Math.atan2(Math.sin(heading - walker.turn), Math.cos(heading - walker.turn));
  const mostTurn = numbers.turnSpeed * seconds;
  const turn = walker.turn + Math.min(Math.max(rest, -mostTurn), mostTurn);
  const ahead = walk(walker, heading, turn, speed, seconds, obstacles, numbers);
  if (direction || ahead.speed > speed * 0.3) return ahead;
  // Something is exactly in the way to the goal. A step to one side is enough to slide past a lamp or a barrel.
  const aside = walk(walker, heading + ASIDE, turn, speed, seconds, obstacles, numbers);
  return aside.speed > ahead.speed ? aside : ahead;
}

function walk(
  walker: Walker, heading: number, turn: number, speed: number, seconds: number, obstacles: Obstacles,
  { radius }: WalkNumbers,
): Walker {
  const move: Spot = [Math.cos(heading) * speed * seconds, Math.sin(heading) * speed * seconds];
  const at = slide(obstacles, walker.at, move, radius);
  const moved = Math.hypot(at[0] - walker.at[0], at[1] - walker.at[1]);
  // Against a wall the walker stands still instead of running on the spot.
  return { at, turn, speed: Math.min(speed, moved / seconds), walked: walker.walked + moved };
}
