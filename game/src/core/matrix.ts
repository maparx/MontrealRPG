/**
 * Vectors are in metres. Looking down on a map, x points right, y points up the map, and z points to the sky.
 * Matrices are 4x4 and stored column by column.
 */
export type Vec3 = readonly [number, number, number];
export type Mat4 = readonly number[];

export function add(a: Vec3, b: Vec3, scale = 1): Vec3 {
  return [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];
}

export function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function mix(a: Vec3, b: Vec3, amount: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount, a[2] + (b[2] - a[2]) * amount];
}

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(...v);
  if (length === 0) throw new RangeError("A vector of length zero has no direction");
  return [v[0] / length, v[1] / length, v[2] / length];
}

export function multiply(a: Mat4, b: Mat4): Mat4 {
  return Array.from({ length: 16 }, (_, index) => {
    const row = index % 4;
    const column = index - row;
    let sum = 0;
    for (let i = 0; i < 4; i++) sum += a[i * 4 + row]! * b[column + i]!;
    return sum;
  });
}

/** Applies the matrix to a point and divides by depth. */
export function project(m: Mat4, [x, y, z]: Vec3): Vec3 {
  const row = (i: number) => m[i]! * x + m[4 + i]! * y + m[8 + i]! * z + m[12 + i]!;
  const depth = row(3);
  return [row(0) / depth, row(1) / depth, row(2) / depth];
}

export function invert(matrix: Mat4): Mat4 {
  // Gauss-Jordan elimination on the matrix and an identity matrix side by side.
  const rows = Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: 8 }, (_, column) => (column < 4 ? matrix[column * 4 + row]! : column - 4 === row ? 1 : 0)),
  );
  for (let step = 0; step < 4; step++) {
    let pivot = step;
    for (let row = step + 1; row < 4; row++) {
      if (Math.abs(rows[row]![step]!) > Math.abs(rows[pivot]![step]!)) pivot = row;
    }
    [rows[step], rows[pivot]] = [rows[pivot]!, rows[step]!];
    const divisor = rows[step]![step]!;
    if (divisor === 0) throw new RangeError("This matrix cannot be inverted");
    rows[step] = rows[step]!.map((value) => value / divisor);
    for (let row = 0; row < 4; row++) {
      if (row === step) continue;
      const factor = rows[row]![step]!;
      rows[row] = rows[row]!.map((value, column) => value - factor * rows[step]![column]!);
    }
  }
  return Array.from({ length: 16 }, (_, index) => rows[index % 4]![4 + Math.floor(index / 4)]!);
}

/** `fieldOfView` is the vertical angle in radians. */
export function perspective(fieldOfView: number, aspect: number, near: number, far: number): Mat4 {
  const scale = 1 / Math.tan(fieldOfView / 2);
  const depth = 1 / (near - far);
  return [scale / aspect, 0, 0, 0, 0, scale, 0, 0, 0, 0, (near + far) * depth, -1, 0, 0, 2 * near * far * depth, 0];
}

/** A square view without perspective, `half` metres from the middle to each side. */
export function orthographic(half: number, near: number, far: number): Mat4 {
  const depth = 1 / (near - far);
  return [1 / half, 0, 0, 0, 0, 1 / half, 0, 0, 0, 0, 2 * depth, 0, 0, 0, (near + far) * depth, 1];
}

/** The camera must not look straight up or down. */
export function lookAt(eye: Vec3, target: Vec3): Mat4 {
  const back = normalize(subtract(eye, target));
  const right = normalize(cross([0, 0, 1], back));
  const up = cross(back, right);
  return [
    right[0], up[0], back[0], 0,
    right[1], up[1], back[1], 0,
    right[2], up[2], back[2], 0,
    -dot(right, eye), -dot(up, eye), -dot(back, eye), 1,
  ];
}
