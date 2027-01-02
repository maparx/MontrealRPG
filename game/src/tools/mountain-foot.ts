import type { Way } from "../rules/ways.ts";

/** Where a hero arrives who comes from the cemetery. */
export const MOUNTAIN_FOOT: Pick<Way, "arrive" | "turn"> = { arrive: [161.25, 161.25], turn: -Math.PI * 0.75 };
