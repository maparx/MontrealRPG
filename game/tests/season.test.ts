import { expect, test } from "vitest";
import surfaces from "../content/ground/surfaces.json";
import corner from "../content/places/street-corner.json";
import triplexes from "../content/models/triplexes.json";
import { type PlayableFile, changeSeason } from "../src/app/street.ts";
import { buildProps } from "../src/models/props.ts";
import { SNOW, ICE } from "../src/models/palette.ts";
import { sculptPiece } from "../src/models/piece.ts";
import { PLEX_PIECES } from "../src/models/plex-pieces.ts";
import { thaw } from "../src/models/season.ts";
import { type TriplexRecipe, buildTriplex } from "../src/models/triplex.ts";

const recipe = triplexes["triplex-brick"] as unknown as TriplexRecipe;

test("a house in summer has no snow or ice, and new snow does not settle on it", () => {
  const winter = buildTriplex("house", recipe), summer = buildTriplex("house", recipe, "summer"), model = thaw(summer.model);
  expect(winter.model.parts.some(({ material }) => material.kind === "snow")).toBe(true);
  for (const { material } of model.parts) {
    expect(["snow", "ice"]).not.toContain(material.kind);
    expect(material.snow).toBe(0);
  }
  expect(winter.roof.rough.materials).toContain(SNOW);
  expect(summer.roof.rough.materials).not.toContain(SNOW);
  expect(model.solids).toEqual(winter.model.solids);
});

test("a cornice loses its snow and icicles in summer", () => {
  const cornice = PLEX_PIECES["plex-cornice"]!, frozen = (materials: Uint8Array) => materials.some((value) => value === SNOW || value === ICE);
  expect(frozen(sculptPiece(cornice, "rough").materials)).toBe(true);
  expect(frozen(sculptPiece(cornice, "rough", "summer").materials)).toBe(false);
});

test("only trees in summer have leaves", () => {
  expect(buildProps()["tree"]!.crown).toBeUndefined();
  expect(buildProps("summer")["tree"]!.parts.length).toBeGreaterThan(500);
});

test("summer changes the ground, the light and the plants of a place, and nothing else", () => {
  const winter = corner as unknown as PlayableFile, summer = changeSeason(winter, "summer");
  expect(Object.values(summer.ground.legend)).toContain("grass");
  for (const name of [...Object.values(summer.ground.legend), summer.ground.outside]) {
    expect(surfaces).toHaveProperty(name);
    expect(name).not.toContain("snow");
  }
  expect(summer.look).toBe("summer-evening");
  expect(summer.scatter.wildSurfaces).toContain("grass");
  expect(summer.models).toBe(winter.models);
  expect(summer.ground.rows).toBe(winter.ground.rows);
});
