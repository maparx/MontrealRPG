import type { ClothShape } from "../core/cloth.ts";
import { CLIP_RATE, type Clip, type Figure, type FigureMesh, MAX_BONES, type PictureKind, type Pictures } from "../core/figure.ts";
import { type Mat4, invert, multiply } from "../core/matrix.ts";

export interface FigureRecipe {
  /** Inside `game/assets/`. */
  readonly file: string;
  /** Metres for one unit in the file. */
  readonly scale: number;
  /** The size of a footprint, in metres. */
  readonly foot: { readonly length: number; readonly width: number };
  /** Our name for each clip, and its name in the file. */
  readonly clips: Readonly<Record<string, ClipRecipe>>;
  /** Things in the file that hang from a bone and should move like cloth, by name. */
  readonly cloth?: Readonly<Record<string, ClothRecipe>>;
}

interface ClothRecipe {
  /** Height in metres on the resting figure above which it is sewn on. */
  readonly seam: number;
  /** How quickly it takes on the speed of the air, per second. The default suits light cloth. */
  readonly drag?: number;
  /** Capsules between two bones that keep it out of the body. The radius is in metres. */
  readonly bodies: readonly { readonly from: string; readonly to: string; readonly radius: number }[];
}

interface ClipRecipe {
  readonly source: string;
  readonly loops: boolean;
  /** For walking and running: metres per second at which the feet do not slide. */
  readonly speed?: number;
  /** When each foot stands flat under the body, in seconds, and how far to the left, in metres. */
  readonly steps?: readonly { readonly time: number; readonly side: number }[];
  /** For attacks: when the weapon starts to move fast, in seconds. */
  readonly strike?: number;
  /** The sound of each step or strike, from `content/sounds/sounds.json`. */
  readonly sound?: string;
}

interface Node {
  readonly name?: string;
  readonly children?: readonly number[];
  readonly mesh?: number;
  readonly skin?: number;
  readonly matrix?: readonly number[];
  readonly translation?: readonly number[];
  readonly rotation?: readonly number[];
  readonly scale?: readonly number[];
}

interface PictureLink {
  readonly index: number;
}

/** The parts of a glTF 2.0 file that a figure uses. */
interface Gltf {
  readonly extensionsRequired?: readonly string[];
  readonly nodes: readonly Node[];
  readonly skins?: readonly { readonly joints: readonly number[]; readonly inverseBindMatrices: number }[];
  readonly meshes: readonly {
    readonly primitives: readonly {
      readonly attributes: Readonly<Record<string, number>>;
      readonly indices: number;
      readonly mode?: number;
    }[];
  }[];
  readonly animations?: readonly {
    readonly name: string;
    readonly channels: readonly { readonly sampler: number; readonly target: { node: number; path: string } }[];
    readonly samplers: readonly { readonly input: number; readonly output: number; readonly interpolation?: string }[];
  }[];
  readonly images?: readonly { readonly bufferView: number; readonly mimeType: string }[];
  readonly textures?: readonly { readonly source: number }[];
  readonly materials?: readonly {
    readonly pbrMetallicRoughness?: {
      readonly baseColorTexture?: PictureLink; readonly metallicRoughnessTexture?: PictureLink;
    };
    readonly normalTexture?: PictureLink;
    readonly occlusionTexture?: PictureLink;
    readonly emissiveTexture?: PictureLink;
  }[];
  readonly accessors: readonly {
    readonly bufferView: number;
    readonly byteOffset?: number;
    readonly componentType: number;
    readonly normalized?: boolean;
    readonly count: number;
    readonly type: string;
  }[];
  readonly bufferViews: readonly {
    readonly byteOffset?: number;
    readonly byteLength: number;
    readonly byteStride?: number;
  }[];
}

const JSON_CHUNK = 0x4e4f534a, DATA_CHUNK = 0x004e4942;
const SIZES: Readonly<Record<string, number>> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

/**
 * Reads a figure from a binary glTF file. The file must hold one skeleton without scaled bones and one colour picture. It
 * can also hold one picture each for bumps, surface and glow.
 * Things that hang from a bone, such as a sword, become part of the figure. Bones that move nothing are dropped.
 */
export function importFigure(file: Uint8Array, recipe: FigureRecipe): Figure {
  const { gltf, data } = openGlb(file);
  const required = gltf.extensionsRequired ?? [];
  if (required.length > 0) throw new Error(`The importer cannot read ${required.join(", ")}`);
  if (gltf.skins?.length !== 1) throw new Error("A figure needs exactly one skeleton");
  const skin = gltf.skins[0]!;
  const parentOf = new Map(gltf.nodes.flatMap(({ children }, i) => (children ?? []).map((child) => [child, i] as const)));
  const read = (accessor: number) => readNumbers(gltf, data, accessor);
  const restNumbers = read(skin.inverseBindMatrices);
  const inverseRest = new Map(
    skin.joints.map((node, i) => [node, turnMatrix([...restNumbers.subarray(i * 16, i * 16 + 16)], recipe.scale)]),
  );

  const clothNames = Object.keys(recipe.cloth ?? {});
  const collect = (wanted: (name: string) => boolean) =>
    collectPoints(gltf, read, skin.joints, inverseRest, parentOf, recipe.scale, wanted);
  const loose = collect((name) => !clothNames.includes(name));
  const sheets = clothNames.map((name) => ({ name, ...collect((other) => other === name) }));
  const bones = usedBones([...loose.boneNodes, ...sheets.flatMap(({ boneNodes }) => boneNodes)], parentOf, inverseRest);
  if (bones.length > MAX_BONES) throw new Error(`This figure has ${bones.length} bones, and ${MAX_BONES} is the limit`);
  const first = parentOf.get(bones[0]!);
  for (let node = first; node !== undefined; node = parentOf.get(node)) {
    if (!isIdentity(localMatrix(gltf.nodes[node]!, 1))) {
      throw new Error("Apply the position, rotation and scale of the whole figure before exporting it");
    }
  }

  const numberOf = new Map(bones.map((node, i) => [node, i]));
  const mesh: FigureMesh = { ...loose.mesh, bones: Uint8Array.from(loose.boneNodes, (node) => numberOf.get(node) ?? 0) };
  const clips = Object.fromEntries(
    Object.entries(recipe.clips).map(([name, { source, loops }]) => [
      name, readClip(gltf, read, source, loops, bones, recipe.scale),
    ]),
  );
  const boneNames = bones.map((node) => gltf.nodes[node]!.name ?? `bone ${node}`);
  const cloths = sheets.map(({ name, boneNodes, mesh: { positions, pictureAt, indices } }): ClothShape => {
    const { seam, drag, bodies } = recipe.cloth![name]!;
    if (boneNodes.length === 0) throw new Error(`The file has no cloth called "${name}"`);
    if (new Set(boneNodes).size > 1) throw new Error(`"${name}" must hang from one bone to move like cloth`);
    const find = (bone: string) => {
      if (!boneNames.includes(bone)) throw new Error(`The figure has no bone called "${bone}"`);
      return boneNames.indexOf(bone);
    };
    return {
      bone: numberOf.get(boneNodes[0]!)!, positions, pictureAt, indices, seam, ...(drag !== undefined && { drag }),
      bodies: bodies.map(({ from, to, radius }) => ({ from: find(from), to: find(to), radius })),
    };
  });
  return {
    parents: bones.map((node) => numberOf.get(parentOf.get(node) ?? -1) ?? -1),
    boneNames,
    inverseRest: Float32Array.from(bones.flatMap((node) => rowsOf(inverseRest.get(node)!))),
    mesh, clips, cloths,
    pictures: readPictures(gltf, data),
  };
}

function readPictures({ materials = [], textures = [], images = [], bufferViews }: Gltf, data: Uint8Array): Pictures {
  const find = (kind: PictureKind, links: readonly (PictureLink | undefined)[]) => {
    const used = new Set(links.flatMap((link) => (link ? [textures[link.index]!.source] : [])));
    if (used.size > 1) throw new Error(`A figure needs exactly one picture for its ${kind}, and this one has ${used.size}`);
    const [image] = [...used].map((source) => images[source]!);
    if (!image) return {};
    const { byteOffset = 0, byteLength } = bufferViews[image.bufferView]!;
    return { [kind]: { bytes: data.slice(byteOffset, byteOffset + byteLength), type: image.mimeType } };
  };
  const pictures = {
    ...find("colour", materials.map((one) => one.pbrMetallicRoughness?.baseColorTexture)),
    ...find("bumps", materials.map((one) => one.normalTexture)),
    // Openness to the sky shares the picture of roughness and metal.
    ...find("surface", materials.flatMap((one) => [one.pbrMetallicRoughness?.metallicRoughnessTexture, one.occlusionTexture])),
    ...find("glow", materials.map((one) => one.emissiveTexture)),
  };
  if (!("colour" in pictures)) throw new Error("A figure needs a colour picture");
  return pictures as Pictures;
}

function openGlb(file: Uint8Array): { gltf: Gltf; data: Uint8Array<ArrayBuffer> } {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (file.length < 20 || new TextDecoder().decode(file.subarray(0, 4)) !== "glTF" || view.getUint32(4, true) !== 2) {
    throw new Error("This is not a binary glTF 2.0 file. If it is a small text file, run `git lfs pull`");
  }
  const jsonLength = view.getUint32(12, true), dataStart = 20 + jsonLength;
  if (view.getUint32(16, true) !== JSON_CHUNK || view.getUint32(dataStart + 4, true) !== DATA_CHUNK) {
    throw new Error("This glTF file keeps its data in other files. Export it as one binary file");
  }
  const gltf = JSON.parse(new TextDecoder().decode(file.subarray(20, dataStart))) as Gltf;
  return { gltf, data: new Uint8Array(file.subarray(dataStart + 8, dataStart + 8 + view.getUint32(dataStart, true))) };
}

function readNumbers({ accessors, bufferViews }: Gltf, data: Uint8Array, index: number): Float32Array {
  const { bufferView, byteOffset = 0, componentType, normalized, count, type } = accessors[index]!;
  const source = bufferViews[bufferView]!;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const [bytes, most, at] = {
    5120: [1, 127, (i: number) => view.getInt8(i)],
    5121: [1, 255, (i: number) => view.getUint8(i)],
    5122: [2, 32767, (i: number) => view.getInt16(i, true)],
    5123: [2, 65535, (i: number) => view.getUint16(i, true)],
    5125: [4, 1, (i: number) => view.getUint32(i, true)],
    5126: [4, 1, (i: number) => view.getFloat32(i, true)],
  }[componentType] as [number, number, (i: number) => number];
  const size = SIZES[type]!, stride = source.byteStride ?? size * bytes, start = (source.byteOffset ?? 0) + byteOffset;
  return Float32Array.from({ length: count * size }, (_, i) => {
    const value = at(start + Math.floor(i / size) * stride + (i % size) * bytes);
    return normalized ? Math.max(value / most, -1) : value;
  });
}

// glTF figures face z and have y pointing up. Ours face x and have z pointing up, so each axis moves one place.
const turnVector = ([x, y, z]: Iterable<number>): [number, number, number] => [z!, x!, y!];

/** The same change for a matrix that leads from one place in the file to another. */
function turnMatrix(matrix: Mat4, scale: number): Mat4 {
  const from = [2, 0, 1, 3];
  return Array.from({ length: 16 }, (_, i) => {
    const column = i >> 2, row = i & 3;
    return matrix[from[column]! * 4 + from[row]!]! * (column === 3 && row < 3 ? scale : 1);
  });
}

function localMatrix(node: Node, scale: number): Mat4 {
  if (node.matrix) return turnMatrix(node.matrix, scale);
  const [x, y, z, w] = (node.rotation ?? [0, 0, 0, 1]) as [number, number, number, number];
  const [sx, sy, sz] = (node.scale ?? [1, 1, 1]) as [number, number, number];
  const at = node.translation ?? [0, 0, 0];
  return turnMatrix([
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    at[0]!, at[1]!, at[2]!, 1,
  ], scale);
}

function isIdentity(matrix: Mat4): boolean {
  return matrix.every((value, i) => Math.abs(value - (i % 5 === 0 ? 1 : 0)) < 1e-4);
}

function rowsOf(matrix: Mat4): number[] {
  return Array.from({ length: 12 }, (_, i) => matrix[(i % 4) * 4 + (i >> 2)]!);
}

function collectPoints(
  gltf: Gltf, read: (accessor: number) => Float32Array, joints: readonly number[],
  inverseRest: ReadonlyMap<number, Mat4>, parentOf: ReadonlyMap<number, number>, scale: number,
  wanted: (name: string) => boolean,
): { mesh: Omit<FigureMesh, "bones">; boneNodes: number[] } {
  const positions: number[] = [], normals: number[] = [], pictureAt: number[] = [], indices: number[] = [];
  const boneNodes: number[] = [], weights: number[] = [];
  gltf.nodes.forEach((node, nodeNumber) => {
    if (node.mesh === undefined || !wanted(node.name ?? "")) return;
    // A thing that hangs from a bone moves along with the resting figure, and then follows that bone alone.
    let place: Mat4 | undefined, holder = -1;
    if (node.skin === undefined) {
      place = localMatrix(node, scale);
      let above = parentOf.get(nodeNumber);
      while (above !== undefined && !inverseRest.has(above)) {
        place = multiply(localMatrix(gltf.nodes[above]!, scale), place);
        above = parentOf.get(above);
      }
      if (above === undefined) return; // scenery that belongs to no figure
      holder = above;
      place = multiply(invert(inverseRest.get(above)!), place);
    }
    for (const { attributes, indices: triangles, mode = 4 } of gltf.meshes[node.mesh]!.primitives) {
      const { POSITION, NORMAL, TEXCOORD_0, JOINTS_0, WEIGHTS_0 } = attributes;
      const skinned = JOINTS_0 !== undefined && WEIGHTS_0 !== undefined;
      if (mode !== 4 || POSITION === undefined || NORMAL === undefined || TEXCOORD_0 === undefined || (!place && !skinned)) {
        throw new Error(`"${node.name}" needs triangles with normals and picture coordinates, and weights if it bends`);
      }
      const start = positions.length / 3;
      const points = read(POSITION), directions = read(NORMAL);
      for (let i = 0; i < points.length; i += 3) {
        const point = turnVector(points.subarray(i, i + 3)).map((value) => value * scale);
        const direction = turnVector(directions.subarray(i, i + 3));
        const moved = place ? transform(place, point, 1) : point;
        const turned = place ? transform(place, direction, 0) : direction;
        const length = Math.hypot(...turned) || 1;
        positions.push(...moved);
        normals.push(...turned.map((value) => Math.round((value / length) * 127)), 0);
      }
      for (const value of read(TEXCOORD_0)) pictureAt.push(value);
      if (place) {
        for (let i = 0; i < points.length; i += 3) {
          boneNodes.push(holder, holder, holder, holder);
          weights.push(255, 0, 0, 0);
        }
      } else {
        const numbers = read(JOINTS_0!), pulls = read(WEIGHTS_0!);
        for (let i = 0; i < numbers.length; i += 4) {
          const shares = roundWeights(pulls.subarray(i, i + 4));
          weights.push(...shares);
          // A bone without pull must not keep that bone alive.
          const strongest = shares.indexOf(Math.max(...shares));
          for (let k = 0; k < 4; k++) boneNodes.push(joints[numbers[i + (shares[k]! > 0 ? k : strongest)]!]!);
        }
      }
      for (const value of read(triangles)) indices.push(value + start);
    }
  });
  if (positions.length / 3 > 65535) throw new RangeError("A figure can hold at most 65,535 points");
  return {
    boneNodes,
    mesh: {
      positions: Float32Array.from(positions), normals: Int8Array.from(normals), pictureAt: Float32Array.from(pictureAt),
      weights: Uint8Array.from(weights), indices: Uint16Array.from(indices),
    },
  };
}

function transform(matrix: Mat4, [x, y, z]: readonly number[], w: 0 | 1): number[] {
  return [0, 1, 2].map((row) => matrix[row]! * x! + matrix[4 + row]! * y! + matrix[8 + row]! * z! + matrix[12 + row]! * w);
}

/** Whole numbers that add up to exactly 255, so that no point shrinks or grows. */
function roundWeights(weights: Float32Array): number[] {
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (!(total > 0)) throw new Error("A point of this figure follows no bone");
  const rounded = Array.from(weights, (value) => Math.round((value / total) * 255));
  const strongest = rounded.indexOf(Math.max(...rounded));
  rounded[strongest]! += 255 - rounded.reduce((sum, value) => sum + value, 0);
  return rounded;
}

/** The bones that move points and all bones above them, parents first. */
function usedBones(
  nodes: readonly number[], parentOf: ReadonlyMap<number, number>, joints: ReadonlyMap<number, unknown>,
): number[] {
  const bones: number[] = [];
  const add = (node: number) => {
    if (bones.includes(node)) return;
    const parent = parentOf.get(node);
    if (parent !== undefined && joints.has(parent)) add(parent);
    bones.push(node);
  };
  new Set(nodes).forEach(add);
  if (bones.filter((node) => !joints.has(parentOf.get(node) ?? -1)).length !== 1) {
    throw new Error("All bones must hang from one root bone");
  }
  return bones;
}

function readClip(
  gltf: Gltf, read: (accessor: number) => Float32Array, source: string, loops: boolean, bones: readonly number[],
  scale: number,
): Clip {
  const animation = gltf.animations?.find(({ name }) => name === source);
  if (!animation) {
    const names = gltf.animations?.map(({ name }) => name).join(", ");
    throw new Error(`The file has no clip called "${source}". It has: ${names}`);
  }
  const tracks = animation.channels.map(({ sampler, target }) => {
    const { input, output, interpolation = "LINEAR" } = animation.samplers[sampler]!;
    if (interpolation === "CUBICSPLINE") throw new Error(`Export "${source}" with linear or stepped movement`);
    return { ...target, times: read(input), values: read(output), steps: interpolation === "STEP" };
  });
  const start = Math.min(...tracks.map(({ times }) => times[0]!));
  const end = Math.max(...tracks.map(({ times }) => times.at(-1)!));
  const frames = Math.round((end - start) * CLIP_RATE) + 1;
  const rotations = new Int16Array(frames * bones.length * 4), positions = new Float32Array(frames * bones.length * 3);
  bones.forEach((node, bone) => {
    const track = (path: string) => tracks.find((one) => one.node === node && one.path === path);
    const rest = gltf.nodes[node]!;
    if (rest.matrix) throw new Error("Bones must have separate positions and rotations");
    if ([...(track("scale")?.values ?? rest.scale ?? [])].some((value) => Math.abs(value - 1) > 0.01)) {
      throw new Error(`"${source}" changes the size of "${rest.name}", which the engine cannot do`);
    }
    for (let frame = 0; frame < frames; frame++) {
      const time = start + frame / CLIP_RATE, at = frame * bones.length + bone;
      const [x, y, z, w] = valueAt(track("rotation"), time, 4) ?? rest.rotation ?? [0, 0, 0, 1];
      const length = Math.hypot(x!, y!, z!, w!);
      rotations.set([z!, x!, y!, w!].map((value) => Math.round((value / length) * 32767)), at * 4);
      const position = valueAt(track("translation"), time, 3) ?? rest.translation ?? [0, 0, 0];
      positions.set(turnVector(position).map((value) => value * scale), at * 3);
    }
  });
  return { frames, loops, rotations, positions };
}

function valueAt(
  track: { times: Float32Array; values: Float32Array; steps: boolean } | undefined, time: number, size: number,
): number[] | undefined {
  if (!track) return undefined;
  const { times, values, steps } = track;
  let second = times.findIndex((value) => value > time);
  if (second < 0) second = times.length - 1;
  const first = Math.max(second - 1, 0);
  const gap = times[second]! - times[first]!;
  const share = gap > 0 ? Math.min(Math.max((time - times[first]!) / gap, 0), 1) : 0;
  const between = steps ? Math.floor(share) : share;
  const a = values.subarray(first * size, first * size + size), b = values.subarray(second * size, second * size + size);
  const opposite = size === 4 && a.reduce((sum, value, i) => sum + value * b[i]!, 0) < 0 ? -1 : 1;
  return Array.from(a, (value, i) => value * (1 - between) + b[i]! * opposite * between);
}
