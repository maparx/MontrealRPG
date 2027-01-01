import { MATERIAL_KINDS } from "../core/materials.ts";
import { PART_SHAPES } from "../core/model-pack.ts";
import { CELL, UNITS_PER_METRE } from "../core/units.ts";
import { Program } from "./gl.ts";
import { LAMP_ROWS } from "./lamp-field.ts";
import { LAMPS_PER_CELL, LIST_COLUMNS, LIST_ROWS } from "./lamp-lists.ts";
import type { Detail } from "./look.ts";
import common from "./shaders/common.glsl?raw";
import contactBlur from "./shaders/contact-blur.frag.glsl?raw";
import contact from "./shaders/contact.frag.glsl?raw";
import fullscreen from "./shaders/fullscreen.vert.glsl?raw";
import fireFragment from "./shaders/fire.frag.glsl?raw";
import fireVertex from "./shaders/fire.vert.glsl?raw";
import footprintsFragment from "./shaders/footprints.frag.glsl?raw";
import footprintsVertex from "./shaders/footprints.vert.glsl?raw";
import figuresFragment from "./shaders/figures.frag.glsl?raw";
import figuresVertex from "./shaders/figures.vert.glsl?raw";
import glowDown from "./shaders/glow-down.frag.glsl?raw";
import glowUp from "./shaders/glow-up.frag.glsl?raw";
import grade from "./shaders/grade.frag.glsl?raw";
import groundPaint from "./shaders/ground-paint.frag.glsl?raw";
import groundFragment from "./shaders/ground.frag.glsl?raw";
import groundVertex from "./shaders/ground.vert.glsl?raw";
import haloFragment from "./shaders/halo.frag.glsl?raw";
import haloVertex from "./shaders/halo.vert.glsl?raw";
import hitSparks from "./shaders/hit-sparks.vert.glsl?raw";
import land from "./shaders/land.glsl?raw";
import glass from "./shaders/glass.frag.glsl?raw";
import lighting from "./shaders/lighting.glsl?raw";
import light from "./shaders/light.frag.glsl?raw";
import litter from "./shaders/litter.frag.glsl?raw";
import noise from "./shaders/noise.frag.glsl?raw";
import openDepth from "./shaders/open-depth.frag.glsl?raw";
import opening from "./shaders/opening.glsl?raw";
import partsVertex from "./shaders/parts.vert.glsl?raw";
import piecesVertex from "./shaders/pieces.vert.glsl?raw";
import rock from "./shaders/rock.glsl?raw";
import seeThrough from "./shaders/see-through.glsl?raw";
import shadow from "./shaders/shadow.frag.glsl?raw";
import crossing from "./shaders/crossing.frag.glsl?raw";
import smoothEdges from "./shaders/smooth-edges.frag.glsl?raw";
import snowfallFragment from "./shaders/snowfall.frag.glsl?raw";
import snowfallVertex from "./shaders/snowfall.vert.glsl?raw";
import surface from "./shaders/surface.frag.glsl?raw";
import seam from "./shaders/seam.frag.glsl?raw";
import turned from "./shaders/turned.glsl?raw";
import waterFragment from "./shaders/water.frag.glsl?raw";
import waterVertex from "./shaders/water.vert.glsl?raw";

/** The ground patterns that `ground-paint.frag.glsl` can draw. Data picks them by name. */
export const GROUND_PATTERNS = [
  "soil", "cobble", "flagstone", "planks", "broken-ice", "clear-ice", "rock", "gravel", "sunken", "turf",
] as const;
export const MAX_SURFACES = 16;
export const HARD_EDGE = 1, PAVEMENT = 2;
/** What `fire.vert.glsl` draws, in the order that it has to be drawn, and how many each fire has. */
export const FIRE_KINDS = [["smoke", 9], ["spark", 14], ["flame", 5]] as const;
/** The most hits that can throw sparks at once, how many each throws, and for how many seconds. */
export const MAX_HITS = 24, SPARKS_PER_HIT = 26, HIT_LASTS = 0.5;
/** The most lamps that can be drained at once. */
export const MAX_DRAINED = 8;
/** Metres from the middle to the edge of the opening in a house that hides the hero. */
const OPENING_SIZE = 2.2;
/** Sculpted pieces use the number after the last simple shape. */
export const PIECE_SHAPE = PART_SHAPES.length;

export type Programs = ReturnType<typeof createPrograms>;

export function createPrograms(gl: WebGL2RenderingContext, detail: Detail, paletteSize: number) {
  const name = (text: string) => text.toUpperCase().replaceAll("-", "_");
  const float = (value: number) => (Number.isInteger(value) ? `${value}.0` : `${value}`);
  const constants: Record<string, string | number> = {
    UNITS_PER_METRE: float(UNITS_PER_METRE),
    CELL: float(CELL),
    MAX_GLOW: "12.0",
    IS_SNOW: "0.34",
    ROCK_CUTS: 9,
    PALETTE_SIZE: paletteSize,
    OPENING_SIZE: float(OPENING_SIZE),
    MAX_SURFACES, MAX_DRAINED, MAX_HITS, SPARKS_PER_HIT,
    HIT_LASTS: float(HIT_LASTS),
    F_HARD_EDGE: HARD_EDGE,
    F_PAVEMENT: PAVEMENT,
    LIST_COLUMNS, LIST_ROWS, LAMPS_PER_CELL,
    ...Object.fromEntries(Object.entries(LAMP_ROWS).map(([row, i]) => [`L_${row.toUpperCase()}`, i])),
    SHADOW_SAMPLES: detail.shadowSamples,
    SHADOW_STEPS: detail.shadowSteps,
    PIECE: PIECE_SHAPE,
    ...Object.fromEntries(PART_SHAPES.map((shape, i) => [name(shape), i])),
    ...Object.fromEntries(FIRE_KINDS.map(([kind], i) => [name(kind), i])),
    ...Object.fromEntries(MATERIAL_KINDS.map((kind, i) => [`M_${name(kind)}`, i])),
    ...Object.fromEntries(GROUND_PATTERNS.map((pattern, i) => [`G_${name(pattern)}`, i])),
  };
  const head = [
    "#version 300 es",
    "precision highp float;",
    "precision highp int;",
    "precision highp sampler2D;",
    "precision highp sampler2DShadow;",
    ...Object.entries(constants).map(([key, value]) => `#define ${key} ${value}`),
    "",
  ].join("\n");
  const program = (vertex: string, ...fragment: string[]) =>
    new Program(gl, head + vertex, head + fragment.join("\n"));
  const landParts = `${rock}\n${land}\n${partsVertex}`, landPieces = `${land}\n${piecesVertex}`;
  return {
    noise: program(fullscreen, noise),
    litter: program(fullscreen, common, litter),
    parts: program(landParts, common, rock, surface),
    partDepth: program(landParts, shadow),
    pieces: program(landPieces, common, rock, surface),
    // Graphics cards draw shaders that can skip pixels more slowly, so these are used only when needed.
    openParts: program(landParts, "#define OPENING", common, rock, turned, opening, surface),
    openPieces: program(landPieces, "#define OPENING", common, rock, turned, opening, surface),
    openPartDepth: program(landParts, common, turned, opening, openDepth),
    openPieceDepth: program(landPieces, common, turned, opening, openDepth),
    pieceDepth: program(landPieces, shadow),
    figures: program(figuresVertex, common, figuresFragment),
    figureShadows: program(figuresVertex, shadow),
    footprints: program(footprintsVertex, common, footprintsFragment),
    groundPaint: program(fullscreen, common, groundPaint),
    ground: program(`${land}\n${groundVertex}`, common, groundFragment),
    turnedGround: program(`${land}\n${groundVertex}`, "#define TURNED", common, turned, groundFragment),
    contact: program(fullscreen, contact),
    contactBlur: program(fullscreen, contactBlur),
    light: program(fullscreen, common, lighting, land, light),
    turnedLight: program(fullscreen, "#define TURNED", common, lighting, land, turned, light),
    water: program(waterVertex, common, lighting, seeThrough, waterFragment),
    glass: program(landParts, common, lighting, seeThrough, turned, glass),
    halo: program(haloVertex, haloFragment),
    fire: program(fireVertex, common, fireFragment),
    hitSparks: program(hitSparks, common, fireFragment),
    snowfall: program(snowfallVertex, snowfallFragment),
    glowDown: program(fullscreen, glowDown),
    glowUp: program(fullscreen, glowUp),
    grade: program(fullscreen, common, grade),
    turnedGrade: program(fullscreen, "#define TURNED", common, turned, grade),
    seam: program(fullscreen, common, turned, seam),
    crossing: program(fullscreen, crossing),
    smoothEdges: program(fullscreen, smoothEdges),
  };
}
