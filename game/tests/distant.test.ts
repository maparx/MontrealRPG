import { expect, test } from "vitest";
import type { Vec3 } from "../src/core/matrix.ts";
import { DISTANT, isDistant, simplifyParts } from "../src/engine/distant.ts";
import { CAMERA } from "../src/app/street.ts";
import { buildProps } from "../src/models/props.ts";
import { STREET_PIECES } from "../src/models/street-pieces.ts";
import { sculptPiece } from "../src/models/piece.ts";

test("a tree in the distance has a quarter of its leaves, which cover the same area in the same crown", () => {
  const leaves = buildProps("summer")["tree"]!.parts.filter(({ shape }) => shape === "blade");
  const simple = simplifyParts(leaves).map(([part]) => part);
  expect(simple.length).toBe(Math.ceil(leaves.length / 4));
  const corner = ({ numbers }: (typeof leaves)[number], i: number) => numbers.slice(i * 4, i * 4 + 3) as unknown as Vec3;
  const area = (parts: typeof leaves) => parts.reduce((sum, part) => {
    const [a, b, , d] = [0, 1, 2, 3].map((i) => corner(part, i)) as [Vec3, Vec3, Vec3, Vec3];
    return sum + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
  }, 0);
  expect(area(simple) / area(leaves)).toBeGreaterThan(0.85);
  expect(area(simple) / area(leaves)).toBeLessThan(1.15);
  const highest = (parts: typeof leaves) => Math.max(...parts.map((part) => corner(part, 0)[2]));
  expect(Math.abs(highest(simple) - highest(leaves))).toBeLessThan(10);
});

test("large parts stay in the distance with their own pattern, and most pebbles go", () => {
  const { shed, "pebbles-1": pebbles } = buildProps();
  const kept = simplifyParts(shed!.parts);
  expect(kept.length).toBeGreaterThan(3);
  for (const [part, number] of kept) expect(shed!.parts[number]).toBe(part);
  expect(simplifyParts(pebbles!.parts).length).toBeLessThan(pebbles!.parts.length / 2);
});

test("the simple version of a tree has less than a third of the triangles", () => {
  const triangles = (quality: "fine" | "rough") => sculptPiece(STREET_PIECES["tree"]!, quality).indices.length;
  expect(triangles("rough")).toBeLessThan(triangles("fine") / 3);
});

test("nothing in the view from above is far enough away for a simple version", () => {
  const { distance, pitch } = CAMERA, height = Math.sin(pitch) * distance, eye: Vec3 = [Math.cos(pitch) * distance, 0, height];
  const farthest = height / Math.tan(pitch - CAMERA.fieldOfView / 2);
  expect(isDistant(eye, [eye[0] - farthest, 0, 0])).toBe(false);
  expect(isDistant(eye, [eye[0] - DISTANT, 0, 0])).toBe(true);
});
