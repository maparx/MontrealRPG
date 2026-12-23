/** Vectors are in metres, with y pointing up. Matrices are 4x4 and stored column by column. */
export type Vec3 = readonly [number, number, number];
export type Mat4 = readonly number[];

export function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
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

/** `fieldOfView` is the vertical angle in radians. */
export function perspective(fieldOfView: number, aspect: number, near: number, far: number): Mat4 {
  const scale = 1 / Math.tan(fieldOfView / 2);
  const depth = 1 / (near - far);
  return [scale / aspect, 0, 0, 0, 0, scale, 0, 0, 0, 0, (near + far) * depth, -1, 0, 0, 2 * near * far * depth, 0];
}

export function lookAt(eye: Vec3, target: Vec3): Mat4 {
  const back = normalize(subtract(eye, target));
  const right = normalize(cross([0, 1, 0], back));
  const up = cross(back, right);
  return [
    right[0], up[0], back[0], 0,
    right[1], up[1], back[1], 0,
    right[2], up[2], back[2], 0,
    -dot(right, eye), -dot(up, eye), -dot(back, eye), 1,
  ];
}
