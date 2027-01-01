import { expect, test } from "vitest";
import obstacleSizes from "../content/models/obstacles.json";
import corner from "../content/places/street-corner.json";
import { CAMERA } from "../src/app/street.ts";
import { lowerCamera } from "../src/app/overlook.ts";
import { type PlaceFile, blockWildLand, isBlocked, readGround } from "../src/core/place.ts";
import { isOverGap } from "../src/rules/explorer.ts";
import { UNITS_PER_METRE } from "../src/core/units.ts";
import { landAt } from "../src/core/terrain.ts";
import { buildProps } from "../src/models/props.ts";
import { PATH_LENGTH, heightAt, makeFirstLook, onPath } from "../src/tools/make-first-look.ts";
import { createView } from "../src/engine/view.ts";
import { project } from "../src/core/matrix.ts";

const models = buildProps("autumn"), scatter = corner.scatter as PlaceFile["scatter"], limits = { steepest: 0.6, deepestWade: 0.45 };
const montreal = makeFirstLook(scatter, "montreal"), envers = makeFirstLook(scatter, "envers");
const steps = Array.from({ length: PATH_LENGTH + 1 }, (_, along) => onPath(along));

const isOverSplit = (spot: readonly [number, number]) => envers.gaps!.some((gap) => isOverGap(gap, spot));

for (const [name, file] of Object.entries({ montreal, envers })) test(`nothing stands in the way on the path in ${name}`, () => {
  const grid = blockWildLand(readGround(file, (model) => models[model]?.footprint), [], limits);
  const sizes: Readonly<Record<string, number>> = obstacleSizes;
  for (const [x, y] of steps) {
    if (name === "envers" && isOverSplit([x, y])) continue; // The hero dashes over it.
    expect(isBlocked(grid, x, y)).toBe(false);
    // Only the hedge of roots closes it, which `turning.test.ts` covers.
    for (const { model, at } of file.models) expect(Math.hypot(at[0] - x, at[1] - y)).toBeGreaterThan(/^(root-arch|root-hedge|landing|gap-rock)/.test(model) ? -1 : (sizes[model] ?? 0) + 0.4);
  }
});

test("both worlds share the land, the mausoleum, the angel and every grave", () => {
  const stones = ({ models: all }: typeof montreal) => all.filter(({ model }) => /headstone|mausoleum|angel|oratory/.test(model));
  expect(stones(envers)).toEqual(stones(montreal));
  expect(stones(montreal).length).toBeGreaterThan(100);
  // Only the gap across the path differs.
  const lower = envers.ground.heights!.flatMap((row, fromTop) => row.flatMap((height, x) =>
    (height === montreal.ground.heights![fromTop]![x] ? [] : [[x * 1.25, (envers.ground.heights!.length - 1 - fromTop) * 1.25] as const])));
  expect(lower.length).toBeGreaterThan(100);
  expect(lower.every(isOverSplit)).toBe(true);
  expect(envers.look).not.toBe(montreal.look);
});

test("the spot of the crossing is the same in both worlds, free to reach, and in front of the door", () => {
  const { to, ...spot } = montreal.crossing!, { to: back, ...other } = envers.crossing!;
  expect([to, back]).toEqual(["first-look-envers", "first-look"]);
  expect(other).toEqual(spot);
  expect(Math.hypot(spot.at[0] - spot.door[0], spot.at[1] - spot.door[1])).toBeLessThan(4);
  for (const file of [montreal, envers]) {
    expect(isBlocked(blockWildLand(readGround(file, (model) => models[model]?.footprint), [], limits), ...spot.at)).toBe(false);
  }
});

test("the dome shows at the overlook, and not on the way there", () => {
  const { at: [x, y] } = montreal.models.find(({ model }) => model === "oratory")!;
  const top = [x, y, heightAt(x, y) + models.oratory!.lights[0]!.at[2] / UNITS_PER_METRE] as const; // the light above the dome
  const isSeen = (along: number) => {
    const spot = onPath(along), camera = lowerCamera(CAMERA, montreal.overlooks!, spot);
    const [across, up, depth] = project(createView({ ...camera, target: [...spot, heightAt(...spot) + 0.6] }, 16 / 9).matrix, top);
    return depth < 1 && Math.abs(across) < 0.8 && Math.abs(up) < 0.95;
  };
  expect(isSeen(PATH_LENGTH)).toBe(true);
  for (const along of [0, 30, 60]) expect(isSeen(along)).toBe(false);
});

test("the camera lowers evenly and returns when the hero walks back", () => {
  const pitches = steps.map((spot) => lowerCamera(CAMERA, montreal.overlooks!, spot).pitch);
  expect(pitches[0]).toBe(CAMERA.pitch);
  expect(pitches.at(-1)).toBeCloseTo(montreal.overlooks![0]!.pitch);
  for (let i = 1; i < pitches.length; i++) expect(pitches[i - 1]! - pitches[i]!).toBeLessThan(0.1);
});

test("the land of the map is the land that the path was planned on", () => {
  const grid = readGround(montreal, (model) => models[model]?.footprint), [x, y] = onPath(PATH_LENGTH);
  expect(landAt(grid, x, y)).toBeCloseTo(heightAt(x, y), 0);
});

test("the fence around the vault leaves its door free", () => {
  for (const { models: all } of [montreal, envers]) {
    const [x, y] = all.find(({ model }) => model === "mausoleum")!.at, fence = all.filter(({ model }) => model === "grave-fence");
    expect(fence.length).toBeGreaterThan(0);
    // The door is in the middle of a front of 7.5 m. Each stretch of fence starts at its post and is 1.25 m long.
    for (const { at, turn } of fence) if (turn === 0) expect(at[0] + 1.25 < x + 2.5 || at[0] > x + 5).toBe(true);
    expect(fence.every(({ at }) => at[1] > y)).toBe(true);
  }
});
