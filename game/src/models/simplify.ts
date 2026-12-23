import type { MeshData } from "../core/model-pack.ts";

const FREE = 0, BORDER = 1, FIXED = 2;

/**
 * Merges triangles where the surface is flat and keeps every edge that shows. Each point carries the squared distance to
 * the planes around it, so a merge that would move the surface by more than `error` is refused.
 */
export function simplify(mesh: MeshData, error: number): MeshData {
  const points = Float64Array.from(mesh.positions);
  const normals = Int8Array.from(mesh.normals);
  const shade = Uint8Array.from(mesh.shade);
  const corners = Int32Array.from(mesh.indices);
  const { materials } = mesh;
  const pointCount = points.length / 3, triangleCount = corners.length / 3;
  const removed = new Uint8Array(triangleCount);
  const planes = new Float64Array(triangleCount * 3);
  const errors = new Float64Array(pointCount * 10);
  let live = triangleCount;

  const measurePlane = (triangle: number): number => {
    const a = corners[triangle * 3]! * 3, b = corners[triangle * 3 + 1]! * 3, c = corners[triangle * 3 + 2]! * 3;
    const ux = points[b]! - points[a]!, uy = points[b + 1]! - points[a + 1]!, uz = points[b + 2]! - points[a + 2]!;
    const vx = points[c]! - points[a]!, vy = points[c + 1]! - points[a + 1]!, vz = points[c + 2]! - points[a + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const length = Math.sqrt(x * x + y * y + z * z) || 1e-9;
    planes[triangle * 3] = x / length;
    planes[triangle * 3 + 1] = y / length;
    planes[triangle * 3 + 2] = z / length;
    return length;
  };
  for (let t = 0; t < triangleCount; t++) {
    const weight = Math.min(4, measurePlane(t));
    const a = planes[t * 3]!, b = planes[t * 3 + 1]!, c = planes[t * 3 + 2]!, p = corners[t * 3]! * 3;
    const d = -(a * points[p]! + b * points[p + 1]! + c * points[p + 2]!);
    const terms = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let k = 0; k < 3; k++) {
      const at = corners[t * 3 + k]! * 10;
      for (let n = 0; n < 10; n++) errors[at + n]! += terms[n]! * weight;
    }
  }

  const locks = lockEdges(corners, materials, pointCount);
  const movedError = (i: number, j: number, x: number, y: number, z: number) => {
    const q = (n: number) => errors[i * 10 + n]! + errors[j * 10 + n]!;
    return q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z +
      2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9);
  };

  const start = new Int32Array(pointCount + 1);
  const users = new Int32Array(triangleCount * 3);
  const touched = new Uint8Array(pointCount);
  /** Whether moving point `i` to the new place would turn a triangle over or make it a sliver. */
  const flips = (i: number, j: number, x: number, y: number, z: number): boolean => {
    for (let r = start[i]!; r < start[i + 1]!; r++) {
      const t = users[r]!;
      if (removed[t]) continue;
      const a = corners[t * 3]!, b = corners[t * 3 + 1]!, c = corners[t * 3 + 2]!;
      if (a === j || b === j || c === j) continue;
      const p = (a === i ? b : b === i ? c : a) * 3, q = (a === i ? c : b === i ? a : b) * 3;
      const ux = points[p]! - x, uy = points[p + 1]! - y, uz = points[p + 2]! - z;
      const vx = points[q]! - x, vy = points[q + 1]! - y, vz = points[q + 2]! - z;
      const lu = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1e-9, lv = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-9;
      if (Math.abs(ux * vx + uy * vy + uz * vz) > 0.996 * lu * lv) return true;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-9;
      if ((nx * planes[t * 3]! + ny * planes[t * 3 + 1]! + nz * planes[t * 3 + 2]!) / length < 0.5) return true;
    }
    return false;
  };

  const tryMerge = (first: number, second: number, limit: number): boolean => {
    let i = first, j = second; // `i` stays and `j` goes.
    if (touched[i] || touched[j] || materials[i] !== materials[j]) return false;
    if (locks[i] !== locks[j]) {
      if (locks[i]! < locks[j]!) [i, j] = [j, i];
    } else if (locks[i] === FIXED) return false;
    const a = i * 3, b = j * 3;
    const bend = 1 -
      (normals[a]! * normals[b]! + normals[a + 1]! * normals[b + 1]! + normals[a + 2]! * normals[b + 2]!) / 16129;
    const lengthSquared =
      (points[a]! - points[b]!) ** 2 + (points[a + 1]! - points[b + 1]!) ** 2 + (points[a + 2]! - points[b + 2]!) ** 2;
    const penalty = bend * (lengthSquared + 1) * 0.55 + (shade[i]! - shade[j]!) ** 2 * 0.00004;
    if (penalty > limit) return false;
    let x = points[a]!, y = points[a + 1]!, z = points[a + 2]!;
    let cost = movedError(i, j, x, y, z);
    if (locks[i] === FREE) {
      const mx = (x + points[b]!) / 2, my = (y + points[b + 1]!) / 2, mz = (z + points[b + 2]!) / 2;
      const middleCost = movedError(i, j, mx, my, mz);
      if (middleCost < cost) [cost, x, y, z] = [middleCost, mx, my, mz];
    }
    if (cost + penalty > limit || flips(i, j, x, y, z) || flips(j, i, x, y, z)) return false;

    points[a] = x;
    points[a + 1] = y;
    points[a + 2] = z;
    for (let n = 0; n < 10; n++) errors[i * 10 + n]! += errors[j * 10 + n]!;
    for (let n = 0; n < 3; n++) normals[a + n] = (normals[a + n]! + normals[b + n]!) / 2;
    shade[i] = (shade[i]! + shade[j]!) / 2;
    for (let r = start[j]!; r < start[j + 1]!; r++) {
      const t = users[r]!;
      if (removed[t]) continue;
      const o = t * 3;
      for (let n = o; n < o + 3; n++) if (corners[n] === j) corners[n] = i;
      if (corners[o] === corners[o + 1] || corners[o + 1] === corners[o + 2] || corners[o] === corners[o + 2]) {
        removed[t] = 1;
        live--;
      }
      for (let n = o; n < o + 3; n++) touched[corners[n]!] = 1;
    }
    for (let r = start[i]!; r < start[i + 1]!; r++) {
      const t = users[r]!;
      if (!removed[t]) for (let n = t * 3; n < t * 3 + 3; n++) touched[corners[n]!] = 1;
    }
    touched[i] = touched[j] = 1;
    return true;
  };

  // Early passes only accept tiny errors, so the flattest places go first.
  for (let pass = 0; pass < 14; pass++) {
    start.fill(0);
    for (let n = 0; n < corners.length; n++) if (!removed[Math.floor(n / 3)]) start[corners[n]! + 1]!++;
    for (let i = 0; i < pointCount; i++) start[i + 1]! += start[i]!;
    const next = start.slice();
    for (let t = 0; t < triangleCount; t++) {
      if (removed[t]) continue;
      measurePlane(t);
      for (let k = 0; k < 3; k++) users[next[corners[t * 3 + k]!]!++] = t;
    }
    touched.fill(0);
    const limit = error * ((pass + 2) / 12) ** 2, before = live;
    for (let t = 0; t < triangleCount; t++) {
      for (let k = 0; k < 3 && !removed[t]; k++) {
        if (tryMerge(corners[t * 3 + k]!, corners[t * 3 + ((k + 1) % 3)]!, limit)) break;
      }
    }
    if (pass > 8 && before - live < before * 0.01) break;
  }

  const place = new Int32Array(pointCount).fill(-1);
  const kept: number[] = [], indices: number[] = [];
  for (let t = 0; t < triangleCount; t++) {
    if (removed[t]) continue;
    for (let k = 0; k < 3; k++) {
      const point = corners[t * 3 + k]!;
      if (place[point] === -1) place[point] = kept.push(point) - 1;
      indices.push(place[point]!);
    }
  }
  const pickThree = (from: Float64Array | Int8Array) => kept.flatMap((point) => [...from.subarray(point * 3, point * 3 + 3)]);
  return {
    positions: new Float32Array(pickThree(points)),
    normals: new Int8Array(pickThree(normals)),
    materials: new Uint8Array(kept.map((point) => materials[point]!)),
    shade: new Uint8Array(kept.map((point) => shade[point]!)),
    indices: new Uint32Array(indices),
  };
}

/** Points on a change of material may only slide along it. Points on an open edge never move. */
function lockEdges(corners: Int32Array, materials: Uint8Array, pointCount: number): Uint8Array {
  const locks = new Uint8Array(pointCount);
  const uses = new Map<number, number>();
  for (let n = 0; n < corners.length; n++) {
    const a = corners[n]!, b = corners[n % 3 === 2 ? n - 2 : n + 1]!;
    const key = Math.min(a, b) * pointCount + Math.max(a, b);
    uses.set(key, (uses.get(key) ?? 0) + 1);
    if (materials[a] !== materials[b]) locks[a] = locks[b] = BORDER;
  }
  for (const [key, count] of uses) {
    if (count === 1) locks[Math.floor(key / pointCount)] = locks[key % pointCount] = FIXED;
  }
  return locks;
}
