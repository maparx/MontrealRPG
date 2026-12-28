import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import figures from "../../content/models/figures.json" with { type: "json" };
import triplexes from "../../content/models/triplexes.json" with { type: "json" };
import houses from "../../content/models/houses.json" with { type: "json" };
import { encodeFigure } from "../core/figure.ts";
import { type MeshData, encodePack } from "../core/model-pack.ts";
import { BUILDING_PIECES } from "../models/building-pieces.ts";
import { type HouseRecipe, buildHouse, roofName } from "../models/house.ts";
import { PALETTE } from "../models/palette.ts";
import { sculptPiece } from "../models/piece.ts";
import { PLEX_PIECES } from "../models/plex-pieces.ts";
import { buildProps } from "../models/props.ts";
import { type TriplexRecipe, buildTriplex } from "../models/triplex.ts";
import { STREET_PIECES } from "../models/street-pieces.ts";
import streetCorner from "../../content/places/street-corner.json" with { type: "json" };
import type { PlaceFile } from "../core/place.ts";
import { type FigureRecipe, importFigure } from "./import-figure.ts";
import { makePlateauBlock } from "./make-plateau-block.ts";
import { makeTestArea } from "./make-test-area.ts";

// Builds every generated model into one file, and every imported figure into its own, so the player's browser never has to. It does nothing when
// the files are up to date.

const game = new URL("../../", import.meta.url);
const folder = new URL("public/models/", game);
const stamp = new URL("models.source", folder);
const outputs = ["street.bin", "test-area.json", "plateau-block.json", ...Object.keys(figures).map((name) => `${name}.bin`)].map((name) => new URL(name, folder));

const version = hashSources();
if (existsSync(stamp) && readFileSync(stamp, "utf8") === version && outputs.every((url) => existsSync(url))) {
  console.log("Models are up to date.");
} else {
  const meshes: Record<string, { fine: MeshData; rough: MeshData }> = {};
  for (const [name, recipe] of Object.entries({ ...BUILDING_PIECES, ...PLEX_PIECES, ...STREET_PIECES })) {
    meshes[name] = { fine: sculptPiece(recipe, "fine"), rough: sculptPiece(recipe, "rough") };
  }
  const models = buildProps();
  for (const [name, recipe] of Object.entries(houses)) {
    const { model, roof } = buildHouse(name, recipe as unknown as HouseRecipe);
    models[name] = model;
    meshes[roofName(name)] = roof;
  }
  for (const [name, recipe] of Object.entries(triplexes)) {
    const { model, roof } = buildTriplex(name, recipe as unknown as TriplexRecipe);
    models[name] = model;
    meshes[roofName(name)] = roof;
  }
  mkdirSync(folder, { recursive: true });
  save("street.bin", encodePack({ palette: PALETTE, meshes, models }));
  for (const [name, recipe] of Object.entries(figures)) {
    save(`${name}.bin`, encodeFigure(importFigure(readFileSync(new URL(`assets/${recipe.file}`, game)), recipe as FigureRecipe)));
  }
  const scatter = streetCorner.scatter as PlaceFile["scatter"];
  for (const [name, place] of Object.entries({ "test-area": makeTestArea(scatter), "plateau-block": makePlateauBlock(scatter) })) {
    save(`${name}.json`, new TextEncoder().encode(JSON.stringify(place)));
  }
  writeFileSync(stamp, version);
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
