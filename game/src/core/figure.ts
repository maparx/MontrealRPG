import type { ClothBody, ClothShape } from "./cloth.ts";
import { bytesOf, readChunkFile, writeChunkFile } from "./chunk-file.ts";

/** The most bones that one figure can have. */
export const MAX_BONES = 64;
/** Recorded poses per second. */
export const CLIP_RATE = 30;

/** A person or creature with a skeleton. Distances are in metres, it stands on z = 0 and it faces x. */
export interface Figure {
  /** The number of each bone's parent, or -1. A parent always comes before its children. */
  readonly parents: readonly number[];
  readonly boneNames: readonly string[];
  /** For each bone, three rows of four numbers that lead from the resting figure to the bone. */
  readonly inverseRest: Float32Array;
  readonly mesh: FigureMesh;
  readonly clips: Readonly<Record<string, Clip>>;
  /** Loose pieces, which are not part of the mesh. */
  readonly cloths: readonly ClothShape[];
  /** The colour picture, as a PNG or JPEG file. */
  readonly picture: Uint8Array<ArrayBuffer>;
  readonly pictureType: string;
}

export interface FigureMesh {
  /** Three numbers per point. */
  readonly positions: Float32Array;
  /** Three numbers per point, from -127 to 127, and one unused. */
  readonly normals: Int8Array;
  /** Where each point lies on the picture. 0, 0 is the top left corner. */
  readonly pictureAt: Float32Array;
  /** Four bones per point. */
  readonly bones: Uint8Array;
  /** How strongly each of them pulls, from 0 to 255. */
  readonly weights: Uint8Array;
  readonly indices: Uint16Array;
}

/** A recorded movement. Frame after frame, it holds numbers for every bone, relative to its parent. */
export interface Clip {
  readonly frames: number;
  readonly loops: boolean;
  /** Four numbers per bone, from -32767 to 32767. */
  readonly rotations: Int16Array;
  /** Three numbers per bone, in metres. */
  readonly positions: Float32Array;
}

const FILE_KIND = "FIG2";

interface Header {
  readonly parents: readonly number[];
  readonly boneNames: readonly string[];
  readonly clips: readonly { readonly name: string; readonly frames: number; readonly loops: boolean }[];
  readonly cloths: readonly { readonly bone: number; readonly seam: number; readonly bodies: readonly ClothBody[] }[];
  readonly pictureType: string;
}

export function encodeFigure(figure: Figure): Uint8Array {
  const { parents, boneNames, inverseRest, mesh, cloths, picture, pictureType } = figure;
  const clips = Object.entries(figure.clips);
  const header: Header = {
    parents, boneNames, pictureType,
    clips: clips.map(([name, { frames, loops }]) => ({ name, frames, loops })),
    cloths: cloths.map(({ bone, seam, bodies }) => ({ bone, seam, bodies })),
  };
  return writeChunkFile(FILE_KIND, header, [
    picture,
    ...[inverseRest, mesh.positions, mesh.normals, mesh.pictureAt, mesh.bones, mesh.weights, mesh.indices].map(bytesOf),
    ...clips.flatMap(([, { rotations, positions }]) => [bytesOf(rotations), bytesOf(positions)]),
    ...cloths.flatMap(({ positions, pictureAt, indices }) => [positions, pictureAt, indices].map(bytesOf)),
  ]);
}

export function decodeFigure(file: ArrayBuffer): Figure {
  const { description, blocks } = readChunkFile<Header>(FILE_KIND, file);
  let next = 0;
  const bytes = () => blocks[next++]!;
  const floats = () => {
    const { buffer, byteOffset, byteLength } = bytes();
    return new Float32Array(buffer, byteOffset, byteLength / 4);
  };
  const signed = () => {
    const { buffer, byteOffset, byteLength } = bytes();
    return new Int16Array(buffer, byteOffset, byteLength / 2);
  };
  const picture = bytes();
  const inverseRest = floats();
  const positions = floats();
  const normals = new Int8Array(bytes());
  const pictureAt = floats();
  const bones = bytes(), weights = bytes();
  const indices = new Uint16Array(signed());
  const clips: Record<string, Clip> = {};
  for (const { name, frames, loops } of description.clips) {
    clips[name] = { frames, loops, rotations: signed(), positions: floats() };
  }
  const cloths = description.cloths.map((cloth) => ({
    ...cloth, positions: floats(), pictureAt: floats(), indices: new Uint16Array(signed()),
  }));
  const { parents, boneNames, pictureType } = description;
  return {
    parents, boneNames, inverseRest, clips, cloths, picture, pictureType,
    mesh: { positions, normals, pictureAt, bones, weights, indices },
  };
}
