import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import houses from "../../content/models/houses.json" with { type: "json" };
import { type MeshData, encodePack } from "../core/model-pack.ts";
import { BUILDING_PIECES } from "../models/building-pieces.ts";
import { type HouseRecipe, buildHouse, roofName } from "../models/house.ts";
import { PALETTE } from "../models/palette.ts";
import { sculptPiece } from "../models/piece.ts";
import { buildProps } from "../models/props.ts";
import { STREET_PIECES } from "../models/street-pieces.ts";

// Builds every model into one file, so the player's browser never has to. It does nothing when the file is up to date.

const game = new URL("../../", import.meta.url);
const folder = new URL("public/models/", game);
const file = new URL("street.bin", folder);
const stamp = new URL("street.source", folder);

const version = hashSources();
if (readIfPresent(stamp) === version && readIfPresent(file) !== undefined) {
  console.log("Models are up to date.");
} else {
  const meshes: Record<string, { fine: MeshData; rough: MeshData }> = {};
  for (const [name, recipe] of Object.entries({ ...BUILDING_PIECES, ...STREET_PIECES })) {
    meshes[name] = { fine: sculptPiece(recipe, "fine"), rough: sculptPiece(recipe, "rough") };
  }
  const models = buildProps();
  for (const [name, recipe] of Object.entries(houses)) {
    const { model, roof } = buildHouse(name, recipe as unknown as HouseRecipe);
    models[name] = model;
    meshes[roofName(name)] = roof;
  }
  const bytes = encodePack({ palette: PALETTE, meshes, models });
  mkdirSync(folder, { recursive: true });
  writeFileSync(file, bytes);
  writeFileSync(stamp, version);
  const size = (count: number) => `${(count / 1e6).toFixed(2)} MB`;
  console.log(`Built ${Object.keys(models).length} models: ${size(bytes.length)}, ${size(gzipSync(bytes).length)} zipped.`);
}

function hashSources(): string {
  const hash = createHash("sha256");
  for (const source of ["src/core/", "src/models/", "src/tools/", "content/models/"]) {
    const directory = new URL(source, game);
    for (const name of readdirSync(directory).sort()) hash.update(name).update(readFileSync(new URL(name, directory)));
  }
  return hash.digest("hex");
}

function readIfPresent(url: URL): string | undefined {
  try {
    return readFileSync(url, "utf8");
  } catch {
    return undefined;
  }
}
