import type { Camera } from "../engine/look.ts";
import type { Spot } from "../rules/obstacles.ts";

/** A spot where the camera lowers, so that the player sees the distance. */
export interface Overlook {
  readonly at: Spot;
  /** Metres from the spot at which the camera begins to lower. It is lowest within a third of them. */
  readonly reach: number;
  readonly pitch: number;
  readonly distance: number;
  /** Metres that the camera rises. Then it can look up a hill without reaching into the ground. */
  readonly lift?: number;
}

/**
 * The camera for a hero who stands here. It only follows from the place, so walking back undoes it. The direction of the
 * camera stays, so the keys keep their meaning.
 */
export function lowerCamera(camera: Camera, overlooks: readonly Overlook[], [x, y]: Spot): Camera {
  let { pitch, distance, target: [, , height] } = camera;
  for (const { at, reach, lift = 0, ...low } of overlooks) {
    const near = Math.min(Math.max((1 - Math.hypot(at[0] - x, at[1] - y) / reach) * 1.5, 0), 1);
    const share = near * near * (3 - 2 * near);
    pitch += (low.pitch - pitch) * share;
    distance += (low.distance - distance) * share;
    height += lift * share;
  }
  return { ...camera, pitch, distance, target: [camera.target[0], camera.target[1], height] };
}
