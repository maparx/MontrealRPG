import { type Material, material } from "../core/materials.ts";

/** The materials a sculpted piece may use. Each point of a mesh stores one of these numbers. */
export const WALL = 0, PAINTED = 1, SNOW = 2, IRON = 3, PANE = 4, SLATE = 5, BRICK = 6, ICE = 7, TRIM = 8, BARK = 9,
  WOOD = 10, ROPE = 11, COPPER = 12, HOLLOW = 13, TAR = 14,
  GRANITE = 15, DARK_GRANITE = 16, FLOODLIT = 17, VERDIGRIS = 18, LIT_WINDOW = 19, PALE_COPPER = 20, BRONZE = 21, DIM_WINDOW = 22, WINDOW_BAR = 23,
  CARVED = 24, DARK_STONE = 25, DOOR_BRONZE = 26,
  WALL_STONE = 27, WARM_STONE = 28, SOOTY_STONE = 29, OLD_COPPER = 30,
  FIR = 31, FAR_TWIG = 32, ROSE_STONE = 33, ROOT = 34, ASH = 35;

/** `WALL` and `PAINTED` take their colour from each placed copy, so one mesh serves many buildings. */
export const PALETTE: readonly Material[] = [
  material("ashlar", "#6a6c70", { snow: 0.8 }),
  material("wood", "#3a4340", { snow: 0.5 }),
  material("snow", "#9ca2a5"),
  material("iron", "#363b43", { snow: 0.6 }),
  material("pane", "#1b2530"),
  material("slate", "#4a525c", { snow: 1.05 }),
  material("brick", "#5d3b32", { snow: 0.7 }),
  material("ice", "#5f7880", { snow: 0.5 }),
  material("stone", "#6d6f71", { snow: 0.7 }),
  material("bark", "#3d332d", { snow: 0.8 }),
  material("wood", "#5b452f", { snow: 0.8 }),
  material("rope", "#7d6c4c"),
  material("copper", "#4f7f6d", { snow: 1.05 }),
  material("flat", "#07080a"),
  material("stone", "#4a4945", { snow: 1 }),
  // The Oratoire is lit from below at night, so its stone gives off a little light.
  material("granite", "#aeaca5", { glow: 0.13 }),
  material("granite", "#6f6d69", { glow: 0.05 }),
  material("stone", "#c8c3b7", { glow: 0.2 }),
  material("copper", "#4d7a6a", { glow: 0.1 }),
  material("flat", "#ffc77e", { glow: 0.6 }),
  material("copper", "#739a88", { glow: 0.14 }),
  material("copper", "#5e483e", { glow: 0.1 }),
  material("flat", "#c98a4a", { glow: 0.22 }),
  material("flat", "#23211f"),
  material("limestone", "#8f8d85"),
  material("limestone", "#6a6a66"),
  material("brass", "#4d5a49"),
  // Blocks of one wall never have quite the same colour.
  material("limestone", "#7b7a75"),
  material("limestone", "#80786c"),
  material("limestone", "#5f6064"),
  material("copper", "#4b5f58"),
  material("flat", "#1f2723"),
  material("flat", "#2b2623"),
  material("limestone", "#75605a"),
  material("bark", "#6b5d52"),
  material("stone", "#66635e"),
];
