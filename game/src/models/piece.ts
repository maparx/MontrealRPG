import type { Vec3 } from "../core/matrix.ts";
import type { MeshData } from "../core/model-pack.ts";
import { type Random, seededRandom } from "../core/random.ts";
import { Shape, type SnowCover } from "./sculpt.ts";
import type { Season } from "./season.ts";
import { simplify } from "./simplify.ts";

export interface PieceRecipe {
  /** Size of the finest detail, in model units. */
  readonly step: number;
  /** The box that the piece fits in. */
  readonly low: Vec3;
  readonly high: Vec3;
  readonly seed: number;
  readonly snow?: SnowCover;
  /** The back is never seen, so its faces are left out. */
  readonly againstWall?: boolean;
  readonly build: (shape: Shape, random: Random) => void;
}

/** `fine` is seen by the player. `rough` casts shadows and is seen in the distance. */
export type Quality = "fine" | "rough";
const QUALITY = { fine: { step: 1.25, error: 0.5 }, rough: { step: 2.4, error: 4 } } as const;

export function sculptPiece(recipe: PieceRecipe, quality: Quality, season: Season = "winter"): MeshData {
  const { step, error } = QUALITY[quality];
  const shape = new Shape();
  shape.snow = recipe.snow;
  recipe.build(shape, seededRandom(recipe.seed));
  if (season === "summer") shape.thaw();
  // Shadows need the back as well.
  const againstWall = quality === "fine" && recipe.againstWall;
  return simplify(shape.build(recipe.step * step, recipe.low, recipe.high, againstWall), error);
}
