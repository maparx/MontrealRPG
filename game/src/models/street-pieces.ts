import type { Vec3 } from "../core/matrix.ts";
import { TAU, smoothstep } from "../core/numbers.ts";
import { BARK, HOLLOW, IRON, ROPE, SNOW, WOOD } from "./palette.ts";
import { noise, valueAt } from "./noise.ts";
import type { PieceRecipe } from "./piece.ts";
import { STRAIGHT } from "./sculpt.ts";

export const STREET_PIECES: Readonly<Record<string, PieceRecipe>> = {
  "snowbank-long": {
    step: 1.7,
    low: [-34, -20, -3],
    high: [34, 22, 24],
    seed: 34368,
    build(shape, random) {
      shape.blend = 7;
      for (let i = 0; i < 9; i++)
        shape.ball(
          SNOW,
          [(i - 4) * 7, -4 + random() * 5, -2],
          [10 + random() * 6, 9 + random() * 6, 9 + random() * 8],
          7,
        );
      shape.detail = (x, y, z, distance) =>
        distance + (noise(x * 0.16, y * 0.16, z * 0.2) - 0.5) * 3.4 + (noise(x * 0.5, y * 0.5, z * 0.5) - 0.5) * 0.9;
    },
  },
  "snowbank-short": {
    step: 1.7,
    low: [-24, -20, -3],
    high: [24, 20, 18],
    seed: 34369,
    build(shape, random) {
      shape.blend = 6;
      for (let i = 0; i < 7; i++)
        shape.ball(
          SNOW,
          [(i - 3) * 5, (random() - 0.5) * 8, -2],
          [8 + random() * 5, 8 + random() * 5, 6 + random() * 7],
          6,
        );
      shape.detail = (x, y, z, distance) =>
        distance + (noise(x * 0.2 + 9, y * 0.2, z * 0.2) - 0.5) * 3 + (noise(x * 0.5, y * 0.5, z * 0.5) - 0.5) * 0.8;
    },
  },
  "lamp-post": {
    step: 0.95,
    low: [-18, -13, -1],
    high: [18, 13, 146],
    seed: 69618,
    snow: { depth: 3.2, seed: 31 },
    build(shape) {
      const post = (z0: number, z1: number, r0: number, r1: number, blend = 0.3) =>
        shape.rod(IRON, [0, 0, z0], [0, 0, z1], r0, r1, blend);
      post(0, 3, 9, 8.6, 0.2);
      post(4, 15, 6.4, 4.4, 1);
      post(16, 18, 5.4, 5.4);
      post(18, 26, 4, 3.2, 1);
      post(26, 112, 2.6, 2);
      for (const z of [30, 62, 98]) post(z, z + 1.6, 3.6, 3.6, 0.8);
      post(110, 114, 3, 5.4, 0.8);
      shape.rod(IRON, [-12, 0, 103], [12, 0, 103], 0.95);
      for (const d of [-1, 1]) {
        shape.ball(IRON, [d * 12, 0, 103], 1.8, 0.3);
        shape.chain(
          IRON,
          [
            [d * 2.4, 0, 92],
            [d * 7, 0, 96],
            [d * 7.6, 0, 101],
            [d * 4, 0, 103],
          ],
          [0.9, 0.9, 0.9, 0.9],
          0.3,
        );
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        shape.rod(
          IRON,
          [Math.cos(a) * 5, Math.sin(a) * 5, 114],
          [Math.cos(a) * 7.8, Math.sin(a) * 7.8, 131],
          0.75,
          0.75,
          0.2,
        );
      }
      post(131, 138, 9, 3, 0.5);
      post(138, 143, 2.2, 0.8, 0.6);
      shape.detail = (x, y, z, distance) =>
        z < 26 && z > 4 ? distance + Math.sin(Math.atan2(y, x) * 8) * 0.28 : distance;
    },
  },
  barrel: {
    step: 0.9,
    low: [-15, -15, -1],
    high: [15, 15, 34],
    seed: 85394,
    snow: { depth: 3.4, seed: 33 },
    build(shape) {
      shape.chain(
        WOOD,
        [
          [0, 0, 4],
          [0, 0, 10],
          [0, 0, 15],
          [0, 0, 20],
          [0, 0, 24],
        ],
        [9.4, 10.8, 11.2, 10.8, 9.4],
        1,
      );
      shape.block(WOOD, [0, 0, 36], [20, 20, 8.6], 0.2, 0.3, STRAIGHT, true);
      shape.block(WOOD, [0, 0, -6], [20, 20, 6], 0.2, 0.2, STRAIGHT, true);
      shape.detail = (x, y, z, distance, material) => {
        const a = (Math.atan2(y, x) / TAU) * 16,
          f = Math.abs(a - Math.round(a));
        if (material === WOOD) {
          distance += 0.4 * smoothstep(0.09, 0.03, f) + (valueAt(Math.round(a + 0.5), 3) - 0.5) * 0.4;
          for (const q of [4.6, 9, 20.4, 25])
            if (Math.abs(z - q) < 1) {
              distance -= 0.7;
              shape.material = IRON;
            }
        }
        return distance;
      };
    },
  },
  crate: {
    step: 0.9,
    low: [-20, -20, -1],
    high: [20, 20, 34],
    seed: 52301,
    snow: { depth: 3.8, seed: 36 },
    build(shape) {
      shape.block(WOOD, [0, 0, 13], [13.2, 13.2, 12.6], 0.4, 0.1);
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          shape.block(WOOD, [a * 13, b * 13, 13], [2.4, 2.4, 13.4], 0.4, 0.1);
        }
      for (const z of [2.4, 23.6])
        for (const a of [-1, 1]) {
          shape.block(WOOD, [0, a * 13.8, z], [15.2, 1.3, 2.2], 0.3, 0.1);
          shape.block(WOOD, [a * 13.8, 0, z], [1.3, 15.2, 2.2], 0.3, 0.1);
        }
      shape.block(WOOD, [0, 14, 13], [15.6, 0.9, 1.9], 0.3, 0.1, [0, 0.72, 0]);
      shape.block(WOOD, [14, 0, 13], [0.9, 15.6, 1.9], 0.3, 0.1, [0, 0, 0.72]);
      shape.detail = (x, y, z, distance, material) => {
        if ((material === WOOD && Math.abs(x) < 12 && Math.abs(y) < 13.4) || Math.abs(y) < 12) {
          const f = Math.abs(((z + 1) % 5.2) - 2.6);
          distance += 0.4 * smoothstep(0.4, 0.1, 2.6 - f);
        }
        return distance;
      };
    },
  },
  bollard: {
    step: 0.9,
    low: [-14, -14, -1],
    high: [16, 16, 30],
    seed: 6063,
    snow: { depth: 3.2, seed: 39 },
    build(shape) {
      shape.rod(IRON, [0, 0, 1], [0, 0, 15], 7.6, 5.2, 0.5);
      shape.ball(IRON, [0, 0, 19.6], [8.6, 8.6, 4.6], 1.4);
      shape.ball(IRON, [0, 0, 1], [10.5, 10.5, 2.2], 1.2);
      for (const z of [9.4, 11.4, 13.2])
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU,
            b = ((i + 1) / 10) * TAU;
          shape.rod(
            ROPE,
            [Math.cos(a) * 7, Math.sin(a) * 7, z + a * 0.2],
            [Math.cos(b) * 7, Math.sin(b) * 7, z + b * 0.2],
            1.15,
            1.15,
            0.15,
          );
        }
      shape.chain(
        ROPE,
        [
          [6, 4, 9],
          [10, 8, 3],
          [8, 12, 1],
          [2, 13, 1],
        ],
        [1.2, 1.2, 1.2, 1.1],
        0.2,
      );
    },
  },
  bench: {
    step: 0.95,
    low: [-16, -30, -1],
    high: [14, 30, 38],
    seed: 53349,
    snow: { depth: 3.4, seed: 42 },
    build(shape, random) {
      for (const y of [-21, 21]) {
        shape.chain(
          IRON,
          [
            [9, y, 0],
            [7.4, y, 6],
            [8, y, 13],
            [-7, y, 13],
            [-10.6, y, 32],
          ],
          [1.5, 1.2, 1.4, 1.3, 1.1],
          0.4,
        );
        shape.chain(
          IRON,
          [
            [-7, y, 13],
            [-9, y, 5],
            [-10, y, 0],
          ],
          [1.3, 1.2, 1.5],
          0.4,
        );
        shape.chain(
          IRON,
          [
            [8, y, 13],
            [8, y, 20],
            [2, y, 22],
            [-8, y, 21],
          ],
          [1, 1, 1, 0.9],
          0.3,
        );
      }
      for (let i = 0; i < 4; i++)
        shape.block(WOOD, [-4.6 + i * 4, random() - 0.5, 15], [1.75, 26, 0.95], 0.35, 0.05, [
          (random() - 0.5) * 0.012,
          0,
          0,
        ]);
      for (let i = 0; i < 3; i++)
        shape.block(WOOD, [-7.4 - i * 1.3, random() - 0.5, 20 + i * 4.8], [0.9, 26, 2], 0.35, 0.05, [0, -0.26, 0]);
    },
  },
  tree: {
    step: 1.5,
    low: [-86, -86, -4],
    high: [86, 86, 178],
    seed: 34089,
    snow: { depth: 2.8, seed: 45 },
    build(shape, random) {
      shape.blend = 2;
      const branch = (from: Vec3, angle: number, climb: number, length: number, radius: number, splits: number) => {
        const middle: Vec3 = [
          from[0] + Math.cos(angle) * length * 0.45,
          from[1] + Math.sin(angle) * length * 0.45,
          from[2] + length * climb * 0.38,
        ];
        const bend = angle + (random() - 0.5) * 0.8;
        const tip: Vec3 = [
          middle[0] + Math.cos(bend) * length * 0.5,
          middle[1] + Math.sin(bend) * length * 0.5,
          middle[2] + length * (climb + 0.35) * 0.5,
        ];
        shape.chain(BARK, [from, middle, tip], [radius, radius * 0.76, radius * 0.56], 1.6);
        if (splits === 0 || radius <= 1.4) return;
        for (let i = 0; i < (splits > 1 ? 3 : 2); i++) {
          branch(
            i ? tip : middle,
            angle + (i - 1) * 0.9 + (random() - 0.5) * 0.7,
            climb + (random() - 0.35) * 0.4,
            length * 0.66,
            radius * 0.6,
            splits - 1,
          );
        }
      };
      shape.chain(
        BARK,
        [
          [0, 0, -3],
          [1, 1, 12],
          [-1, 2, 34],
          [2, 0, 58],
          [5, -2, 82],
        ],
        [10, 7.4, 6.2, 5, 3.4],
        2,
      );
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + random() * 0.5;
        shape.chain(
          BARK,
          [
            [0, 0, 7],
            [Math.cos(a) * 9, Math.sin(a) * 9, 3],
            [Math.cos(a) * 19, Math.sin(a) * 19, -2],
          ],
          [5.4, 3.4, 1.4],
          2.4,
        );
      }
      for (let i = 0; i < 6; i++)
        branch(
          [1 + i * 0.6, 1 - i * 0.4, 42 + i * 7.6],
          i * 2.2 + random(),
          0.66 + i * 0.18,
          42 - i * 3,
          4 - i * 0.25,
          2,
        );
      shape.ball(HOLLOW, [6.6, 1.6, 27], [2.6, 2.4, 4], 1, true);
      shape.detail = (x, y, z, distance) =>
        distance -
        (noise(x * 0.55, y * 0.55, z * 0.09) - 0.45) * 1.9 -
        (noise(x * 1.2, y * 1.2, z * 0.2) - 0.5) * 0.7;
    },
  },
};
