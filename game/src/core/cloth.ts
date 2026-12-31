import { type Vec3, add, dot, subtract } from "./matrix.ts";

/** A capsule between two bones that cloth cannot enter. */
export interface ClothBody {
  readonly from: number;
  readonly to: number;
  /** Metres. */
  readonly radius: number;
}

/** A loose piece of a figure, such as a cape. Distances are in metres, on the resting figure. */
export interface ClothShape {
  /** The bone that it hangs from. */
  readonly bone: number;
  readonly positions: Float32Array;
  readonly pictureAt: Float32Array;
  readonly indices: Uint16Array;
  /** Points higher than this are sewn on. */
  readonly seam: number;
  readonly bodies: readonly ClothBody[];
  /** How quickly it takes on the speed of the air, per second. Heavy cloth has a low number. */
  readonly drag?: number;
}

/** Moves a point of the resting figure to where it is now. */
export type PlacePoint = (bone: number, point: Vec3) => Vec3;

const STEP = 1 / 90; // seconds
const MOST_STEPS = 6; // per frame, so a slow computer does not fall further behind
const ROUNDS = 5;
const GRAVITY = 9.8;
const DRAG = 2.2; // per second, for cloth that does not say
const BEND = 0.12; // 0 folds freely, 1 is a board
const SETTLE = 1.5; // seconds of movement before cloth first shows
const JUMP = 1; // metres that the seam can move in a frame before cloth starts afresh
const SKIN = 0.015; // metres between cloth and body

interface Link {
  readonly a: number;
  readonly b: number;
  readonly length: number;
  readonly strength: number;
}

/** Cloth as points that pull on each other. It hangs from its seam, drifts in the wind and slides over the body. */
export class Cloth {
  /** Three numbers per point of the shape, in the world. */
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  private readonly shape: ClothShape;
  /** For each point of the shape, its particle. Points at the same spot share one, so seams stay closed. */
  private readonly particleOf: Uint16Array;
  private readonly rest: readonly Vec3[];
  private readonly sewn: readonly boolean[];
  private readonly links: readonly Link[];
  /** For each body, how close each particle may come. Never more than where the cloth was modelled. */
  private readonly gaps: readonly Float32Array[];
  private readonly now: Float32Array;
  private readonly before: Float32Array;
  private time: number | undefined;
  private left = 0;

  /** `bones` holds the place of each bone in the resting figure. */
  constructor(shape: ClothShape, bones: readonly Vec3[]) {
    this.shape = shape;
    const { positions, indices, seam, bodies } = shape;
    const found = new Map<string, number>(), rest: Vec3[] = [];
    this.particleOf = Uint16Array.from({ length: positions.length / 3 }, (_, point) => {
      const at = [...positions.subarray(point * 3, point * 3 + 3)] as unknown as Vec3;
      const key = at.map((value) => Math.round(value * 1000)).join();
      if (!found.has(key)) found.set(key, rest.push(at) - 1);
      return found.get(key)!;
    });
    this.rest = rest;
    this.sewn = rest.map((at) => at[2] > seam);
    if (!this.sewn.includes(true)) throw new Error("Cloth needs at least one point above its seam");
    this.links = linkPoints(rest, indices, this.particleOf);
    this.gaps = bodies.map(({ from, to, radius }) =>
      Float32Array.from(rest, (at) => Math.min(radius, distanceToLine(at, bones[from]!, bones[to]!))));
    this.now = new Float32Array(rest.length * 3);
    this.before = new Float32Array(rest.length * 3);
    this.positions = new Float32Array(positions.length);
    this.normals = new Float32Array(positions.length);
  }

  /**
   * Moves the cloth on to `time`, in seconds. `wind` is in metres per second. `boneAt` tells where a bone is now, and
   * `floor` is the height of the ground.
   */
  move(time: number, place: PlacePoint, boneAt: (bone: number) => Vec3, wind: Vec3, floor: number): void {
    const { shape, rest, sewn } = this;
    const targets = rest.map((at) => place(shape.bone, at));
    const passed = this.time === undefined ? Infinity : time - this.time;
    this.time = time;
    const anchor = sewn.indexOf(true);
    const jumped = Math.hypot(...targets[anchor]!.map((value, axis) => value - this.now[anchor * 3 + axis]!)) > JUMP;
    const ends = shape.bodies.map(({ from, to }) => [boneAt(from), boneAt(to)] as const);
    if (passed < 0 || passed > SETTLE || jumped) {
      targets.forEach((at, i) => this.now.set(at, i * 3));
      this.before.set(this.now);
      this.left = 0;
      for (let done = 0; done < SETTLE; done += STEP) this.step(time - SETTLE + done, targets, 1, ends, wind, floor);
    } else {
      this.left = Math.min(this.left + passed, STEP * MOST_STEPS);
      const steps = Math.floor(this.left / STEP);
      this.left -= steps * STEP;
      for (let i = 1; i <= steps; i++) {
        this.step(time - (steps - i) * STEP, targets, 1 / (steps - i + 1), ends, wind, floor);
      }
    }
    this.writeSurface();
  }

  /** `share` is how much of the way to its target the seam moves in this step. */
  private step(
    time: number, targets: readonly Vec3[], share: number, ends: readonly (readonly [Vec3, Vec3])[], wind: Vec3,
    floor: number,
  ): void {
    const { now, before, sewn } = this;
    const gust = 0.75 + 0.35 * Math.sin(time * 2.3) + 0.2 * Math.sin(time * 5.1 + 1);
    for (let i = 0; i < sewn.length; i++) {
      const ripple = gust + 0.35 * Math.sin(time * 7 + i * 1.7);
      for (let axis = 0; axis < 3; axis++) {
        const at = i * 3 + axis, here = now[at]!;
        if (sewn[i]) now[at] = here + (targets[i]![axis]! - here) * share;
        else {
          const speed = (here - before[at]!) / STEP;
          const push = (this.shape.drag ?? DRAG) * (wind[axis]! * ripple - speed) - (axis === 2 ? GRAVITY : 0);
          now[at] = here + (speed + push * STEP) * STEP;
        }
        before[at] = here;
      }
    }
    for (let round = 0; round < ROUNDS; round++) {
      for (const { a, b, length, strength } of this.links) this.pull(a * 3, b * 3, length, strength, sewn[a]!, sewn[b]!);
      this.pushOut(ends, floor);
    }
  }

  private pull(a: number, b: number, length: number, strength: number, holdA: boolean, holdB: boolean): void {
    if (holdA && holdB) return;
    const { now } = this;
    const x = now[b]! - now[a]!, y = now[b + 1]! - now[a + 1]!, z = now[b + 2]! - now[a + 2]!;
    const far = Math.sqrt(x * x + y * y + z * z) || 1e-6, move = ((far - length) / far) * strength;
    const partA = holdA ? 0 : holdB ? move : move / 2, partB = holdB ? 0 : holdA ? move : move / 2;
    now[a]! += x * partA;
    now[a + 1]! += y * partA;
    now[a + 2]! += z * partA;
    now[b]! -= x * partB;
    now[b + 1]! -= y * partB;
    now[b + 2]! -= z * partB;
  }

  private pushOut(ends: readonly (readonly [Vec3, Vec3])[], floor: number): void {
    const { now, before, sewn } = this;
    for (let i = 0; i < sewn.length; i++) {
      if (sewn[i]) continue;
      const at = i * 3;
      for (let body = 0; body < ends.length; body++) {
        // This runs for every point in every round, so it makes no lists.
        const [from, to] = ends[body]!, gap = this.gaps[body]![i]!;
        const lineX = to[0] - from[0], lineY = to[1] - from[1], lineZ = to[2] - from[2];
        const toX = now[at]! - from[0], toY = now[at + 1]! - from[1], toZ = now[at + 2]! - from[2];
        const length = lineX * lineX + lineY * lineY + lineZ * lineZ || 1;
        const share = Math.min(Math.max((toX * lineX + toY * lineY + toZ * lineZ) / length, 0), 1);
        const x = toX - lineX * share, y = toY - lineY * share, z = toZ - lineZ * share;
        const far = Math.sqrt(x * x + y * y + z * z);
        if (far >= gap || far === 0) continue;
        const move = gap / far - 1, kept = 0.8; // rubbing slows it down
        now[at]! += x * move;
        now[at + 1]! += y * move;
        now[at + 2]! += z * move;
        before[at]! += (now[at]! - before[at]!) * (1 - kept);
        before[at + 1]! += (now[at + 1]! - before[at + 1]!) * (1 - kept);
        before[at + 2]! += (now[at + 2]! - before[at + 2]!) * (1 - kept);
      }
      if (now[at + 2]! < floor + SKIN) {
        now[at + 2] = floor + SKIN;
        for (let axis = 0; axis < 3; axis++) before[at + axis]! += (now[at + axis]! - before[at + axis]!) * 0.5;
      }
    }
  }

  private writeSurface(): void {
    const { now, particleOf, positions, normals, shape: { indices } } = this;
    const facing = new Float32Array(now.length);
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => particleOf[indices[i + k]!]! * 3) as [number, number, number];
      const ux = now[b]! - now[a]!, uy = now[b + 1]! - now[a + 1]!, uz = now[b + 2]! - now[a + 2]!;
      const vx = now[c]! - now[a]!, vy = now[c + 1]! - now[a + 1]!, vz = now[c + 2]! - now[a + 2]!;
      for (const at of [a, b, c]) {
        facing[at]! += uy * vz - uz * vy;
        facing[at + 1]! += uz * vx - ux * vz;
        facing[at + 2]! += ux * vy - uy * vx;
      }
    }
    particleOf.forEach((particle, point) => {
      const from = particle * 3, length = Math.hypot(...facing.subarray(from, from + 3)) || 1;
      for (let axis = 0; axis < 3; axis++) {
        positions[point * 3 + axis] = now[from + axis]!;
        normals[point * 3 + axis] = facing[from + axis]! / length;
      }
    });
  }
}

/** Edges keep their length. Across each edge, a weaker link between the two far corners resists folding. */
function linkPoints(rest: readonly Vec3[], indices: Uint16Array, particleOf: Uint16Array): Link[] {
  const corners = new Map<string, number[]>();
  for (let i = 0; i < indices.length; i++) {
    const triangle = i - (i % 3);
    const [a, b, far] = [i, triangle + ((i + 1) % 3), triangle + ((i + 2) % 3)].map((at) => particleOf[indices[at]!]!);
    if (a === b) continue;
    const key = [a!, b!].sort((one, two) => one - two).join();
    corners.set(key, [...(corners.get(key) ?? []), far!]);
  }
  const link = (a: number, b: number, strength: number): Link =>
    ({ a, b, strength, length: Math.hypot(...rest[a]!.map((value, axis) => value - rest[b]![axis]!)) });
  const links: Link[] = [];
  for (const [key, far] of corners) {
    const [a, b] = key.split(",").map(Number) as [number, number];
    links.push(link(a, b, 1));
    if (far.length === 2 && far[0] !== far[1]) links.push(link(far[0]!, far[1]!, BEND));
  }
  return links;
}

function distanceToLine(point: Vec3, from: Vec3, to: Vec3): number {
  const along = subtract(to, from), length = dot(along, along) || 1;
  const share = Math.min(Math.max(dot(subtract(point, from), along) / length, 0), 1);
  return Math.hypot(...subtract(point, add(from, along, share)));
}
