import type { Material } from "./materials.ts";
import type { Vec3 } from "./matrix.ts";

/** A sculpted surface, in model units. */
export interface MeshData {
  /** Three numbers per point. */
  readonly positions: Float32Array;
  /** Three numbers per point, from -127 to 127. */
  readonly normals: Int8Array;
  /** The number of a palette material for each point. */
  readonly materials: Uint8Array;
  /** How open each point is to the sky: 0 is a deep crack, 255 is fully open. */
  readonly shade: Uint8Array;
  /** Three points per triangle. */
  readonly indices: Uint32Array;
}

/** Simple solids that the graphics card shapes itself. */
export const PART_SHAPES = ["rod", "cylinder", "ball", "box", "rock", "blade"] as const;
export type PartShape = (typeof PART_SHAPES)[number];

/** Sixteen numbers place a part. What they mean depends on the shape: see `models/parts.ts`. */
export interface Part {
  readonly shape: PartShape;
  readonly numbers: readonly number[];
  readonly material: Material;
  /** Varies the surface pattern. Left out, the engine picks one. */
  readonly seed?: number;
}

/** One copy of a mesh inside a model. Positions are in model units. */
export interface Piece {
  readonly mesh: string;
  readonly at: Vec3;
  readonly turn: number;
  readonly scale: number;
  readonly wall: Vec3;
  readonly paint: Vec3;
  readonly seed: number;
  /** Warm light behind the glass. */
  readonly lit: boolean;
  /** Pieces that lie flat on a wall leave their shadow to the wall. */
  readonly shadow: boolean;
}

/** A light that belongs to a model. Distances are in model units. */
export interface ModelLight {
  readonly at: Vec3;
  readonly kind: "lamp" | "window";
}

export interface Model {
  readonly parts: readonly Part[];
  readonly pieces: readonly Piece[];
  readonly lights: readonly ModelLight[];
  /** Ground squares that a building covers, along x and y. */
  readonly footprint?: readonly [number, number];
}

export interface ModelPack {
  readonly palette: readonly Material[];
  /** Each mesh has a fine version, and a rough one for shadows. */
  readonly meshes: Readonly<Record<string, { readonly fine: MeshData; readonly rough: MeshData }>>;
  readonly models: Readonly<Record<string, Model>>;
}

const MAGIC = 0x314b504d; // "MPK1"
const POINT_BYTES = 12;

interface MeshHeader {
  readonly start: number;
  readonly points: number;
  readonly indices: number;
  readonly low: Vec3;
  readonly step: Vec3;
}

interface Header {
  readonly palette: readonly Material[];
  readonly meshes: Record<string, { fine: MeshHeader; rough: MeshHeader }>;
  readonly models: ModelPack["models"];
}

/**
 * The file is a small header, a JSON description, then the points and triangles of every mesh. Positions are stored as
 * whole numbers from 0 to 65535 across the size of the mesh, which halves the download.
 */
export function encodePack(pack: ModelPack): Uint8Array {
  const chunks: Uint8Array[] = [];
  let length = 0;
  const addMesh = (mesh: MeshData): MeshHeader => {
    const points = mesh.positions.length / 3;
    if (points > 65535) throw new RangeError("A mesh can hold at most 65,535 points");
    const { low, step } = measureRange(mesh.positions);
    const bytes = new Uint8Array(align(points * POINT_BYTES + mesh.indices.length * 2));
    const view = new DataView(bytes.buffer);
    for (let point = 0; point < points; point++) {
      const at = point * POINT_BYTES;
      for (let axis = 0; axis < 3; axis++) {
        const value = Math.round((mesh.positions[point * 3 + axis]! - low[axis]!) / step[axis]!);
        view.setUint16(at + axis * 2, value, true);
        view.setInt8(at + 8 + axis, mesh.normals[point * 3 + axis]!);
      }
      view.setUint8(at + 6, mesh.materials[point]!);
      view.setUint8(at + 7, mesh.shade[point]!);
    }
    mesh.indices.forEach((value, i) => view.setUint16(points * POINT_BYTES + i * 2, value, true));
    const start = length;
    chunks.push(bytes);
    length += bytes.length;
    return { start, points, indices: mesh.indices.length, low, step };
  };

  const meshes: Header["meshes"] = {};
  for (const [name, { fine, rough }] of Object.entries(pack.meshes)) {
    meshes[name] = { fine: addMesh(fine), rough: addMesh(rough) };
  }
  const header: Header = { palette: pack.palette, meshes, models: pack.models };
  const json = new TextEncoder().encode(JSON.stringify(header));
  const dataStart = align(8 + json.length);
  const file = new Uint8Array(dataStart + length);
  const view = new DataView(file.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, json.length, true);
  file.set(json, 8);
  let at = dataStart;
  for (const chunk of chunks) {
    file.set(chunk, at);
    at += chunk.length;
  }
  return file;
}

export function decodePack(file: ArrayBuffer): ModelPack {
  const view = new DataView(file);
  if (file.byteLength < 8 || view.getUint32(0, true) !== MAGIC) throw new Error("This is not a model file");
  const jsonLength = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 8, jsonLength))) as Header;
  const dataStart = align(8 + jsonLength);

  const readMesh = ({ start, points, indices, low, step }: MeshHeader): MeshData => {
    const mesh: MeshData = {
      positions: new Float32Array(points * 3),
      normals: new Int8Array(points * 3),
      materials: new Uint8Array(points),
      shade: new Uint8Array(points),
      indices: new Uint32Array(indices),
    };
    for (let point = 0; point < points; point++) {
      const at = dataStart + start + point * POINT_BYTES;
      for (let axis = 0; axis < 3; axis++) {
        mesh.positions[point * 3 + axis] = low[axis]! + view.getUint16(at + axis * 2, true) * step[axis]!;
        mesh.normals[point * 3 + axis] = view.getInt8(at + 8 + axis);
      }
      mesh.materials[point] = view.getUint8(at + 6);
      mesh.shade[point] = view.getUint8(at + 7);
    }
    const indexStart = dataStart + start + points * POINT_BYTES;
    for (let i = 0; i < indices; i++) mesh.indices[i] = view.getUint16(indexStart + i * 2, true);
    return mesh;
  };

  const meshes = Object.fromEntries(
    Object.entries(header.meshes).map(([name, { fine, rough }]) => [
      name,
      { fine: readMesh(fine), rough: readMesh(rough) },
    ]),
  );
  return { palette: header.palette, meshes, models: header.models };
}

function align(length: number): number {
  return Math.ceil(length / 4) * 4;
}

function measureRange(positions: Float32Array): { low: Vec3; step: Vec3 } {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  positions.forEach((value, i) => {
    low[i % 3] = Math.min(low[i % 3]!, value);
    high[i % 3] = Math.max(high[i % 3]!, value);
  });
  const step = low.map((value, axis) => Math.max(high[axis]! - value, 1e-6) / 65535);
  return { low: low as unknown as Vec3, step: step as unknown as Vec3 };
}
