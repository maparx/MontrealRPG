/** The point on the map where sounds are heard, and which way its right side points. */
export interface Ear {
  /** Metres. */
  readonly at: readonly [number, number];
  /** The direction to the right of the screen, in radians. */
  readonly right: number;
}

const NEAR = 5; // metres at which a sound has half its loudness
const FAR = 30; // metres at which it is gone
const WIDTH = 12; // metres to the side at which a sound comes mostly from one side
const MOST_SIDE = 0.8;

/** How loud a sound is, from 0 to 1, and how far it is to the left (-1) or right (1). */
export function hear(ear: Ear, [x, y]: readonly [number, number]): { readonly loudness: number; readonly side: number } {
  const awayX = x - ear.at[0], awayY = y - ear.at[1], distance = Math.hypot(awayX, awayY);
  const across = awayX * Math.cos(ear.right) + awayY * Math.sin(ear.right);
  return {
    loudness: Math.max(1 - distance / FAR, 0) / (1 + (distance / NEAR) ** 2),
    side: Math.min(Math.max(across / WIDTH, -1), 1) * MOST_SIDE,
  };
}
