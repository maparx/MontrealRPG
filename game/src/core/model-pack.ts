import { readChunkFile, writeChunkFile } from "./chunk-file.ts";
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
  readonly kind: "lamp" | "window" | "work-lamp" | "fire" | "sanctuary" | "breach" | "candle" | "landing";
}

export interface Model {
  readonly parts: readonly Part[];
  readonly pieces: readonly Piece[];
  readonly lights: readonly ModelLight[];
  /** Ground squares that a building covers, along x and y. */
  readonly footprint?: readonly [number, number];
  /** Round obstacles outside the footprint, such as stairs: x, y and radius in model units. */
  readonly solids?: readonly Vec3[];
  /** Leaves that can hide a figure, around the origin and in model units. */
  readonly crown?: { readonly radius: number; readonly low: number; readonly high: number };
}

export interface ModelPack {
  readonly palette: readonly Material[];
  /** Each mesh has a fine version, and a rough one for shadows and for the distance. */
  readonly meshes: Readonly<Record<string, { readonly fine: MeshData; readonly rough: MeshData }>>;
  readonly models: Readonly<Record<string, Model>>;
}

const FILE_KIND = "MPK2";
const POINT_BYTES = 12;

interface MeshHeader {
  readonly block: number;
  readonly points: number;
  readonly low: Vec3;
  readonly step: Vec3;
}

interface Header {
  readonly palette: readonly Material[];
  readonly meshes: Record<string, { fine: MeshHeader; rough: MeshHeader }>;
  readonly models: ModelPack["models"];
}

/** Positions are stored as whole numbers from 0 to 65535 across the size of the mesh, which halves the download. */
export function encodePack(pack: ModelPack): Uint8Array {
  const blocks: Uint8Array[] = [];
  const addMesh = (mesh: MeshData): MeshHeader => {
    const points = mesh.positions.length / 3;
    if (points > 65535) throw new RangeError("A mesh can hold at most 65,535 points");
    const { low, step } = measureRange(mesh.positions);
    const bytes = new Uint8Array(points * POINT_BYTES + mesh.indices.length * 2);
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
    return { block: blocks.push(bytes) - 1, points, low, step };
  };

  const meshes: Header["meshes"] = {};
  for (const [name, { fine, rough }] of Object.entries(pack.meshes)) {
    const header = addMesh(fine);
    meshes[name] = { fine: header, rough: rough === fine ? header : addMesh(rough) };
  }
  const header: Header = { palette: pack.palette, meshes, models: pack.models };
  return writeChunkFile(FILE_KIND, header, blocks);
}

export function decodePack(file: ArrayBuffer): ModelPack {
  const { description, blocks } = readChunkFile<Header>(FILE_KIND, file);
  const readMesh = ({ block, points, low, step }: MeshHeader): MeshData => {
    const bytes = blocks[block]!;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const mesh: MeshData = {
      positions: new Float32Array(points * 3),
      normals: new Int8Array(points * 3),
      materials: new Uint8Array(points),
      shade: new Uint8Array(points),
      indices: Uint32Array.from(new Uint16Array(bytes.buffer, bytes.byteOffset + points * POINT_BYTES,
        (bytes.byteLength - points * POINT_BYTES) / 2)),
    };
    for (let point = 0; point < points; point++) {
      const at = point * POINT_BYTES;
      for (let axis = 0; axis < 3; axis++) {
        mesh.positions[point * 3 + axis] = low[axis]! + view.getUint16(at + axis * 2, true) * step[axis]!;
        mesh.normals[point * 3 + axis] = view.getInt8(at + 8 + axis);
      }
      mesh.materials[point] = view.getUint8(at + 6);
      mesh.shade[point] = view.getUint8(at + 7);
    }
    return mesh;
  };
  const meshes = Object.fromEntries(
    Object.entries(description.meshes).map(([name, { fine, rough }]) => [
      name,
      { fine: readMesh(fine), rough: readMesh(rough) },
    ]),
  );
  return { palette: description.palette, meshes, models: description.models };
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
