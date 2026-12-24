import { CLIP_RATE, type Clip, type Figure } from "./figure.ts";
import type { Vec3 } from "./matrix.ts";

/** A clip at one moment. Several motions together make one pose, each by its share of the total weight. */
export interface Motion {
  readonly clip: string;
  /** Seconds since the clip began. */
  readonly time: number;
  readonly weight: number;
}

/** Seconds from the first frame to the last. */
export function clipLength({ frames }: Clip): number {
  return (frames - 1) / CLIP_RATE;
}

/**
 * Writes three rows of four numbers for each bone. They lead from a point on the resting figure to where the pose
 * puts it.
 */
export function poseFigure(figure: Figure, motions: readonly Motion[], result: Float32Array): void {
  const count = figure.parents.length;
  const rotations = new Float32Array(count * 4), positions = new Float32Array(count * 3);
  let total = 0;
  for (const { weight } of motions) total += weight;
  if (!(total > 0)) throw new RangeError("A pose needs at least one motion with weight");
  for (const { clip: name, time, weight } of motions) {
    const clip = figure.clips[name];
    if (!clip) throw new Error(`This figure has no clip called "${name}"`);
    addClip(clip, time, weight / total, rotations, positions);
  }

  const world = new Float32Array(count * 12), local = new Float32Array(12);
  for (let bone = 0; bone < count; bone++) {
    writeLocal(rotations, positions, bone, local);
    const parent = figure.parents[bone]!;
    if (parent < 0) world.set(local, bone * 12);
    else multiplyRows(world, parent * 12, local, 0, world, bone * 12);
    multiplyRows(world, bone * 12, figure.inverseRest, bone * 12, result, bone * 12);
  }
}

/** Where each bone starts in the resting figure, in metres. */
export function restingBones({ parents, inverseRest }: Figure): Vec3[] {
  return parents.map((_, bone) => {
    const m = inverseRest.subarray(bone * 12, bone * 12 + 12);
    return [0, 1, 2].map((axis) => -(m[axis]! * m[3]! + m[4 + axis]! * m[7]! + m[8 + axis]! * m[11]!)) as unknown as Vec3;
  });
}

/** Moves a point of the resting figure along with one bone of a pose. */
export function movePoint(pose: Float32Array, bone: number, [x, y, z]: Vec3): Vec3 {
  const row = (at: number) => pose[at]! * x + pose[at + 1]! * y + pose[at + 2]! * z + pose[at + 3]!;
  return [row(bone * 12), row(bone * 12 + 4), row(bone * 12 + 8)];
}

function addClip(clip: Clip, time: number, share: number, rotations: Float32Array, positions: Float32Array): void {
  const last = clip.frames - 1;
  const frame = time * CLIP_RATE;
  const at = clip.loops && last > 0 ? frame - Math.floor(frame / last) * last : Math.min(Math.max(frame, 0), last);
  const first = Math.floor(at), second = Math.min(first + 1, last), between = at - first;
  const bones = rotations.length / 4;
  for (const [source, weight] of [[first, (1 - between) * share], [second, between * share]] as const) {
    if (weight === 0) continue;
    for (let bone = 0; bone < bones; bone++) {
      const from = (source * bones + bone) * 4, to = bone * 4;
      // Two opposite sets of numbers mean the same rotation. Add the one that is closest to what is there.
      let match = 0;
      for (let i = 0; i < 4; i++) match += clip.rotations[from + i]! * rotations[to + i]!;
      const signed = match < 0 ? -weight : weight;
      for (let i = 0; i < 4; i++) rotations[to + i]! += clip.rotations[from + i]! * signed;
    }
    const from = source * bones * 3;
    for (let i = 0; i < positions.length; i++) positions[i]! += clip.positions[from + i]! * weight;
  }
}

function writeLocal(rotations: Float32Array, positions: Float32Array, bone: number, out: Float32Array): void {
  const at = bone * 4;
  let x = rotations[at]!, y = rotations[at + 1]!, z = rotations[at + 2]!, w = rotations[at + 3]!;
  const scale = 1 / Math.hypot(x, y, z, w);
  x *= scale;
  y *= scale;
  z *= scale;
  w *= scale;
  out[0] = 1 - 2 * (y * y + z * z);
  out[1] = 2 * (x * y - z * w);
  out[2] = 2 * (x * z + y * w);
  out[3] = positions[bone * 3]!;
  out[4] = 2 * (x * y + z * w);
  out[5] = 1 - 2 * (x * x + z * z);
  out[6] = 2 * (y * z - x * w);
  out[7] = positions[bone * 3 + 1]!;
  out[8] = 2 * (x * z - y * w);
  out[9] = 2 * (y * z + x * w);
  out[10] = 1 - 2 * (x * x + y * y);
  out[11] = positions[bone * 3 + 2]!;
}

/** Multiplies two sets of three rows of four numbers. The missing fourth row is 0, 0, 0, 1. */
function multiplyRows(
  a: Float32Array, atA: number, b: Float32Array, atB: number, out: Float32Array, atOut: number,
): void {
  for (let row = 0; row < 12; row += 4) {
    const x = a[atA + row]!, y = a[atA + row + 1]!, z = a[atA + row + 2]!;
    for (let column = 0; column < 4; column++) {
      out[atOut + row + column] = x * b[atB + column]! + y * b[atB + 4 + column]! + z * b[atB + 8 + column]! +
        (column === 3 ? a[atA + row + 3]! : 0);
    }
  }
}
