import type { Material } from "../core/materials.ts";
import type { Part } from "../core/model-pack.ts";
import { type Vec3, subtract } from "../core/matrix.ts";
import { STRAIGHT, type Turn } from "./sculpt.ts";

/** A rod with round ends. Short, thick ones get flat ends. */
export function rod(from: Vec3, to: Vec3, startRadius: number, endRadius: number, material: Material): Part {
  const flat = startRadius > 1 && Math.hypot(...subtract(to, from)) < 0.8 * Math.max(startRadius, endRadius);
  const radii = [Math.max(0.12, startRadius), Math.max(0.12, endRadius)] as const;
  return {
    shape: flat ? "cylinder" : "rod",
    numbers: [...from, radii[0], ...to, radii[1], 0, 0, 0, 1, 0, 0, 0, 0],
    material,
  };
}

/** Rods joined end to end, with a radius at each point. */
export function rods(points: readonly Vec3[], radii: readonly number[], material: Material): Part[] {
  return points.slice(1).map((point, i) => rod(points[i]!, point, radii[i]!, radii[i + 1]!, material));
}

export function ball(centre: Vec3, size: number | Vec3, material: Material): Part {
  return { shape: "ball", numbers: solid(centre, typeof size === "number" ? [size, size, size] : size), material };
}

/** `foot` is the middle of the lower face. `size` is the full width, depth and height. */
export function box(foot: Vec3, size: Vec3, material: Material, turn: Turn = STRAIGHT): Part {
  return { shape: "box", numbers: standing(foot, size, turn), material };
}

/** A box with random corners struck off. The seed decides which. */
export function rock(foot: Vec3, size: Vec3, material: Material, turn: Turn, seed: number): Part {
  return { shape: "rock", numbers: standing(foot, size, turn), material, seed };
}

/** A thin flat piece that sways in the wind: two corners at its foot, then two at its tip. */
export function blade(corners: readonly [Vec3, Vec3, Vec3, Vec3], material: Material, seed: number): Part {
  const [a, b, c, d] = corners;
  return { shape: "blade", numbers: [...a, 0, ...b, 0, ...c, seed, ...d, 0], material };
}

function standing([x, y, z]: Vec3, [width, depth, height]: Vec3, turn: Turn): number[] {
  return solid([x, y, z + height / 2], [width / 2, depth / 2, height / 2], turn);
}

function solid(centre: Vec3, half: Vec3, turn: Turn = STRAIGHT): number[] {
  const [cy, cp, cr] = turn.map((angle) => Math.cos(angle / 2)) as unknown as Vec3;
  const [sy, sp, sr] = turn.map((angle) => Math.sin(angle / 2)) as unknown as Vec3;
  const quaternion = [
    sr * cp * cy - cr * sp * sy,
    cr * sp * cy + sr * cp * sy,
    cr * cp * sy - sr * sp * cy,
    cr * cp * cy + sr * sp * sy,
  ].map((value) => value + 0); // turns -0 into 0, which files can hold
  return [...centre, 0, ...half.map((value) => Math.max(0.1, value)), 0, ...quaternion, 0, 0, 0, 0];
}
