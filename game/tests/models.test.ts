import { UNITS_PER_METRE } from "../src/core/units.ts";
import { expect, test } from "vitest";
import houses from "../content/models/houses.json";
import corner from "../content/places/street-corner.json";
import { type MeshData, decodePack, encodePack } from "../src/core/model-pack.ts";
import { BUILDING_PIECES } from "../src/models/building-pieces.ts";
import { type HouseRecipe, buildHouse, roofName } from "../src/models/house.ts";
import { PALETTE } from "../src/models/palette.ts";
import { sculptPiece } from "../src/models/piece.ts";
import { CEMETERY_PIECES, VAULT } from "../src/models/cemetery-pieces.ts";
import { GAP_PIECES } from "../src/models/gap-pieces.ts";
import { ROOT_PIECES } from "../src/models/root-pieces.ts";
import { GRAVE_PIECES } from "../src/models/grave-pieces.ts";
import { bakeShade } from "../src/models/bake-shade.ts";
import { ORATORY_MESH, ORATORY_SCALE, WOOD_MESH, buildOratoryShape } from "../src/models/oratory.ts";
import { buildProps } from "../src/models/props.ts";
import { Shape } from "../src/models/sculpt.ts";
import { simplify } from "../src/models/simplify.ts";
import { STREET_PIECES } from "../src/models/street-pieces.ts";

const recipes = houses as unknown as Record<string, HouseRecipe>;

/** Counts how often each edge is used. A closed surface uses every edge twice. */
function openEdges({ indices }: MeshData): number {
  const uses = new Map<string, number>();
  for (let i = 0; i < indices.length; i++) {
    const a = indices[i]!, b = indices[i % 3 === 2 ? i - 2 : i + 1]!;
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    uses.set(key, (uses.get(key) ?? 0) + 1);
  }
  return [...uses.values()].filter((count) => count !== 2).length;
}

function ball(): MeshData {
  const shape = new Shape();
  shape.ball(2, [0, 0, 0], 5); // snow has no rough grain
  return shape.build(0.8, [-7, -7, -7], [7, 7, 7]);
}

test("a sculpted ball is closed and has the right size", () => {
  const mesh = ball();
  expect(openEdges(mesh)).toBe(0);
  for (let i = 0; i < mesh.positions.length; i += 3) {
    expect(Math.hypot(...mesh.positions.subarray(i, i + 3))).toBeCloseTo(5, 1);
  }
});

test("simplifying removes triangles, keeps the surface closed and barely moves it", () => {
  const before = ball(), after = simplify(before, 0.5);
  expect(after.indices.length).toBeLessThan(before.indices.length * 0.8);
  expect(openEdges(after)).toBe(0);
  for (let i = 0; i < after.positions.length; i += 3) {
    expect(Math.abs(Math.hypot(...after.positions.subarray(i, i + 3)) - 5)).toBeLessThan(0.5);
  }
});

test("sculpting a piece twice gives the same mesh", () => {
  expect(sculptPiece(STREET_PIECES["bollard"]!, "rough")).toEqual(sculptPiece(STREET_PIECES["bollard"]!, "rough"));
});

test("every model only uses meshes that exist, and the street corner only uses models that exist", () => {
  const meshes = new Set([...Object.keys(BUILDING_PIECES), ...Object.keys(STREET_PIECES), ...Object.keys(CEMETERY_PIECES), ...Object.keys(GRAVE_PIECES), ...Object.keys(ROOT_PIECES), ...Object.keys(GAP_PIECES)]);
  const models = buildProps();
  for (const [name, recipe] of Object.entries(recipes)) {
    models[name] = buildHouse(name, recipe).model;
    meshes.add(roofName(name));
  }
  meshes.add(ORATORY_MESH).add(WOOD_MESH);
  for (const { pieces } of Object.values(models)) for (const { mesh } of pieces) expect(meshes).toContain(mesh);
  const placed = [...corner.models.map(({ model }) => model), ...corner.scatter.rules.flatMap((rule) => rule.models)];
  for (const name of placed) expect(models).toHaveProperty(name);
});

test("a house covers one square per bay", () => {
  expect(buildHouse("test", { bays: [5, 4], storeys: 2, seed: 1 }).model.footprint).toEqual([5, 4]);
});

test("the model file gives back what was put in", () => {
  const fine = ball(), models = buildProps();
  const bytes = encodePack({ palette: PALETTE, meshes: { ball: { fine, rough: fine } }, models });
  const pack = decodePack(bytes.buffer as ArrayBuffer);
  expect(pack.palette).toEqual(PALETTE);
  expect(pack.models).toEqual(models);
  const { positions, ...rest } = pack.meshes["ball"]!.fine;
  expect(rest).toEqual({ normals: fine.normals, materials: fine.materials, shade: fine.shade, indices: fine.indices });
  positions.forEach((value, i) => expect(Math.abs(value - fine.positions[i]!)).toBeLessThan(0.001));
});

test("a file that is not a model file is refused", () => {
  expect(() => decodePack(new TextEncoder().encode("<!doctype html>").buffer as ArrayBuffer)).toThrow("not a model file");
});

test("the Oratoire keeps the proportions of the real one", () => {
  const { positions, indices } = buildOratoryShape(), metre = ORATORY_SCALE * UNITS_PER_METRE;
  let widest = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [0, 1, 2].map((axis) => positions[i + axis]! / metre) as [number, number, number];
    if (z > 34 + 56) widest = Math.max(widest, Math.hypot(x, y) * 2);
  }
  // The outer dome is 39 m wide between its flat sides, and a little more between its corners.
  expect(widest).toBeGreaterThan(39);
  expect(widest).toBeLessThan(44);
  expect(positions.length / 3).toBeLessThan(65_536);
  expect(Math.max(...indices)).toBeLessThan(positions.length / 3);
});

test("the roots in L'Envers leave the door and the carving of the vault free", () => {
  const { "vault-roots": roots } = buildProps("autumn"), middle = VAULT.wide / 2;
  for (const { shape, numbers } of roots!.parts) {
    if (shape === "box") continue; // the light behind the bars
    const [x, y] = numbers as [number, number];
    if (y > VAULT.porch) expect(Math.abs(x - middle)).toBeGreaterThan(60);
  }
});

test("baked shade is darker under a ledge than in the open, and leaves windows alone", () => {
  // A wall that looks along y, with a ledge above its left half.
  const quad = (points: number[][], normal: number[]) => ({ points, normal });
  const faces = [
    quad([[0, 0, 0], [100, 0, 0], [100, 0, 40], [0, 0, 40]], [0, 127, 0]),
    quad([[0, 0, 40], [50, 0, 40], [50, 20, 40], [0, 20, 40]], [0, 0, 127]),
  ];
  const mesh = {
    positions: new Float32Array(faces.flatMap(({ points }) => points.flat())),
    normals: new Int8Array(faces.flatMap(({ points, normal }) => points.flatMap(() => normal))),
    materials: new Uint8Array(8), shade: new Uint8Array(8).fill(255), indices: new Uint32Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]),
  };
  const options = { sun: [0, 0.5, 1] as const, reach: 20, longest: 10, seenFrom: [0, 1, 0] as const };
  const { positions, shade, indices } = bakeShade(mesh, { ...options, except: [] });
  const shadeNear = (x: number, z: number) => {
    let best = 0, nearest = Infinity;
    for (let i = 0; i < shade.length; i++) {
      const away = Math.hypot(positions[i * 3]! - x, positions[i * 3 + 1]!, positions[i * 3 + 2]! - z);
      if (away < nearest) [nearest, best] = [away, shade[i]!];
    }
    return best;
  };
  expect(indices.length).toBeGreaterThan(mesh.indices.length);
  expect(shadeNear(20, 35)).toBeLessThan(shadeNear(80, 35) * 0.7);
  expect([...bakeShade(mesh, { ...options, except: [0] }).shade].every((value) => value === 255)).toBe(true);
});
