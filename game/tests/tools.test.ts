import { expect, test } from "vitest";
import { measureSmoothness, median } from "../src/core/frame-times.ts";
import type { MeshData, Model, ModelPack } from "../src/core/model-pack.ts";
import { isBlocked, readGround } from "../src/core/place.ts";
import { layOutGallery } from "../src/tools/gallery-layout.ts";

test("smoothness counts every frame and finds the slow ones", () => {
  const times = [...Array(196).fill(10), 40, 40, 50, 50];
  const { framesPerSecond, slowFrame } = measureSmoothness(times);
  expect(framesPerSecond).toBeCloseTo(200 / 2.14, 5);
  expect(slowFrame).toBe(40);
  expect(measureSmoothness([20])).toEqual({ framesPerSecond: 50, slowFrame: 20 });
  expect(median([5, 1, 3])).toBe(3);
  expect(median([4, 1, 3, 2])).toBe(2.5);
});

test("the gallery gives every model and figure a spot of its own", () => {
  const rough = { positions: Float32Array.from([0, 0, 0, 0, 0, 36.2]) } as MeshData;
  const piece = { mesh: "post", at: [0, 0, 36.2], scale: 2 } as unknown as Model["pieces"][number];
  const thing: Model = { parts: [], pieces: [piece], lights: [] }, house: Model = { ...thing, footprint: [6, 5] };
  const models: Record<string, Model> = { house, tower: house };
  for (let i = 0; i < 20; i++) models[`thing-${i}`] = thing;
  const pack = { palette: [], meshes: { post: { fine: rough, rough } }, models } as ModelPack;
  const { file, exhibits } = layOutGallery(pack, ["warrior"]);
  expect(exhibits.map(({ name }) => name).sort()).toEqual([...Object.keys(models), "warrior"].sort());
  const grid = readGround(file, (name) => models[name]?.footprint);
  for (const { name, at, height } of exhibits) {
    expect(isBlocked(grid, ...at)).toBe(models[name]?.footprint !== undefined);
    if (name !== "warrior") expect(height).toBeCloseTo(3);
    for (const other of exhibits) {
      if (other.name !== name) expect(Math.hypot(other.at[0] - at[0], other.at[1] - at[1])).toBeGreaterThan(5);
    }
  }
});
