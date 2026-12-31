import { type Vec3, dot, mix, normalize, subtract } from "../core/matrix.ts";
import { clamp, lerp } from "../core/numbers.ts";
import type { Random } from "../core/random.ts";
import type { MeshData } from "../core/model-pack.ts";
import { noise } from "./noise.ts";
import { ICE, PAINTED, PANE, SNOW, TRIM, WALL, WOOD } from "./palette.ts";

/** Turns around z, then y, then x, in radians. */
export type Turn = readonly [yaw: number, pitch: number, roll: number];
export const STRAIGHT: Turn = [0, 0, 0];

interface Solid {
  readonly material: number;
  /** How softly the solid melts into its neighbours. */
  readonly blend: number;
  /** Cuts a hole instead of adding material. */
  readonly hollow: boolean;
  readonly centre: Vec3;
  readonly radius: number;
  /** Distance to the surface, negative inside. */
  readonly distance: (x: number, y: number, z: number) => number;
}

export interface SnowCover {
  readonly depth: number;
  readonly seed: number;
  /** Covers every ledge, instead of leaving bare patches. */
  readonly full?: boolean;
  /** What the cover is made of. Snow, unless it is something that no season takes away. */
  readonly material?: number;
}

/** Changes the surface distance to carve fine detail. It may also set `shape.material`. */
type Detail = (x: number, y: number, z: number, distance: number, material: number) => number;

const BLOCK = 7; // The volume is searched in blocks of this many steps, so empty space costs little.
const EDGES = [
  [0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7],
] as const;
/** How deep the natural roughness of each material goes. */
const ROUGHNESS: Readonly<Record<number, number>> = {
  [WALL]: 1.7, [TRIM]: 1.7, [PAINTED]: 0.6, [WOOD]: 0.6, [SNOW]: 0, [PANE]: 0,
};

export function axes([yaw, pitch, roll]: Turn): [Vec3, Vec3, Vec3] {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  return [
    [cy * cp, sy * cp, -sp],
    [cy * sp * sr - sy * cr, sy * sp * sr + cy * cr, cp * sr],
    [cy * sp * cr + sy * sr, sy * sp * cr - cy * sr, cp * cr],
  ];
}

/** Builds one continuous surface out of simple solids that melt into each other. */
export class Shape {
  /** Melting distance for solids that do not set their own. */
  blend = 0.4;
  snow: SnowCover | undefined;
  detail: Detail | undefined;
  /** The material at the last measured point. */
  material = 0;
  private solids: Solid[] = [];

  /** Takes away everything made of snow or ice. */
  thaw(): void {
    if ((this.snow?.material ?? SNOW) === SNOW) this.snow = undefined;
    this.solids = this.solids.filter(({ material }) => material !== SNOW && material !== ICE);
  }

  /** A rounded rod from one point to another. */
  rod(material: number, from: Vec3, to: Vec3, startRadius: number, endRadius = startRadius, blend = 0.3): void {
    const [ax, ay, az] = from;
    const [bx, by, bz] = subtract(to, from);
    const lengthSquared = bx * bx + by * by + bz * bz + 1e-6;
    this.solids.push({
      material, blend, hollow: false,
      centre: mix(from, to, 0.5),
      radius: Math.hypot(bx, by, bz) / 2 + Math.max(startRadius, endRadius),
      distance: (x, y, z) => {
        const px = x - ax, py = y - ay, pz = z - az;
        const h = clamp((px * bx + py * by + pz * bz) / lengthSquared, 0, 1);
        const dx = px - bx * h, dy = py - by * h, dz = pz - bz * h;
        return Math.sqrt(dx * dx + dy * dy + dz * dz) - (startRadius + (endRadius - startRadius) * h);
      },
    });
  }

  /** Rods joined end to end, with a radius at each point. */
  chain(material: number, points: readonly Vec3[], radii: readonly number[], blend = this.blend): void {
    for (let i = 1; i < points.length; i++) {
      this.rod(material, points[i - 1]!, points[i]!, radii[i - 1]!, radii[i]!, blend);
    }
  }

  ball(material: number, centre: Vec3, size: number | Vec3, blend = this.blend, hollow = false): void {
    const [rx, ry, rz] = typeof size === "number" ? [size, size, size] : size;
    this.solids.push({
      material, blend, hollow, centre,
      radius: Math.max(rx, ry, rz),
      distance: (x, y, z) => {
        const a = (x - centre[0]) / rx, b = (y - centre[1]) / ry, c = (z - centre[2]) / rz;
        const near = Math.sqrt(a * a + b * b + c * c);
        const slope = Math.sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2);
        return slope < 1e-6 ? -Math.min(rx, ry, rz) : (near * (near - 1)) / slope;
      },
    });
  }

  /** A box with rounded edges. `half` is the distance from the centre to each face. */
  block(
    material: number, centre: Vec3, half: Vec3, rounding = 0.4, blend = 0.2, turn: Turn = STRAIGHT, hollow = false,
  ): void {
    const [hx, hy, hz] = half.map((value) => Math.max(0.05, value - rounding)) as unknown as Vec3;
    const [u, v, w] = axes(turn);
    this.solids.push({
      material, blend, hollow, centre,
      radius: Math.hypot(hx, hy, hz) + rounding,
      distance: (x, y, z) => {
        const px = x - centre[0], py = y - centre[1], pz = z - centre[2];
        const a = Math.abs(px * u[0] + py * u[1] + pz * u[2]) - hx;
        const b = Math.abs(px * v[0] + py * v[1] + pz * v[2]) - hy;
        const c = Math.abs(px * w[0] + py * w[1] + pz * w[2]) - hz;
        const ox = a > 0 ? a : 0, oy = b > 0 ? b : 0, oz = c > 0 ? c : 0;
        return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(a, b, c), 0) - rounding;
      },
    });
  }

  /** A box with random corners struck off. */
  rock(material: number, centre: Vec3, half: Vec3, blend: number, random: Random, cuts = 11): void {
    const planes: [Vec3, number][] = [];
    for (const axis of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const) {
      const reach = Math.abs(dot(axis, half));
      planes.push([axis, reach], [[-axis[0], -axis[1], -axis[2]], reach]);
    }
    for (let i = 0; i < cuts; i++) {
      const direction = normalize([random() * 2 - 1, random() * 2 - 1, random() * 2 - 1]);
      const reach = Math.abs(direction[0]) * half[0] + Math.abs(direction[1]) * half[1] + Math.abs(direction[2]) * half[2];
      planes.push([direction, reach * (0.44 + random() * 0.2)]);
    }
    this.solids.push({
      material, blend, hollow: false, centre,
      radius: Math.hypot(...half),
      distance: (x, y, z) => {
        const px = x - centre[0], py = y - centre[1], pz = z - centre[2];
        let distance = -1e9;
        for (const [direction, reach] of planes) {
          distance = Math.max(distance, px * direction[0] + py * direction[1] + pz * direction[2] - reach);
        }
        return distance;
      },
    });
  }

  /**
   * Turns the shape into triangles. `cell` is the step size: smaller is finer and slower.
   * `againstWall` leaves out faces that point into the wall behind the piece.
   */
  build(cell: number, low: Vec3, high: Vec3, againstWall = false): MeshData {
    const nx = Math.ceil((high[0] - low[0]) / cell) + 1;
    const ny = Math.ceil((high[1] - low[1]) / cell) + 1;
    const nz = Math.ceil((high[2] - low[2]) / cell) + 1;
    const index = (i: number, j: number, k: number) => i + nx * (j + ny * k);
    const layer = nx * ny;
    const field = new Float32Array(nx * ny * nz).fill(9);
    const nearby = this.fillField(field, [nx, ny, nz], cell, low);

    // One point per cell that the surface crosses, at the middle of its crossings.
    const positions: number[] = [];
    const pointAt = new Int32Array(nx * ny * nz).fill(-1);
    const corners = new Float64Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const origin = index(i, j, k);
      let inside = 0;
      for (let corner = 0; corner < 8; corner++) {
        corners[corner] = field[origin + (corner & 1) + (corner & 2 ? nx : 0) + (corner & 4 ? layer : 0)]!;
        if (corners[corner]! < 0) inside |= 1 << corner;
      }
      if (inside === 0 || inside === 255) continue;
      let x = 0, y = 0, z = 0, crossings = 0;
      for (const [a, b] of EDGES) {
        if (((inside >> a) & 1) === ((inside >> b) & 1)) continue;
        const t = corners[a]! / (corners[a]! - corners[b]!);
        x += lerp(a & 1, b & 1, t);
        y += lerp((a >> 1) & 1, (b >> 1) & 1, t);
        z += lerp(a >> 2, b >> 2, t);
        crossings++;
      }
      pointAt[origin] = positions.length / 3;
      positions.push(
        low[0] + (i + x / crossings) * cell, low[1] + (j + y / crossings) * cell, low[2] + (k + z / crossings) * cell,
      );
    }

    // Two triangles for every edge of the grid that passes through the surface.
    const triangles: number[] = [];
    const quad = (a: number, b: number, c: number, d: number, forwards: boolean) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (forwards) triangles.push(a, b, c, a, c, d);
      else triangles.push(a, c, b, a, d, c);
    };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = index(i, j, k);
      const inside = field[o]! < 0;
      const p = (offset: number) => pointAt[o - offset]!;
      if (inside !== field[o + 1]! < 0) quad(p(nx + layer), p(layer), p(0), p(nx), inside);
      if (inside !== field[o + nx]! < 0) quad(p(1 + layer), p(1), p(0), p(layer), inside);
      if (inside !== field[o + layer]! < 0) quad(p(1 + nx), p(nx), p(0), p(1), inside);
    }

    const count = positions.length / 3;
    const mesh: MeshData = {
      positions: new Float32Array(positions),
      normals: new Int8Array(count * 3),
      materials: new Uint8Array(count),
      shade: new Uint8Array(count),
      indices: new Uint32Array(triangles),
    };
    const step = cell * 0.35;
    const blockOf = (value: number, axis: 0 | 1 | 2, size: number) =>
      Math.floor(clamp(Math.floor((value - low[axis]) / cell), 0, size - 1) / BLOCK);
    for (let point = 0; point < count; point++) {
      let x = positions[point * 3]!, y = positions[point * 3 + 1]!, z = positions[point * 3 + 2]!;
      const solids = nearby.get(blockKey(blockOf(x, 0, nx), blockOf(y, 1, ny), blockOf(z, 2, nz))) ?? this.solids;
      let gx = 0, gy = 0, gz = 1;
      // Pull the point onto the true surface once, then measure the slope there.
      for (let pass = 0; pass < 2; pass++) {
        const distance = this.measure(x, y, z, solids);
        gx = this.measure(x + step, y, z, solids) - this.measure(x - step, y, z, solids);
        gy = this.measure(x, y + step, z, solids) - this.measure(x, y - step, z, solids);
        gz = this.measure(x, y, z + step, solids) - this.measure(x, y, z - step, solids);
        const length = Math.hypot(gx, gy, gz) || 1;
        gx /= length;
        gy /= length;
        gz /= length;
        if (pass === 1) break;
        const move = clamp(distance / Math.max(0.4, length / (2 * step)), -cell * 0.7, cell * 0.7);
        x -= gx * move;
        y -= gy * move;
        z -= gz * move;
      }
      mesh.positions.set([x, y, z], point * 3);
      mesh.normals.set([gx * 127, gy * 127, gz * 127], point * 3);
      let covered = 0, weight = 0.5;
      for (const reach of [0.6, 1.5, 3.2, 6]) {
        const gap = this.measure(x + gx * reach, y + gy * reach, z + gz * reach, this.solids);
        covered += (Math.max(0, reach - gap) / reach) * weight;
        weight *= 0.8;
      }
      mesh.shade[point] = 255 * clamp(1 - covered * 0.62, 0.12, 1);
      this.measure(x - gx * 0.05, y - gy * 0.05, z - gz * 0.05, solids);
      mesh.materials[point] = this.material;
    }
    return againstWall ? withoutHiddenFaces(mesh) : mesh;
  }

  /** Measures the distance at each grid point near the surface, and remembers which solids matter in each block. */
  private fillField(field: Float32Array, [nx, ny, nz]: Vec3, cell: number, low: Vec3): Map<number, readonly Solid[]> {
    const nearby = new Map<number, readonly Solid[]>();
    const half = BLOCK * cell * 0.5;
    const diagonal = half * 1.7321;
    const snow = this.snow?.depth ?? 0;
    for (let bk = 0; bk * BLOCK < nz; bk++) for (let bj = 0; bj * BLOCK < ny; bj++) for (let bi = 0; bi * BLOCK < nx; bi++) {
      const i0 = bi * BLOCK, j0 = bj * BLOCK, k0 = bk * BLOCK;
      const x = low[0] + i0 * cell + half, y = low[1] + j0 * cell + half, z = low[2] + k0 * cell + half;
      const solids = this.solids.filter(({ centre, radius, blend }) =>
        Math.hypot(centre[0] - x, centre[1] - y, centre[2] - z) < radius + diagonal + blend + 2.4 + snow);
      if (solids.length === 0 || this.measure(x, y, z, solids) > diagonal * 1.25 + 1.5 + snow) continue;
      nearby.set(blockKey(bi, bj, bk), solids);
      for (let k = k0; k < Math.min(nz, k0 + BLOCK); k++) {
        for (let j = j0; j < Math.min(ny, j0 + BLOCK); j++) {
          for (let i = i0; i < Math.min(nx, i0 + BLOCK); i++) {
            field[i + nx * (j + ny * k)] = this.measure(low[0] + i * cell, low[1] + j * cell, low[2] + k * cell, solids);
          }
        }
      }
    }
    return nearby;
  }

  /** Distance to the finished surface with its snow. Sets `material`. */
  private measure(x: number, y: number, z: number, solids: readonly Solid[]): number {
    const bare = this.measureBare(x, y, z, solids, true);
    const snow = this.snow;
    if (!snow || bare < -1.2 || bare > snow.depth + 3) return bare;
    // Settled snow is the same shape pushed straight up, so it lies thick on ledges and never clings to walls.
    const material = this.material;
    const patches =
      noise(x * 0.11 + snow.seed, y * 0.11, z * 0.11) + 0.35 * noise(x * 0.33, y * 0.33 + snow.seed, z * 0.3);
    const depth = snow.depth * (snow.full ? clamp(patches * 0.9 + 0.12, 0.2, 1.2) : clamp(patches * 1.9 - 0.62, 0, 1.2));
    const cover = this.measureBare(x, y, z - depth, solids, false) + 0.3;
    const under = this.material;
    this.material = material;
    if (under === PANE) return bare;
    if (cover < bare) this.material = snow.material ?? SNOW;
    const blend = snow.depth * 0.3;
    const overlap = Math.max(blend - Math.abs(bare - cover), 0);
    return Math.min(bare, cover) - (cover < bare + 0.2 ? (overlap * overlap) / (4 * blend) : 0);
  }

  private measureBare(x: number, y: number, z: number, solids: readonly Solid[], detailed: boolean): number {
    let distance = 1e3, material = 0;
    for (const solid of solids) {
      const d = solid.distance(x, y, z);
      const blend = solid.blend;
      if (solid.hollow) {
        const overlap = Math.max(blend - Math.abs(distance + d), 0);
        if (-d > distance) {
          material = solid.material;
          distance = -d;
        }
        if (blend > 0) distance += (overlap * overlap) / (4 * blend);
      } else {
        const overlap = blend > 0 ? Math.max(blend - Math.abs(distance - d), 0) : 0;
        if (d < distance) {
          distance = d;
          material = solid.material;
        }
        if (overlap > 0) distance -= (overlap * overlap) / (4 * blend);
      }
    }
    this.material = material;
    if (!detailed || distance >= 3 || distance <= -3) return distance;
    if (this.detail) distance = this.detail(x, y, z, distance, material);
    return distance + roughness(this.material, x, y, z);
  }
}

function roughness(material: number, x: number, y: number, z: number): number {
  const amount = ROUGHNESS[material] ?? 0.8;
  if (amount === 0) return 0;
  const bumps = (noise(x * 0.5 + 7, y * 0.5, z * 0.5) - 0.5) * 0.35 * amount;
  const grain = material === PAINTED || material === WOOD ? (noise(x * 1.4, y * 1.4, z * 0.12) - 0.5) * 0.5 : 0;
  return bumps + grain;
}

function blockKey(i: number, j: number, k: number): number {
  return i + 1024 * (j + 1024 * k);
}

/** Drops triangles that point into the wall or straight down. */
function withoutHiddenFaces(mesh: MeshData): MeshData {
  const kept: number[] = [];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const corners = mesh.indices.subarray(i, i + 3);
    let outward = 0, upward = 0;
    for (const corner of corners) {
      outward += mesh.normals[corner * 3 + 1]!;
      upward += mesh.normals[corner * 3 + 2]!;
    }
    if ((outward < -150 && upward < 200) || upward < -330) continue;
    kept.push(...corners);
  }
  return { ...mesh, indices: new Uint32Array(kept) };
}
