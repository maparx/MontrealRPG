import { expect, test } from "vitest";
import corner from "../content/places/street-corner.json";
import type { PlayableFile } from "../src/app/street.ts";
import type { MeshData, ModelPack } from "../src/core/model-pack.ts";
import { readGround } from "../src/core/place.ts";
import { CELL } from "../src/core/units.ts";
import { findChangedTiles } from "../src/engine/ground-tiles.ts";
import {
  History, addThing, boxAround, checkPlace, findHit, paintGround, removeThing, replaceThing, snap, turnThing, writePlace,
} from "../src/tools/edit-place.ts";

const thing = { parts: [], pieces: [], lights: [] };
const pack: ModelPack = {
  palette: [], meshes: { none: { fine: {} as MeshData, rough: {} as MeshData } }, models: { house: { ...thing, footprint: [3, 1] }, lamp: thing },
};
const { hero, scatter } = corner as unknown as PlayableFile;
const file: PlayableFile = {
  ground: { legend: { c: "cobble", s: "snowy-soil" }, outside: "snowy-soil", rows: ["ssssss", "ssssss", "cccccc", "cccccc"] },
  models: [{ model: "house", at: [0, 2 * CELL] }, { model: "lamp", at: [5, 1] }], hero: { ...hero, at: [6, 0.5] }, scatter,
};

test("a building snaps to the ground squares, and something small stays where it is put", () => {
  expect(snap(pack, "house", [1.4, 2.4])).toEqual([CELL, 2 * CELL]);
  expect(snap(pack, "lamp", [1.404, 2.4])).toEqual([1.4, 2.4]);
});

test("a building turns around its middle, and comes back after four turns", () => {
  const [house, lamp] = file.models, once = turnThing(pack, house!);
  expect(once.at).toEqual([CELL, CELL]);
  expect(checkPlace(pack, replaceThing(file, 0, once)).blocked.reduce((sum, value) => sum + value)).toBe(3);
  let turned = house!;
  for (let i = 0; i < 4; i++) turned = turnThing(pack, turned);
  expect(turned).toEqual({ ...house, turn: 0 });
  expect(turnThing(pack, lamp!).turn).toBeCloseTo(Math.PI / 8, 2);
});

test("overlapping buildings, places off the map and unknown names are refused", () => {
  expect(() => checkPlace(pack, addThing(file, { model: "house", at: [2 * CELL, 2 * CELL] }))).toThrow("overlap");
  expect(() => checkPlace(pack, addThing(file, { model: "house", at: [5 * CELL, 0] }))).toThrow("edge");
  expect(() => checkPlace(pack, addThing(file, { model: "house", at: [3 * CELL, 0] }))).toThrow("hero");
  expect(() => checkPlace(pack, addThing(file, { model: "castle", at: [0, 0] }))).toThrow("castle");
  expect(() => checkPlace(pack, { ...file, ground: { ...file.ground, outside: "lava" } })).toThrow("lava");
  expect(() => checkPlace(pack, addThing(file, { model: "house", at: [3 * CELL, 2 * CELL] }))).not.toThrow();
});

test("the brush counts rows from the bottom and stops at the edge", () => {
  const { rows } = paintGround(file, [[0, 0], [5, 3], [6, 0], [-1, 2], [0, 9]], "s").ground;
  expect(rows).toEqual(["ssssss", "ssssss", "cccccc", "sccccc"]);
});

test("a click finds the thing in front, not the one behind it", () => {
  const boxes = file.models.map((other) => boxAround(pack, checkPlace(pack, file), other));
  expect(findHit(boxes, [1, 10, 0.1], [1, 0, 0.1])).toBe(0);
  expect(findHit([boxes[0]!, { low: [0, 5, 0], high: [3, 6, 1] }], [1, 10, 0.1], [1, 0, 0.1])).toBe(1);
  expect(findHit(boxes, [1, 10, 0.1], [1, 20, 0.1])).toBe(-1);
});

test("undo and redo walk through the changes, and a new change ends the redo", () => {
  const history = new History(file), smaller = removeThing(file, 1);
  history.change(smaller);
  history.undo();
  expect(history.now).toBe(file);
  history.redo();
  expect(history.now).toBe(smaller);
  history.undo();
  history.change(removeThing(file, 0));
  expect(history.canRedo).toBe(false);
});

test("a saved place reads back the same, with one thing per line", () => {
  for (const place of [file, corner as unknown as PlayableFile]) {
    const text = writePlace(place);
    expect(JSON.parse(text)).toEqual(place);
    expect(text.split("\n").length).toBeGreaterThan(place.models.length + place.ground.rows.length);
  }
});

test("only the tiles near a change are painted anew", () => {
  const rows = Array(40).fill("c".repeat(40)), wide = { ...file, ground: { ...file.ground, rows }, models: [] };
  const footprint = () => undefined, before = readGround(wide, footprint);
  expect(findChangedTiles(before, readGround(wide, footprint)).size).toBe(0);
  expect([...findChangedTiles(before, readGround(paintGround(wide, [[20, 20]], "s"), footprint))]).toEqual(["2,2"]);
  expect([...findChangedTiles(before, readGround(paintGround(wide, [[16, 20]], "s"), footprint))].sort()).toEqual(["1,2", "2,2"]);
});
