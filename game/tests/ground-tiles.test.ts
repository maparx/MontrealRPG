import { expect, test } from "vitest";
import streetCorner from "../content/places/street-corner.json";
import { CAMERA } from "../src/app/street.ts";
import { HIGH_DETAIL, LOW_DETAIL } from "../src/engine/look.ts";
import { measureTiles, planTiles } from "../src/engine/ground-tiles.ts";
import { createView } from "../src/engine/view.ts";
import type { Vec3 } from "../src/core/matrix.ts";

const { rows } = streetCorner.ground, width = rows[0]!.length, depth = rows.length;
const flat = measureTiles({ width, depth, heights: new Float32Array((width + 1) * (depth + 1)) });
const plan = (target: Vec3, most = 40, distance = CAMERA.distance) =>
  planTiles(createView({ ...CAMERA, target, distance }, 16 / 9), flat, most);
const names = (tiles: readonly (readonly [number, number])[]) => tiles.map(String);

test("a tile is planned once, and never more than fit in memory", () => {
  for (const [most, distance] of [[40, 23], [18, 23], [18, 80]] as const) {
    const { visible, soon } = plan([15, 15, 0.6], most, distance), all = names([...visible, ...soon]);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeLessThanOrEqual(most);
    expect(visible.length).toBeGreaterThan(3);
  }
});

test.each([["phone", LOW_DETAIL], ["computer", HIGH_DETAIL]] as const)("on a %s, running never waits for new ground", (_, detail) => {
  const most = Math.floor(22 * 1024 / detail.groundSize);
  for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1], [0.7, 0.7], [-0.7, 0.7]] as const) {
    const painted = new Set(names(plan([15, 15, 0.6], most).visible));
    // One tile per frame, and one second to look around before running at 4 metres per second.
    for (let frame = 0; frame < 5 * 30; frame++) {
      const far = (Math.max(frame - 30, 0) / 30) * 4;
      const { visible, soon } = plan([15 + x * far, 15 + y * far, 0.6], most);
      expect(names(visible).filter((name) => !painted.has(name))).toEqual([]);
      const next = names(soon).find((name) => !painted.has(name));
      if (next) painted.add(next);
      for (const name of painted) if (!names([...visible, ...soon]).includes(name)) painted.delete(name);
    }
  }
});
