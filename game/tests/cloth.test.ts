import { expect, test } from "vitest";
import { Cloth, type ClothShape, type PlacePoint } from "../src/core/cloth.ts";
import type { Vec3 } from "../src/core/matrix.ts";

const COLUMNS = 5, ROWS = 7, SIZE = 0.1;

/** A square sheet that hangs down from a height of 2 metres, sewn on along its top row. */
function sheet(bodies: ClothShape["bodies"] = []): ClothShape {
  const positions: number[] = [], indices: number[] = [];
  for (let row = 0; row < ROWS; row++) for (let column = 0; column < COLUMNS; column++) {
    positions.push(0, column * SIZE, 2 - row * SIZE);
    if (row === 0 || column === 0) continue;
    const d = row * COLUMNS + column, c = d - 1, b = d - COLUMNS, a = b - 1;
    indices.push(a, b, c, b, d, c);
  }
  return {
    bone: 0, positions: Float32Array.from(positions), pictureAt: new Float32Array(ROWS * COLUMNS * 2),
    indices: Uint16Array.from(indices), seam: 1.95, bodies,
  };
}

const BONES: readonly Vec3[] = [[0, 0, 2], [-0.3, 0.2, 1.7], [-0.3, 0.2, 1.2]];
const CALM: Vec3 = [0, 0, 0];
const moved = (x: number): PlacePoint => (_, [a, b, c]) => [a + x, b, c];
const boneAt = (bone: number) => BONES[bone]!;

function run(cloth: Cloth, seconds: number, wind: Vec3 = CALM, speed = 0, frame = 1 / 60): Vec3 {
  for (let time = 0; time <= seconds; time += frame) cloth.move(time, moved(time * speed), boneAt, wind, 0);
  const last = cloth.positions.length - 3 * Math.ceil(COLUMNS / 2);
  return [...cloth.positions.subarray(last, last + 3)] as unknown as Vec3;
}

test("cloth in calm air hangs straight down and barely stretches", () => {
  const [x, , z] = run(new Cloth(sheet(), BONES), 3);
  expect(x).toBeCloseTo(0, 2);
  expect(z).toBeGreaterThan(1.4 - 0.06);
  expect(z).toBeLessThan(1.4 + 0.01);
});

test("wind blows it to one side, and walking leaves it behind", () => {
  expect(run(new Cloth(sheet(), BONES), 3, [2, 0, 0])[0]).toBeGreaterThan(0.05);
  expect(run(new Cloth(sheet(), BONES), 3, CALM, 1.5)[0] - 3 * 1.5).toBeLessThan(-0.05);
});

test("cloth does not enter the body", () => {
  const cloth = new Cloth(sheet([{ from: 1, to: 2, radius: 0.25 }]), BONES);
  run(cloth, 3, [-6, 0, 0]);
  for (let i = 0; i < cloth.positions.length; i += 3) {
    const [x, y, z] = cloth.positions.subarray(i, i + 3) as unknown as Vec3;
    if (z < 1.7 && z > 1.2) expect(Math.hypot(x + 0.3, y - 0.2)).toBeGreaterThan(0.24);
  }
});

test("a slow computer or a sudden jump does not tear it apart", () => {
  const cloth = new Cloth(sheet(), BONES);
  run(cloth, 2, [2, 0, 0], 1, 0.4);
  cloth.move(2.1, moved(500), boneAt, CALM, 0);
  for (let i = 0; i < cloth.positions.length; i += 3) {
    expect(Math.abs(cloth.positions[i]! - 500)).toBeLessThan(1);
    expect(cloth.positions[i + 2]).toBeGreaterThan(1.2);
  }
});

test("the same moment gives the same picture the first time that it is shown", () => {
  const once = new Cloth(sheet(), BONES), again = new Cloth(sheet(), BONES);
  for (const cloth of [once, again]) cloth.move(14.5, moved(0), boneAt, [2, 0, 0], 0);
  expect(once.positions).toEqual(again.positions);
});

test("cloth without a sewn point is refused", () => {
  expect(() => new Cloth({ ...sheet(), seam: 3 }, BONES)).toThrow("seam");
});
