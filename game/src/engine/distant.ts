import type { Vec3 } from "../core/matrix.ts";
import type { Part } from "../core/model-pack.ts";
import { UNITS_PER_METRE } from "../core/units.ts";

/** Metres from the camera after which things are drawn in a simpler version. */
export const DISTANT = 55;

const SMALLEST = 0.25 * UNITS_PER_METRE; // the length of the smallest part that still shows in the distance
const LEAVES_IN_ONE = 4; // Leaves and blades of grass become fewer and larger, so they cover the same area.

/** A part and its place in the list of its model, which decides its pattern. */
export type NumberedPart = readonly [part: Part, number: number];

export const isDistant = (eye: Vec3, centre: Vec3) =>
  Math.hypot(centre[0] - eye[0], centre[1] - eye[1], centre[2] - eye[2]) > DISTANT;

/** Leaves out what is too small to see in the distance. */
export function simplifyParts(parts: readonly Part[]): NumberedPart[] {
  let blades = 0;
  return parts.flatMap((part, i): NumberedPart[] => {
    if (part.shape !== "blade") return measureLength(part) < SMALLEST ? [] : [[part, i]];
    return blades++ % LEAVES_IN_ONE === 0 ? [[enlargeBlade(part), i]] : [];
  });
}

function measureLength({ shape, numbers }: Part): number {
  const [x, y, z, , a, b, c, radius] = numbers as [number, number, number, number, number, number, number, number];
  return shape === "rod" || shape === "cylinder"
    ? Math.max(Math.hypot(a - x, b - y, c - z), 2 * Math.max(numbers[3]!, radius)) : 2 * Math.max(a, b, c);
}

/** Makes a blade larger around its middle. */
function enlargeBlade(part: Part): Part {
  const scale = Math.sqrt(LEAVES_IN_ONE), { numbers } = part;
  const middle = [0, 1, 2].map((axis) => [0, 4, 8, 12].reduce((sum, corner) => sum + numbers[corner + axis]!, 0) / 4);
  return { ...part, numbers: numbers.map((value, i) => (i % 4 === 3 ? value : middle[i % 4]! + (value - middle[i % 4]!) * scale)) };
}
