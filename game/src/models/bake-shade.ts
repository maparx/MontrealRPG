import type { MeshData } from "../core/model-pack.ts";
import { type Vec3, normalize } from "../core/matrix.ts";

// Works out how much light reaches each point of a mesh that stands too far away for the shadows of the engine.

export interface ShadeOptions {
  /** Where the sun stands, seen from the mesh. */
  readonly sun: Vec3;
  /** How far things darken what is near them, in model units. */
  readonly reach: number;
  /** Edges longer than this are divided, so that shadows can end in the middle of a wall. */
  readonly longest: number;
  /** Faces that look away from this side are never seen, and only those that look towards it are divided. The others throw shade, but are left out of the result. */
  readonly seenFrom: Vec3;
  /** Materials that keep their own light, such as windows. */
  readonly except: readonly number[];
}

const RAYS = 20, LEAF = 6, IN_SUN_SHADOW = 0.6, NARROW = 0.25;

/** Returns the mesh with its long faces divided, and with shade under ledges, in corners and away from the sun. */
export function bakeShade(mesh: MeshData, options: ShadeOptions): MeshData {
  const divided = divideLongEdges(withoutBacks(mesh, options.seenFrom), options), blocks = new Blocks(mesh), shade = divided.shade.slice();
  const sun = normalize(options.sun), { positions, normals, materials } = divided;
  const directions = Array.from({ length: RAYS }, (_, i): Vec3 => {
    // Evenly spread over half a ball, denser towards the middle.
    const up = Math.sqrt((i + 0.5) / RAYS), across = Math.sqrt(1 - up * up), angle = i * 2.39996;
    return [Math.cos(angle) * across, Math.sin(angle) * across, up];
  });
  for (let i = 0; i < shade.length; i++) {
    const at = (list: ArrayLike<number>): Vec3 => [list[i * 3]!, list[i * 3 + 1]!, list[i * 3 + 2]!];
    if (options.except.includes(materials[i]!) || Math.hypot(...at(normals)) < 1) continue;
    const normal = normalize(at(normals)), from = at(positions).map((value, axis) => value + normal[axis]! * options.reach * 0.01) as unknown as Vec3;
    const side = normalize(Math.abs(normal[2]) > 0.9 ? [normal[2], 0, -normal[0]] : [-normal[1], normal[0], 0]);
    const other: Vec3 = [normal[1] * side[2] - normal[2] * side[1], normal[2] * side[0] - normal[0] * side[2], normal[0] * side[1] - normal[1] * side[0]];
    let open = 0;
    for (const [a, b, c] of directions) {
      const way = side.map((value, axis) => value * a + other[axis]! * b + normal[axis]! * c) as unknown as Vec3;
      open += Math.min(1, blocks.distance(from, way, options.reach) / options.reach);
    }
    const facing = normal[0] * sun[0] + normal[1] * sun[1] + normal[2] * sun[2];
    const isSunny = facing > 0 && blocks.distance(from, sun, options.reach * 8) === Infinity;
    shade[i]! *= (open / RAYS) ** 1.3 * (isSunny ? 1 : IN_SUN_SHADOW);
  }
  return { ...divided, shade };
}

function withoutBacks(mesh: MeshData, [x, y, z]: Vec3): MeshData {
  const places = new Map<number, number>(), kept: number[] = [], indices: number[] = [];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const first = mesh.indices[i]! * 3;
    if (mesh.normals[first]! * x + mesh.normals[first + 1]! * y + mesh.normals[first + 2]! * z < -25) continue;
    for (const index of mesh.indices.subarray(i, i + 3)) {
      if (!places.has(index)) places.set(index, kept.push(index) - 1);
      indices.push(places.get(index)!);
    }
  }
  const points = (list: ArrayLike<number>) => kept.flatMap((index) => [list[index * 3]!, list[index * 3 + 1]!, list[index * 3 + 2]!]);
  return {
    positions: new Float32Array(points(mesh.positions)), normals: new Int8Array(points(mesh.normals)), indices: new Uint32Array(indices),
    materials: Uint8Array.from(kept, (index) => mesh.materials[index]!), shade: Uint8Array.from(kept, (index) => mesh.shade[index]!),
  };
}

/** Halves edges by their length alone, so that faces that share an edge still meet without a gap. */
function divideLongEdges(mesh: MeshData, { longest, seenFrom, except }: ShadeOptions): MeshData {
  const positions = [...mesh.positions], normals = [...mesh.normals], materials = [...mesh.materials], shade = [...mesh.shade], indices: number[] = [];
  const middles = new Map<string, number>();
  const lengthOf = (a: number, b: number) =>
    Math.hypot(positions[a * 3]! - positions[b * 3]!, positions[a * 3 + 1]! - positions[b * 3 + 1]!, positions[a * 3 + 2]! - positions[b * 3 + 2]!);
  const middleOf = (a: number, b: number): number => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    let middle = middles.get(key);
    if (middle !== undefined) return middle;
    middle = materials.length;
    for (let axis = 0; axis < 3; axis++) {
      positions.push((positions[a * 3 + axis]! + positions[b * 3 + axis]!) / 2);
      normals.push((normals[a * 3 + axis]! + normals[b * 3 + axis]!) / 2);
    }
    materials.push(materials[a]!);
    shade.push((shade[a]! + shade[b]!) / 2);
    middles.set(key, middle);
    return middle;
  };
  const open: (readonly [number, number, number])[] = [];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const [a, b, c] = mesh.indices.subarray(i, i + 3) as unknown as [number, number, number], ab = lengthOf(a, b), bc = lengthOf(b, c), ca = lengthOf(c, a);
    const half = (ab + bc + ca) / 2, area = Math.sqrt(Math.max(0, half * (half - ab) * (half - bc) * (half - ca)));
    // Narrow strips, such as ledges, are too small for a shadow to end on.
    const isNarrow = (2 * area) / Math.max(ab, bc, ca) < longest * NARROW;
    const facing = seenFrom.reduce((sum, value, axis) => sum + value * mesh.normals[a * 3 + axis]!, 0);
    if (isNarrow || facing < 40 || except.includes(mesh.materials[a]!)) indices.push(a, b, c);
    else open.push([a, b, c]);
  }
  while (open.length > 0) {
    const [a, b, c] = open.pop()!, ab = lengthOf(a, b), bc = lengthOf(b, c), ca = lengthOf(c, a), most = Math.max(ab, bc, ca);
    if (most <= longest) indices.push(a, b, c);
    else if (most === ab) open.push([a, middleOf(a, b), c], [middleOf(a, b), b, c]);
    else if (most === bc) open.push([a, b, middleOf(b, c)], [a, middleOf(b, c), c]);
    else open.push([a, b, middleOf(c, a)], [middleOf(c, a), b, c]);
  }
  return {
    positions: new Float32Array(positions), normals: new Int8Array(normals), materials: new Uint8Array(materials),
    shade: new Uint8Array(shade), indices: new Uint32Array(indices),
  };
}

interface Box {
  readonly low: Vec3;
  readonly high: Vec3;
  readonly faces?: readonly number[];
  readonly parts?: readonly [Box, Box];
}

/** The faces of a mesh, sorted into boxes inside boxes, so that a ray only has to test a few. */
class Blocks {
  private readonly points: Float32Array;
  private readonly indices: Uint32Array;
  private readonly root: Box;

  constructor({ positions, indices }: MeshData) {
    this.points = positions;
    this.indices = indices;
    this.root = this.sort(Array.from({ length: indices.length / 3 }, (_, i) => i));
  }

  /** How far a ray gets before it meets a face, or `Infinity`. */
  distance(from: Vec3, way: Vec3, reach: number): number {
    const stack = [this.root];
    let nearest = Infinity;
    while (stack.length > 0) {
      const box = stack.pop()!;
      if (!this.meets(box, from, way, Math.min(nearest, reach))) continue;
      if (box.parts) stack.push(...box.parts);
      else for (const face of box.faces!) nearest = Math.min(nearest, this.hit(face, from, way, reach));
    }
    return nearest;
  }

  private corner(face: number, corner: number): Vec3 {
    const at = this.indices[face * 3 + corner]! * 3;
    return [this.points[at]!, this.points[at + 1]!, this.points[at + 2]!];
  }

  private sort(faces: number[]): Box {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (const face of faces) for (let corner = 0; corner < 3; corner++) this.corner(face, corner).forEach((value, axis) => {
      low[axis] = Math.min(low[axis]!, value);
      high[axis] = Math.max(high[axis]!, value);
    });
    const box = { low: low as unknown as Vec3, high: high as unknown as Vec3 };
    if (faces.length <= LEAF) return { ...box, faces };
    const sizes = high.map((value, axis) => value - low[axis]!), axis = sizes.indexOf(Math.max(...sizes));
    const middle = new Map(faces.map((face) => [face, this.corner(face, 0)[axis]! + this.corner(face, 1)[axis]! + this.corner(face, 2)[axis]!]));
    faces.sort((a, b) => middle.get(a)! - middle.get(b)!);
    const half = faces.length >> 1;
    return { ...box, parts: [this.sort(faces.slice(0, half)), this.sort(faces.slice(half))] };
  }

  private meets({ low, high }: Box, from: Vec3, way: Vec3, reach: number): boolean {
    let near = 0, far = reach;
    for (let axis = 0; axis < 3; axis++) {
      const step = 1 / (way[axis]! || 1e-9), a = (low[axis]! - from[axis]!) * step, b = (high[axis]! - from[axis]!) * step;
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    }
    return near <= far;
  }

  private hit(face: number, [ox, oy, oz]: Vec3, [dx, dy, dz]: Vec3, reach: number): number {
    const [ax, ay, az] = this.corner(face, 0), [bx, by, bz] = this.corner(face, 1), [cx, cy, cz] = this.corner(face, 2);
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, size = ux * px + uy * py + uz * pz;
    if (Math.abs(size) < 1e-9) return Infinity;
    const tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) / size;
    if (u < 0 || u > 1) return Infinity;
    const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, v = (dx * qx + dy * qy + dz * qz) / size;
    if (v < 0 || u + v > 1) return Infinity;
    const far = (vx * qx + vy * qy + vz * qz) / size;
    return far > 1e-3 && far < reach ? far : Infinity;
  }
}
