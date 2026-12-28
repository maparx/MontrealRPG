import { type Material, material } from "../core/materials.ts";
import type { Vec3 } from "../core/matrix.ts";
import type { MeshData, Model, ModelLight, Part, Piece } from "../core/model-pack.ts";
import { clamp, smoothstep } from "../core/numbers.ts";
import { type Random, pick, seededRandom } from "../core/random.ts";
import { BAY } from "../core/units.ts";
import { layeredNoise, noise } from "./noise.ts";
import { COPPER, SLATE, SNOW } from "./palette.ts";
import type { Season } from "./season.ts";
import { ball, blade, box, rod, rods } from "./parts.ts";

export interface HouseRecipe {
  /** Bays along x and y. One bay covers one ground square. */
  readonly bays: readonly [number, number];
  readonly storeys: number;
  /** Decides the colours, windows, doors, shop, stairs and roof. */
  readonly seed: number;
}

export interface House {
  readonly model: Model;
  readonly roof: { readonly fine: MeshData; readonly rough: MeshData };
}

const STOREY = 51;
const PLINTH = 13;
const BRICK = ["#6a4034", "#5a3c36", "#744a38"].map((hex) => material("brick", hex, { snow: 0.5 }));
const STONE = ["#6d6f73", "#77716a", "#646b72", "#7a6c62"].map((hex) => material("ashlar", hex, { snow: 0.5 }));
const PLINTH_STONE = material("ashlar", "#5a5c60", { snow: 0.4 });
const LEDGE = material("stone", "#777a7d", { snow: 1.2 });
const DRAINPIPE = material("iron", "#3b4048");
const STAIR_IRON = material("iron", "#2c3038");
const FROZEN_SPILL = material("ice", "#5f7880");
const SETTLED_SNOW = material("snow", "#9ca2a5");
const BRASS = material("brass", "#8d6a2a");
const LEATHER = material("leather", "#5a3a24");
const WALL_TINTS: readonly Vec3[] = [[0.2, 0.205, 0.21], [0.24, 0.225, 0.2], [0.17, 0.18, 0.19]];
const PAINTS: readonly Vec3[] = [
  [0.035, 0.06, 0.052], [0.11, 0.035, 0.028], [0.035, 0.045, 0.06], [0.085, 0.075, 0.05], [0.02, 0.022, 0.025],
];
/** Where a point lies on one side of the house: along the wall, out from it, and up. */
type OnWall = (along: number, out: number, up: number) => Vec3;
type AddPiece = (mesh: string, at: Vec3, turn: number, options?: Partial<Piece>) => void;

/** Lays out a house with one corner at the origin. The street runs past its +x and +y sides. */
export function buildHouse(name: string, { bays, storeys, seed }: HouseRecipe, season: Season = "winter"): House {
  const [wide, deep] = bays;
  const random = seededRandom(seed * 977 + 3);
  const width = wide * BAY, depth = deep * BAY, height = PLINTH + storeys * STOREY;
  const wallMaterial: Material = random() < 0.34 ? pick(random, BRICK) : pick(random, STONE);
  const wall = pick(random, WALL_TINTS), paint = pick(random, PAINTS);
  const parts: Part[] = [
    box([width / 2, depth / 2, 0], [width, depth, height], wallMaterial),
    box([width / 2, depth / 2, 0], [width + 2.4, depth + 2.4, PLINTH], PLINTH_STONE),
  ];
  const pieces: Piece[] = [];
  const lights: ModelLight[] = [];
  const add: AddPiece = (mesh, at, turn, options = {}) => {
    const pieceSeed = Math.floor(random() * 90);
    const flat = /^(window|door|shopfront|cornice-corner|corner-stones|snowbank)/.test(mesh);
    pieces.push({ mesh, at, turn, scale: 1, wall, paint, seed: pieceSeed, lit: false, shadow: !flat, ...options });
  };

  const windowStyle = Math.floor(random() * 3);
  for (const isSide of [false, true]) {
    const count = isSide ? deep : wide;
    const turn = isSide ? -Math.PI / 2 : 0;
    const onWall: OnWall = (along, out, up) =>
      isSide ? [width + out, count * BAY - along, up] : [along, depth + out, up];
    const door = isSide ? -1 : Math.floor(random() * count);
    const shop = !isSide && random() < 0.5 ? (door + 1 + Math.floor(random() * (count - 1))) % count : -1;

    for (let bay = 0; bay < count; bay++) {
      const along = (bay + 0.5) * BAY;
      add("cornice", onWall(along, 0, height - 5), turn);
      for (let storey = 0; storey < storeys; storey++) {
        const floor = PLINTH + storey * STOREY;
        if (storey === 0 && bay === door) {
          add("door", onWall(along, 0, 0), turn, { lit: random() < 0.5 });
          continue;
        }
        if (storey === 0 && bay === shop) {
          add("shopfront", onWall(along, 0, 1), turn, { lit: random() < 0.4 });
          continue;
        }
        if (random() < 0.05) continue;
        const lit = random() < 0.13;
        const hooded = storey === storeys - 1 ? windowStyle !== 1 : windowStyle === 2;
        const window = random() < 0.14 ? "window-arched" : hooded ? "window-hooded" : "window-shuttered";
        add(window, onWall(along, 0, floor + 8.4), turn, { lit });
        if (lit) lights.push({ kind: "window", at: onWall(along, 0.4 * BAY, floor + 24) });
      }
    }
    for (let storey = 1; storey < storeys; storey++) {
      const middle = onWall((count * BAY) / 2, 0.8, PLINTH + storey * STOREY - 3.6);
      parts.push(box(middle, isSide ? [3.4, count * BAY + 2, 3.4] : [count * BAY + 2, 3.4, 3.4], LEDGE));
    }
    parts.push(...drainpipe(onWall, height));
    if (!isSide && count >= 4 && random() < 0.7) {
      const start = (door < count / 2 ? count - 3 : 0) * BAY + 6;
      parts.push(...outsideStair(onWall, start, random));
    }
    if (shop >= 0) parts.push(...tradeSign(onWall, (shop + 0.5) * BAY + 18, random));

    for (let i = 0; i < count * 0.8; i++) {
      const at = onWall((random() * (count - 0.6) + 0.3) * BAY, 8, 0);
      if (door >= 0 && Math.abs(at[0] - (door + 0.5) * BAY) < 40) continue;
      add(random() < 0.5 ? "snowbank-long" : "snowbank-short", [at[0], at[1], -2],
        turn + (random() < 0.5 ? Math.PI : 0), { scale: 0.7 + random() * 0.45 });
    }
  }

  for (let z = PLINTH; z < height - 20 && z + STOREY <= height + 2; z += STOREY) {
    add("corner-stones", [width, depth, z], 0);
    add("corner-stones", [0, depth, z], Math.PI / 2);
    add("corner-stones", [width, 0, z], -Math.PI / 2);
  }
  add("cornice-corner", [width, depth, height - 5], 0);

  const copperRoof = random() < 0.36;
  for (let i = 0; i < Math.floor((wide - 0.6) / 2); i++) {
    const x = (1 + i * 2 + (wide % 2 ? 0.5 : 0)) * BAY;
    add("dormer", [x, depth - 4, height + 7], 0, { lit: random() < 0.2 });
  }
  for (let i = 0; i < Math.floor((deep - 1) / 2); i++) {
    add("dormer", [width - 4, (1.5 + i * 2) * BAY, height + 7], -Math.PI / 2, { lit: random() < 0.2 });
  }
  for (let i = 0; i < (wide > 5 ? 2 : 1); i++) {
    add("chimney", [width * (0.22 + i * 0.5), depth * 0.36, height + 40], 0);
  }
  pieces.push({
    mesh: roofName(name), at: [0, 0, 0], turn: 0, scale: 1, wall, paint, seed: 0, lit: false, shadow: true,
  });

  const roof = (step: number) => buildRoof(width, depth, height, seed, copperRoof ? COPPER : SLATE, step, season);
  return { model: { parts, pieces, lights, footprint: bays }, roof: { fine: roof(5), rough: roof(10) } };
}

export function roofName(house: string): string {
  return `roof-of-${house}`;
}

function drainpipe(onWall: OnWall, height: number): Part[] {
  const [x, y] = onWall(3, 3.4, 0);
  const parts = [rod([x, y, 0], [x, y, height - 8], 1.7, 1.7, DRAINPIPE)];
  for (let z = 14; z < height - 10; z += 38) parts.push(rod([x, y, z], [x, y, z + 2], 2.5, 2.5, DRAINPIPE));
  parts.push(rod([x, y, 6], onWall(6, 7, 2), 1.8, 1.6, DRAINPIPE), ball(onWall(7, 9, 0.5), [7, 6, 2.6], FROZEN_SPILL));
  return parts;
}

/** The outside stair, a Montreal habit. It climbs along the wall to a landing on the first floor. */
function outsideStair(onWall: OnWall, start: number, random: Random): Part[] {
  const steps = 14, tread = 6.3, depth = 17, rise = STOREY / steps + 0.35;
  const end = start + steps * tread, top = 2 + steps * rise;
  const parts: Part[] = [];
  for (let step = 0; step < steps; step++) {
    const [x, y, z] = onWall(start + step * tread, 2 + depth / 2, 2 + step * rise);
    parts.push(
      box([x, y, z], [tread + 1, depth, 1], STAIR_IRON),
      ball([x, y - 0.6, z + 1.4], [tread * 0.46, depth * 0.42, 1.5], SETTLED_SNOW),
    );
  }
  const landing = onWall(end + 13, 2 + depth / 2, top);
  parts.push(
    box(landing, [30, depth + 2, 1.6], STAIR_IRON),
    ball([landing[0], landing[1] - 1, landing[2] + 1.8], [13, depth * 0.42, 2], SETTLED_SNOW),
  );
  const front = 2 + depth;
  for (const out of [2.4, front]) {
    parts.push(
      rod(onWall(start - 3, out, 1), onWall(end, out, top + 0.6), 1.3, 1.3, STAIR_IRON),
      ...rods(
        [onWall(start - 9, out, 17), onWall(start - 4, out, 19), onWall(start, out, 22), onWall(end, out, top + 19)],
        [1, 1, 1, 1],
        STAIR_IRON,
      ),
      ball(onWall(start - 9, out, 17), 1.9, STAIR_IRON),
    );
    for (let step = 0; step <= steps; step++) {
      const along = start + step * tread, up = 2 + step * rise;
      parts.push(rod(onWall(along, out, up), onWall(along, out, up + 19), 0.5, 0.5, STAIR_IRON));
    }
  }
  for (let post = 0; post <= 6; post++) {
    const along = end + post * 4.6;
    parts.push(rod(onWall(along, front, top), onWall(along, front, top + 19), 0.5, 0.5, STAIR_IRON));
  }
  parts.push(
    rod(onWall(end, front, top + 19), onWall(end + 28, front, top + 19), 1, 1, STAIR_IRON),
    rod(onWall(end + 28, front, top + 19), onWall(end + 28, 2, top + 19), 1, 1, STAIR_IRON),
    rod(onWall(end + 27, front - 1, 0), onWall(end + 27, front - 1, top), 1.3, 1.3, STAIR_IRON),
  );
  for (let i = 0; i < 7; i++) {
    const along = end + 2 + random() * 26;
    parts.push(rod(onWall(along, front + 0.6, top), onWall(along, front + 0.6, top - 5 - random() * 12), 1, 0.2, FROZEN_SPILL));
  }
  return parts;
}

/** A shop sign on a bracket. It shows a fish, a boot or a pot instead of words, so it needs no translation. */
function tradeSign(onWall: OnWall, along: number, random: Random): Part[] {
  const up = 62;
  const at = (out: number, down: number) => onWall(along, out, up - down);
  const parts = [
    rod(at(0, 0), at(19, 0), 0.9, 0.8, STAIR_IRON),
    ...rods([at(0, 9), at(7, 7), at(14, 1)], [0.7, 0.7, 0.6], STAIR_IRON),
    rod(at(8, 0), at(8, 4), 0.4, 0.4, STAIR_IRON),
    rod(at(18, 0), at(18, 4), 0.4, 0.4, STAIR_IRON),
  ];
  const kind = pick(random, ["fish", "boot", "pot"] as const);
  if (kind === "fish") {
    parts.push(ball(at(13, 8), [1.2, 6.4, 3], BRASS), blade([at(6, 8), at(6, 8), at(2, 11), at(2, 5)], BRASS, 0));
  } else if (kind === "boot") {
    parts.push(rod(at(11, 5), at(11, 13), 2.2, 2, LEATHER), rod(at(11, 13), at(17, 13.6), 2, 1.5, LEATHER));
  } else {
    parts.push(ball(at(13, 9), [3.4, 5, 3.6], BRASS), rod(at(13, 5), at(13, 3), 2, 1.4, BRASS));
  }
  return parts;
}

/** One surface: slates or copper on the slope, with a thick rounded blanket of snow on top. */
function buildRoof(
  width: number, depth: number, height: number, seed: number, cover: number, step: number, season: Season,
): MeshData {
  const columns = Math.ceil((width + 14) / step), rows = Math.ceil((depth + 14) / step);
  const inset = (x: number, y: number) => Math.min(width + 6 - x, depth + 6 - y, x + 5, y + 5);
  const surface = (x: number, y: number) => {
    const edge = inset(x, y);
    const slope = clamp(edge / 27, 0, 1) ** 0.82 * 44;
    const large = noise(x * 0.035 + seed * 7, y * 0.035, 2), small = noise(x * 0.12, y * 0.12 + seed, 5);
    const lip = smoothstep(14, 27, edge) * (1 - smoothstep(30, 46, edge)) * 4.4;
    return height + slope + smoothstep(22, 33, edge) * (3 + large * 9 + small * 2.4) + lip * (0.5 + small);
  };
  const positions: number[] = [], normals: number[] = [], materials: number[] = [], indices: number[] = [];
  for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
    const x = -6 + column * step, y = -6 + row * step;
    const dx = (surface(x + 2, y) - surface(x - 2, y)) / 4, dy = (surface(x, y + 2) - surface(x, y - 2)) / 4;
    const length = Math.hypot(dx, dy, 1);
    positions.push(x, y, surface(x, y));
    normals.push((-dx / length) * 127, (-dy / length) * 127, 127 / length);
    const snowLine = inset(x, y) + (layeredNoise(x * 0.06, y * 0.06, seed) - 0.5) * 30;
    materials.push(season === "winter" && snowLine > 25 ? SNOW : cover);
    if (row === rows || column === columns) continue;
    const a = row * (columns + 1) + column, b = a + columns + 1;
    indices.push(a, a + 1, b, a + 1, b + 1, b);
  }
  return {
    positions: new Float32Array(positions),
    normals: new Int8Array(normals),
    materials: new Uint8Array(materials),
    shade: new Uint8Array(materials.length).fill(235),
    indices: new Uint32Array(indices),
  };
}
