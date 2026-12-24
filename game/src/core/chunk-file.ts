/**
 * Our own file layout: four letters that name the kind of file, a JSON description, then blocks of numbers. The
 * description refers to a block by its place in the list.
 */
export function writeChunkFile(kind: string, description: unknown, blocks: readonly Uint8Array[]): Uint8Array {
  const lengths = blocks.map(({ length }) => length);
  const json = new TextEncoder().encode(JSON.stringify({ lengths, description }));
  const dataStart = align(8 + json.length);
  const file = new Uint8Array(lengths.reduce((at, length) => align(at + length), dataStart));
  file.set(new TextEncoder().encode(kind));
  new DataView(file.buffer).setUint32(4, json.length, true);
  file.set(json, 8);
  let at = dataStart;
  for (const block of blocks) {
    file.set(block, at);
    at = align(at + block.length);
  }
  return file;
}

/** Every block starts at a multiple of four bytes, so it can be read as numbers in place. */
export function readChunkFile<T>(kind: string, file: ArrayBuffer): { description: T; blocks: Uint8Array<ArrayBuffer>[] } {
  const found = file.byteLength < 8 ? "" : new TextDecoder().decode(new Uint8Array(file, 0, 4));
  if (found !== kind) throw new Error(`This is not a model file of kind ${kind}`);
  const jsonLength = new DataView(file).getUint32(4, true);
  const json = new TextDecoder().decode(new Uint8Array(file, 8, jsonLength));
  const { lengths, description } = JSON.parse(json) as { lengths: number[]; description: T };
  let at = align(8 + jsonLength);
  const blocks = lengths.map((length) => {
    const block = new Uint8Array(file, at, length);
    at = align(at + length);
    return block;
  });
  return { description, blocks };
}

/** The bytes behind a list of numbers. */
export function bytesOf({ buffer, byteOffset, byteLength }: ArrayBufferView): Uint8Array {
  return new Uint8Array(buffer, byteOffset, byteLength);
}

function align(length: number): number {
  return Math.ceil(length / 4) * 4;
}
