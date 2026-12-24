/** How smooth a series of frames was. */
export interface Smoothness {
  readonly framesPerSecond: number;
  /** Milliseconds. One frame in a hundred takes this long or longer. */
  readonly slowFrame: number;
}

/** `times` holds how long each frame took, in milliseconds. */
export function measureSmoothness(times: readonly number[]): Smoothness {
  if (times.length === 0) throw new RangeError("There are no frames to measure");
  const total = times.reduce((sum, time) => sum + time, 0);
  const sorted = [...times].sort((a, b) => b - a);
  return { framesPerSecond: (times.length * 1000) / total, slowFrame: sorted[Math.floor(times.length / 100)]! };
}

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new RangeError("There are no values");
  const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}
