import type { Vec3 } from "../core/matrix.ts";

/** The light, air and weather of a place. Colours are linear light, and the sun may be brighter than 1. */
export interface Look {
  readonly sun: { readonly direction: Vec3; readonly colour: Vec3 };
  readonly skyColour: Vec3;
  /** Light that bounces up from the ground. */
  readonly groundColour: Vec3;
  readonly fog: {
    readonly colour: Vec3;
    /** Where haze begins, as a share of the distance from the camera to what it looks at. */
    readonly start: number;
    /** How fast haze thickens per metre. */
    readonly density: number;
    /** Mist that lies on the ground, from 0 to 1. */
    readonly mist: number;
  };
  readonly exposure: number;
  readonly saturation: number;
  readonly shadowTint: Vec3;
  readonly highlightTint: Vec3;
  /** How much snow lies on the ground. 0 leaves it bare, and 0.4 leaves thin patches. */
  readonly snowCover: number;
  /** Flakes, or thin drops that fall straight when `isRain` is set. Metres per second. */
  readonly snowfall: { readonly flakes: number; readonly velocity: Vec3; readonly isRain?: boolean };
  /** How far grass and cloth sway. */
  readonly wind: number;
}

/** How lamps of one kind shine. */
export interface LampKind {
  readonly colour: Vec3;
  readonly strength: number;
  /** Metres. */
  readonly reach: number;
  /** How much the light wavers, from 0 to 1. */
  readonly flicker: number;
  /** Radius of the visible glow in metres. 0 shows none. */
  readonly halo: number;
  /** Lights things without showing where the light comes from. */
  readonly hidden?: boolean;
  /** Height of open flames in metres, with sparks and smoke above them. 0 shows none. */
  readonly flames: number;
  readonly castsShadow: boolean;
}

export interface Camera {
  readonly target: Vec3;
  /** Metres. */
  readonly distance: number;
  /** Radians above the horizon. */
  readonly pitch: number;
  /** Where the camera stands, in radians counterclockwise from x. */
  readonly yaw: number;
  /** Vertical angle in radians. */
  readonly fieldOfView: number;
}

/** Settings that trade detail for speed. */
export interface Detail {
  readonly shadowSamples: number;
  readonly shadowSteps: number;
  readonly shadowSize: number;
  /** Width in pixels of the painted picture of one ground tile. */
  readonly groundSize: number;
  /** Squares along each side of the mesh of one ground tile. */
  readonly groundSteps: number;
  /** Width in pixels of the map of footprints around the camera. */
  readonly footprintSize: number;
  /** Metres ahead up to which houses, trees and other things are drawn. */
  readonly sight: number;
  /** The most pixels to draw. Larger screens get an enlarged picture. */
  readonly mostPixels: number;
}

export const HIGH_DETAIL: Detail = {
  shadowSamples: 14, shadowSteps: 20, shadowSize: 2048, groundSize: 1024, groundSteps: 72,
  footprintSize: 2048, sight: 200, mostPixels: 1920 * 1080,
};
export const LOW_DETAIL: Detail = {
  shadowSamples: 10, shadowSteps: 10, shadowSize: 1536, groundSize: 512, groundSteps: 40,
  footprintSize: 1024, sight: 140, mostPixels: 1600 * 900,
};
