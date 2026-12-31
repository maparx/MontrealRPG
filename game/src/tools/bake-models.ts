import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import figures from "../../content/models/figures.json" with { type: "json" };
import triplexes from "../../content/models/triplexes.json" with { type: "json" };
import houses from "../../content/models/houses.json" with { type: "json" };
import { encodeFigure } from "../core/figure.ts";
import { type MeshData, encodePack } from "../core/model-pack.ts";
import { BUILDING_PIECES } from "../models/building-pieces.ts";
import { CEMETERY_PIECES } from "../models/cemetery-pieces.ts";
import { GRAVE_PIECES } from "../models/grave-pieces.ts";
import { type House, type HouseRecipe, buildHouse, roofName } from "../models/house.ts";
import { ORATORY_MESH, WOOD_MESH, buildOratoryMesh, buildOratoryWood } from "../models/oratory.ts";
import { PALETTE } from "../models/palette.ts";
import { sculptPiece } from "../models/piece.ts";
import { PLEX_PIECES } from "../models/plex-pieces.ts";
import { buildProps } from "../models/props.ts";
import { GAP_PIECES } from "../models/gap-pieces.ts";
import { ROOT_PIECES } from "../models/root-pieces.ts";
import { type Season, isSnowbank, thaw, withoutSnow } from "../models/season.ts";
import { type TriplexRecipe, buildTriplex } from "../models/triplex.ts";
import { STREET_PIECES } from "../models/street-pieces.ts";
import streetCorner from "../../content/places/street-corner.json" with { type: "json" };
import type { PlaceFile } from "../core/place.ts";
import { type FigureRecipe, importFigure } from "./import-figure.ts";
import { makeFirstLook } from "./make-first-look.ts";
import { makePlateauBlock } from "./make-plateau-block.ts";
import { makeTestArea } from "./make-test-area.ts";

// Builds every generated model into one file, and every imported figure into its own, so the player's browser never has to. It does nothing when
// the files are up to date.

const game = new URL("../../", import.meta.url);
const folder = new URL("public/models/", game);
const stamp = new URL("models.source", folder);
const outputs = ["street.bin", "street-summer.bin", "street-autumn.bin", "test-area.json", "plateau-block.json", "first-look.json", "first-look-envers.json", ...Object.keys(figures).map((name) => `${name}.bin`)].map((name) => new URL(name, folder));

let oratory: MeshData, oratoryWood: MeshData;
const version = hashSources();
if (existsSync(stamp) && readFileSync(stamp, "utf8") === version && outputs.every((url) => existsSync(url))) {
  console.log("Models are up to date.");
} else {
  mkdirSync(folder, { recursive: true });
  oratory = buildOratoryMesh();
  oratoryWood = buildOratoryWood();
  save("street.bin", bakePack("winter"));
  save("street-summer.bin", bakePack("summer"));
  save("street-autumn.bin", bakePack("autumn"));
  for (const [name, recipe] of Object.entries(figures)) {
    save(`${name}.bin`, encodeFigure(importFigure(readFileSync(new URL(`assets/${recipe.file}`, game)), recipe as FigureRecipe)));
  }
  const scatter = streetCorner.scatter as PlaceFile["scatter"];
  for (const [name, place] of Object.entries({
    "test-area": makeTestArea(scatter), "plateau-block": makePlateauBlock(scatter),
    "first-look": makeFirstLook(scatter, "montreal"), "first-look-envers": makeFirstLook(scatter, "envers"),
  })) {
    save(`${name}.json`, new TextEncoder().encode(JSON.stringify(place)));
  }
  writeFileSync(stamp, version);
}

/** Every model of the street in one file, as it looks in a season. */
function bakePack(season: Season): Uint8Array {
  const meshes: Record<string, { fine: MeshData; rough: MeshData }> = {}, isThawed = season !== "winter";
  for (const [name, recipe] of Object.entries({ ...BUILDING_PIECES, ...PLEX_PIECES, ...STREET_PIECES, ...CEMETERY_PIECES, ...GRAVE_PIECES, ...ROOT_PIECES, ...GAP_PIECES })) {
    if (isThawed && isSnowbank(name)) continue;
    meshes[name] = { fine: sculptPiece(recipe, "fine", season), rough: sculptPiece(recipe, "rough", season) };
  }
  meshes[ORATORY_MESH] = { fine: oratory, rough: oratory };
  meshes[WOOD_MESH] = { fine: oratoryWood, rough: oratoryWood };
  const models = buildProps(season);
  const addHouse = (name: string, { model, roof }: House) => {
    models[name] = model;
    meshes[roofName(name)] = roof;
  };
  for (const [name, recipe] of Object.entries(houses)) addHouse(name, buildHouse(name, recipe as unknown as HouseRecipe, season));
  for (const [name, recipe] of Object.entries(triplexes)) addHouse(name, buildTriplex(name, recipe as unknown as TriplexRecipe, season));
  if (!isThawed) return encodePack({ palette: PALETTE, meshes, models });
  return encodePack({
    palette: PALETTE.map(withoutSnow), meshes, models: Object.fromEntries(Object.entries(models).map(([name, model]) => [name, thaw(model)])),
  });
}

function hashSources(): string {
  const hash = createHash("sha256");
  for (const source of ["src/core/", "src/models/", "src/tools/", "content/models/", "content/maps/", "content/places/"]) {
    const directory = new URL(source, game);
    for (const name of readdirSync(directory).sort()) hash.update(name).update(readFileSync(new URL(name, directory)));
  }
  for (const { file } of Object.values(figures)) hash.update(readFileSync(new URL(`assets/${file}`, game)));
  return hash.digest("hex");
}

function save(name: string, bytes: Uint8Array): void {
  writeFileSync(new URL(name, folder), bytes);
  const size = (count: number) => `${(count / 1e6).toFixed(2)} MB`;
  console.log(`Built ${name}: ${size(bytes.length)}, ${size(gzipSync(bytes).length)} zipped.`);
}
