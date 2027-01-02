import { NOTHING_DONE, type Progress } from "../rules/story.ts";
import type { Spot } from "../rules/obstacles.ts";

// See `docs/design/systems/reading-and-saving.md`.

const STORED = "chapter";
/** Raise it when a map changes so much that old spots may lie in rock, or when the format changes. Older saves then no longer count. */
const VERSION = 1;

export interface Save {
  readonly version: typeof VERSION;
  /** The name of the place, which is in one of the two worlds. */
  readonly place: string;
  readonly at: Spot;
  readonly turn: number;
  readonly canTurn: boolean;
  readonly progress: Progress;
}

const isNames = (value: unknown): value is string[] => Array.isArray(value) && value.every((name) => typeof name === "string");
const isNumber = (value: unknown) => typeof value === "number" && Number.isFinite(value);

/** Reads what the browser kept. Anything that the game can't continue from counts as no save. */
export function readSave(text: string | null, isPlace: (name: string) => boolean): Save | undefined {
  try {
    const save = JSON.parse(text ?? "null") as Partial<Save> | null;
    if (save?.version !== VERSION || typeof save.place !== "string" || !isPlace(save.place)) return undefined;
    if (!Array.isArray(save.at) || save.at.length !== 2 || !save.at.every(isNumber) || !isNumber(save.turn) || typeof save.canTurn !== "boolean") return undefined;
    const progress: Progress = { ...NOTHING_DONE, ...save.progress };
    return [progress.found, progress.opened, progress.heard].every(isNames) ? { ...(save as Save), progress } : undefined;
  } catch {
    return undefined;
  }
}

/** Reads from the storage of the browser, which some private windows refuse. */
export function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Returns whether the browser kept it. */
export function remember(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export const loadSave = (isPlace: (name: string) => boolean): Save | undefined => readSave(recall(STORED), isPlace);

/** Returns whether the browser kept it. */
export const keepSave = (save: Omit<Save, "version">): boolean => remember(STORED, JSON.stringify({ version: VERSION, ...save }));
