import type { Model } from "../core/model-pack.ts";
import type { Material } from "../core/materials.ts";

/** Winter puts snow and ice on every model. Summer takes them off and puts leaves on the trees. */
export type Season = "winter" | "summer";

const FROZEN: readonly string[] = ["snow", "ice"];

export const isSnowbank = (mesh: string) => mesh.startsWith("snowbank");

/** Keeps new snow from settling on a material. */
export const withoutSnow = (material: Material): Material => ({ ...material, snow: 0 });

/** The same model without snow and ice. */
export function thaw(model: Model): Model {
  return {
    ...model,
    parts: model.parts.filter(({ material }) => !FROZEN.includes(material.kind))
      .map((part) => ({ ...part, material: withoutSnow(part.material) })),
    pieces: model.pieces.filter(({ mesh }) => !isSnowbank(mesh)),
  };
}
