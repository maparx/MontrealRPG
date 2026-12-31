import { expect, test } from "vitest";
import { lowerCamera } from "../src/app/overlook.ts";
import { CAMERA } from "../src/app/street.ts";
import { measureTiles, planTiles } from "../src/engine/ground-tiles.ts";
import { HIGH_DETAIL, LOW_DETAIL } from "../src/engine/look.ts";
import { TileStore } from "../src/engine/tile-store.ts";
import { createView } from "../src/engine/view.ts";
import { PATH_LENGTH, heightAt, onPath } from "../src/tools/make-first-look.ts";

const SIZE = 150, CELL = 1.25, REACH = 400;
const heights = Float32Array.from({ length: (SIZE + 1) ** 2 }, (_, i) => heightAt((i % (SIZE + 1)) * CELL, Math.floor(i / (SIZE + 1)) * CELL));
const land = measureTiles({ width: SIZE, depth: SIZE, heights });
const overlook = { at: onPath(PATH_LENGTH), reach: 24, pitch: 0.1, distance: 13 };

test.each([["phone", LOW_DETAIL], ["computer", HIGH_DETAIL]] as const)(
  "on a %s, a walk to a place where the camera lowers never paints many tiles at once", (_, { groundSize }) => {
    const most = Math.floor(22 * 1024 / groundSize);
    const store = new TileStore<{ name: string }>(most, (place, old) => Object.assign(old ?? { name: "" }, { name: String(place) }));
    let before = 0;
    const paintedAtOnce: number[] = [];
    for (let frame = 0; frame <= 600; frame++) {
      const along = Math.min(20 + frame * 0.2, PATH_LENGTH), [x, y] = onPath(along);
      const camera = { ...lowerCamera(CAMERA, [overlook], [x, y]), target: [x, y, heightAt(x, y) + CAMERA.target[2]] as const };
      const { visible, soon } = planTiles(createView(camera, 16 / 9), land, most, REACH), drawn = store.choose({ visible, soon });
      // Nothing that is drawn was painted over in the same frame.
      for (const { place, content } of drawn) expect(content.name).toBe(String(place));
      if (frame > 0) paintedAtOnce.push(store.painted - before);
      before = store.painted;
      if (frame === 600) expect(drawn.filter(({ isStandIn }) => isStandIn)).toEqual([]);
    }
    expect(Math.max(...paintedAtOnce)).toBeLessThanOrEqual(2);
  });

test("a picture that may be shown later gets ready one tile at a time", () => {
  const { groundSize } = HIGH_DETAIL, most = Math.floor(22 * 1024 / groundSize), [x, y] = onPath(36);
  const store = new TileStore<string>(most, (place) => String(place));
  const plan = planTiles(createView({ ...CAMERA, target: [x, y, heightAt(x, y)] }, 16 / 9), land, most, REACH);
  let calls = 1;
  for (let before = 0; !store.getReady(plan); calls++) {
    expect(store.painted - before).toBe(1);
    before = store.painted;
    expect(calls).toBeLessThan(100);
  }
  const { painted } = store;
  expect(store.choose(plan).filter(({ isStandIn }) => isStandIn)).toEqual([]);
  expect(store.painted - painted).toBeLessThanOrEqual(1); // one that may soon be needed
});
