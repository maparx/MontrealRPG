import { seededRandom } from "../core/random.ts";

const ORDER = new Uint8Array(1024);
const VALUES = new Float32Array(256);
{
  const random = seededRandom(1642);
  const order = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  for (let i = 0; i < 1024; i++) ORDER[i] = order[i & 255]!;
  for (let i = 0; i < 256; i++) VALUES[i] = random();
}

/** Smooth random values from 0 to 1 that vary over a distance of about 1. */
export function noise(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let u = x - xi, v = y - yi, w = z - zi;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  w = w * w * (3 - 2 * w);
  const left = ORDER[xi & 255]! + (yi & 255), right = ORDER[(xi + 1) & 255]! + (yi & 255), layer = zi & 255;
  const row = (column: number, next: number) => {
    const start = VALUES[ORDER[column]!]!;
    return start + (VALUES[ORDER[next]!]! - start) * u;
  };
  const slice = (z0: number) => {
    const start = row(ORDER[left]! + z0, ORDER[right]! + z0);
    return start + (row(ORDER[left + 1]! + z0, ORDER[right + 1]! + z0) - start) * v;
  };
  const bottom = slice(layer);
  return bottom + (slice(layer + 1) - bottom) * w;
}

/** Three sizes of noise added together. */
export function layeredNoise(x: number, y: number, z: number): number {
  return (
    noise(x, y, z) * 0.54 + noise(x * 2.1 + 7, y * 2.1, z * 2.1) * 0.29 + noise(x * 4.3, y * 4.3 + 3, z * 4.3) * 0.17
  );
}

/** One unrelated value from 0 to 1 for each pair of whole numbers. */
export function valueAt(x: number, y: number): number {
  return VALUES[ORDER[ORDER[x & 255]! + (y & 255)]!]!;
}
