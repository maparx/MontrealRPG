import type { Vec3 } from "../core/matrix.ts";

/** Colours are linear light from 0 to 1. */
export interface Scene {
  readonly background: Vec3;
  readonly camera: { readonly eye: Vec3; readonly target: Vec3; readonly fieldOfView: number };
  readonly light: { readonly direction: Vec3; readonly colour: Vec3; readonly ambient: Vec3 };
  readonly boxes: readonly { readonly centre: Vec3; readonly size: Vec3; readonly colour: Vec3 }[];
}
