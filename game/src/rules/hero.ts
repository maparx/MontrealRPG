import { type Obstacles, type Spot, slide } from "./obstacles.ts";

/** See `docs/design/systems/combat.md`, "Moving". */
export interface HeroNumbers {
  /** Metres per second. */
  readonly speed: number;
  /** Seconds from standing still to full speed, and back. */
  readonly startTime: number;
  /** Radians per second. */
  readonly turnSpeed: number;
  /** Metres. */
  readonly radius: number;
}

/** What the player wants: to go in a direction, or to a spot. With neither, the hero stops. */
export interface Wish {
  /** Its length, up to 1, sets the speed. */
  readonly direction?: Spot;
  readonly goal?: Spot;
}

export interface Hero {
  readonly at: Spot;
  /** Radians, counterclockwise on the map. */
  readonly turn: number;
  /** Metres per second. */
  readonly speed: number;
  /** Metres walked since the start. */
  readonly walked: number;
}

const ASIDE = 1; // radians

/** Moves the hero on by a short time. */
export function stepHero(
  hero: Hero, { direction, goal }: Wish, seconds: number, obstacles: Obstacles, numbers: HeroNumbers,
): Hero {
  const change = (numbers.speed / numbers.startTime) * seconds;
  const wanted: Spot = direction ?? (goal ? [goal[0] - hero.at[0], goal[1] - hero.at[1]] : [0, 0]);
  const length = Math.hypot(...wanted);
  // Slow down in time to stop on the goal.
  const most = direction ? numbers.speed * Math.min(length, 1)
    : Math.min(numbers.speed, Math.sqrt((2 * numbers.speed * length) / numbers.startTime));
  const gradual = Math.min(Math.max(most, hero.speed - change), hero.speed + change);
  const speed = goal && !direction ? Math.min(gradual, length / seconds) : gradual;
  if (length < 1e-6) {
    // Without a direction, a last step straight ahead looks like slowing down.
    return speed > 0 ? walk(hero, hero.turn, hero.turn, speed, seconds, obstacles, numbers) : { ...hero, speed: 0 };
  }
  const heading = Math.atan2(wanted[1], wanted[0]);
  const rest = Math.atan2(Math.sin(heading - hero.turn), Math.cos(heading - hero.turn));
  const mostTurn = numbers.turnSpeed * seconds;
  const turn = hero.turn + Math.min(Math.max(rest, -mostTurn), mostTurn);
  const ahead = walk(hero, heading, turn, speed, seconds, obstacles, numbers);
  if (direction || ahead.speed > speed * 0.3) return ahead;
  // Something is exactly in the way to the goal. A step to one side is enough to slide past a lamp or a barrel.
  const aside = walk(hero, heading + ASIDE, turn, speed, seconds, obstacles, numbers);
  return aside.speed > ahead.speed ? aside : ahead;
}

function walk(
  hero: Hero, heading: number, turn: number, speed: number, seconds: number, obstacles: Obstacles,
  { radius }: HeroNumbers,
): Hero {
  const move: Spot = [Math.cos(heading) * speed * seconds, Math.sin(heading) * speed * seconds];
  const at = slide(obstacles, hero.at, move, radius);
  const moved = Math.hypot(at[0] - hero.at[0], at[1] - hero.at[1]);
  // Against a wall the hero stands still instead of running on the spot.
  return { at, turn, speed: Math.min(speed, moved / seconds), walked: hero.walked + moved };
}
