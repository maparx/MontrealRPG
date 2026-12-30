import type { Vec3 } from "./matrix.ts";

/**
 * Each kind of surface has its own pattern in `engine/shaders/surface.frag.glsl`. Glass can be seen through, so it has a
 * shader of its own. Only blades can be made of it.
 */
export const MATERIAL_KINDS = [
  "rope", "leather", "wood", "iron", "ice", "stone", "ashlar", "slate", "snow", "glow", "bark", "brass", "brick", "flat",
  "pane", "copper", "granite", "limestone", "glass",
] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

export interface Material {
  readonly kind: MaterialKind;
  /** Linear light from 0 to 1. */
  readonly colour: Vec3;
  /** How strongly it gives off its own light. */
  readonly glow: number;
  /** How well snow settles on it: 0 for none, 1 for normal. */
  readonly snow: number;
}

export function material(kind: MaterialKind, hex: string, options: { glow?: number; snow?: number } = {}): Material {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new RangeError(`"${hex}" is not a colour`);
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => (((value >> shift) & 255) / 255) ** 2;
  return { kind, colour: [channel(16), channel(8), channel(0)], glow: options.glow ?? 0, snow: options.snow ?? 0 };
}
