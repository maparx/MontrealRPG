import type { PlayableFile } from "../app/street.ts";
import { seededRandom } from "../core/random.ts";
import { SPAN } from "../models/route-blocks.ts";
import type { Spot } from "../rules/obstacles.ts";
import type { StoryPlace } from "../rules/story.ts";
import { type Floor, carve } from "./carve.ts";
import { type World, onPath } from "./make-first-look.ts";

// The way under the city in plain shapes, from a rail tunnel to the stairs into the cemetery. Montreal only has the first
// tunnel. Distances are in metres and fall on the ground squares of 1.25 m. The camera looks towards the lowest x and y.

const SIZE = 144; // ground squares along each side
const BREAK: Spot = [107.5, 136.25]; // where the wall tears
const EXIT: Spot = [105, 8];

/** Where the hero goes, for tests. In Montreal it ends at the wall. */
export const UNDERGROUND_ROUTE: Readonly<Record<World, readonly Spot[]>> = {
  montreal: [[170, 172.5], [170, 165], [130, 165], [130, 140], [107.5, 140], [107.5, 137.6]],
  envers: [
    [107.5, 137.6], [107.5, 106], [62, 105], [55, 105], [55, 97], [52.5, 95], [52.5, 80], [37.5, 80], [37.5, 60], [41, 49], [52.5, 49], [55, 60.5], [65, 60.5],
    [68.75, 52], [68.75, 35], [95, 35], [95, 20], [105, 20], [105, 9],
  ],
};

// What there is to read, open and hear. The texts are in `content/text/chapter.*.json`.
const MONTREAL_STORY: StoryPlace = { finds: [{ id: "work-order", at: [168.4, 168.6] }, { id: "chalk", at: [129.5, 151] }] };
const ENVERS_STORY: StoryPlace = {
  finds: [{ id: "line-map", at: [97.5, 104.4] }, { id: "keys", at: [34.7, 48.7] }, { id: "niches", at: [78, 34.8] }, { id: "steps", at: [102.2, 16.2] }],
  gates: [{ id: "stairs-gate", at: [105, 15.1], turn: 0, needs: "keys" }],
  voices: [
    { id: "hello", at: [107.5, 105.5], reach: 4 }, { id: "passage", at: [55, 98], reach: 4 }, { id: "holes", at: [37.5, 60], reach: 4 },
    { id: "quiet", at: [68.75, 40], reach: 3 }, { id: "stairs", at: [105, 11.5], reach: 2 },
  ],
};

const tunnel: readonly Floor[] = [
  { points: [[170, 172.5, 0], [170, 165, 0]], half: 2.5, letter: "p" }, { points: [[170, 165, 0], [115, 165, 0]], half: 3.75, letter: "t" },
  { points: [[130, 165, 0], [130, 140, 0], [112.5, 140, 0]], half: 1.25, letter: "r" },
];
const cave: Floor = { points: [[107.5, 140, 0]], half: 3.75, letter: "r" };

const hall: Floor = { points: [[115, 105, 1], [65, 105, 1]], half: 5, letter: "p", high: 1 }, rails: Floor = { points: [[120, 95, 0], [62.5, 95, 0]], half: 5, letter: "t" };
const secondHall: Floor = { points: [[27.5, 55, -1], [67.5, 55, -1]], half: 7.5, letter: "p" };
const graves: readonly Floor[] = [
  { points: [[68.75, 47.5, -1], [68.75, 35, -2], [95, 35, -2], [95, 20, -2]], half: 1.25, letter: "f" }, { points: [[68.75, 35, -2], [30, 35, -2], [30, 20, -2], [105, 20, -2]], half: 1.25, letter: "f" },
  { points: [[50, 35, -2], [50, 28.75, -2]], half: 1.25, letter: "f" }, { points: [[50, 27.5, -2]], half: 2.5, letter: "f" }, { points: [[80, 20, -2], [80, 26.25, -2]], half: 1.25, letter: "f" },
  { points: [[105, 20, -2]], half: 5, letter: "f" },
];
const line: readonly Floor[] = [
  cave, { points: [[107.5, 140, 0], [107.5, 117.5, 0], [107.5, 110, 1]], half: 1.25, letter: "r" }, hall, rails,
  { points: [[60, 105, 1], [55, 105, 0], [55, 97.5, 0]], half: 2.5, letter: "t" }, { points: [[62.5, 95, 0], [35, 95, 0]], half: 3.75, letter: "t" },
  { points: [[52.5, 95, 0], [52.5, 80, 0], [37.5, 80, 0], [37.5, 62.5, -1]], half: 1.25, letter: "r" }, secondHall, ...graves,
  { points: [[105, 15, -2], [105, 10, 0.5]], half: 1.25, letter: "s" }, { points: [[105, 8.75, 0.5]], half: 1.25, letter: "f" },
];

/** Holes in the floor of the second station: corners of the ground that are missing, from the lowest to the highest x and y. */
const HOLES = [[46.25, 51.25, 48.75, 65], [58.75, 45, 61.25, 57.5]] as const;
const fall = (x: number, y: number) => (HOLES.some(([left, bottom, right, top]) => x >= left && x <= right && y >= bottom && y <= top) ? -5 : 0);

export function makeUnderground(world: World): PlayableFile {
  const isEnvers = world === "envers", floors = isEnvers ? line : [...tunnel, cave], random = seededRandom(1963);
  const ground = carve({ size: SIZE, floors, high: 3.4, low: 0.9, letter: "x", ...(isEnvers && { change: fall }) });
  const models: { model: string; at: [number, number]; turn?: number }[] = [];
  const add = (model: string, x: number, y: number, turn = 0) => models.push({ model, at: [x, y], turn: Math.round(turn * 1000) / 1000 });

  /** Walls stand where a floor ends on the far side, and leave a way open where another floor goes on. */
  const buildWall = (model: string, { points, half }: Floor) => points.slice(1).forEach(([x, y], i) => {
    const [fromX, fromY] = points[i]!, alongX = Math.abs(x - fromX) > Math.abs(y - fromY);
    const start = alongX ? Math.min(x, fromX) - half : Math.min(y, fromY) - half, end = alongX ? Math.max(x, fromX) + half : Math.max(y, fromY) + half;
    const edge = (alongX ? y : x) - half;
    for (let at = start; at + SPAN <= end + 0.01; at += SPAN) {
      const isOpen = Array.from({ length: 9 }, (_, j) => at + 0.3 + j * 0.55).some((along) => (alongX ? ground.isFloor(along, edge - 0.5) : ground.isFloor(edge - 0.5, along)));
      if (isOpen) continue;
      if (alongX) add(model, at, edge - 0.1);
      else add(model, edge - 0.1, at + SPAN, -Math.PI / 2);
    }
  });
  const buildTrack = (from: number, to: number, y: number) => {
    for (let x = from; x < to; x += SPAN) add("track", x, y);
  };

  if (!isEnvers) {
    tunnel.slice(0, 2).forEach((floor) => buildWall("tunnel-wall", floor));
    buildTrack(115, 170, 163.75);
    for (const x of [164, 150, 137, 122]) add("work-lamp", x, 167.8);
    add("work-lamp", 168.5, 173.5);
    add("rail-car", 111.25, 162.5);
    add("crate", 172, 166);
    add("barrel", 171.9, 171);
    add("bench", 166.9, 167.7);
    for (const [x, y] of [[131, 152], [119, 141], [110.4, 142.8]] as const) add("work-lamp", x, y);
    add("root-sprawl-1", 113, 139, 1);
  } else {
    for (const [floor, model] of [[rails, "station-wall"], [hall, "station-wall"], [secondHall, "station-wall"], [line[5]!, "tunnel-wall"], ...graves.slice(0, 3).map((it) => [it, "niche-wall"] as const)] as const) buildWall(model, floor);
    buildTrack(65, 120, 94);
    buildTrack(45, 65, 94);
    add("broken-track", 45, 94, Math.PI);
    for (let x = 62.5; x < 115; x += SPAN) add("platform-edge", x, 100.4);
    for (let x = 67.5; x < 115; x += 10) add("column", x, 107.5);
    add("rail-car", 80, 90);
    add("rail-car", 101.25, 91.25);
    // The tunnel has come down, so the way leads around it.
    for (const y of [91.8, 93.6, 95.4, 97.2, 98.3]) add("rubble", 43 + random() * 1.5, y, random() * 6);
    for (const [x, y] of [[108.5, 131], [110.5, 109], [89, 109], [68, 102], [53.5, 98], [53.4, 87], [36.6, 81], [38.5, 68], [33, 48.5], [53.5, 54.5], [66.5, 61.5], [66.6, 49]] as const) add("work-lamp", x, y);
    for (const [x, y] of [[100, 109], [78, 109], [45, 81], [42, 62]] as const) add("dark-lamp", x, y);
    for (const [x, y] of [[69.6, 42], [69.5, 34.2], [84, 35.9], [94.2, 27], [60, 35.9], [50.8, 30], [48, 26], [52, 26], [40, 35.9], [30.8, 27], [40, 20.9], [60, 20.9], [72, 20.9], [80, 27], [90, 20.9], [101, 24], [109, 24], [109, 16]] as const) add("low-candles", x, y);
    for (const [x, y] of [[72, 103], [92, 102.5], [62, 50]] as const) add("bench", x, y);
    for (const [x, y] of [[107, 124], [56, 92.5], [36.9, 72], [68, 46], [88, 34.5]] as const) add(`root-sprawl-${1 + models.length % 2}`, x, y, random() * 6);
    add("rubble", 29, 60);
    add("rubble", 104.5, 141.5);
    add("stone-stairs", 105, 15, Math.PI);
    add("street-lamp", 106.9, 11);
  }
  // Things to read hang on walls or stand at the edge of the floor.
  if (!isEnvers) {
    add("wall-note", 167.75, 168.6, -Math.PI / 2);
    add("written-slab", 128.8, 151, -Math.PI / 2);
  } else {
    add("line-map", 97.5, 103.5);
    add("key-ring", 34.7, 47.85);
    add("written-slab", 102.2, 15.3);
    add("low-candles", 78, 34.3);
    for (const [x, y] of [[110.5, 103.4], [57.2, 99.5], [39.6, 61.9], [66.9, 45.5], [101.2, 20]] as const) add("loudspeaker", x, y);
  }
  // Roots come through the wall. On the other side they have torn it open.
  for (const x of [105, 110]) add("root-hedge-1", x, BREAK[1] + 0.3, 0);
  if (!isEnvers) add("root-hedge-2", BREAK[0], BREAK[1] + 0.1, 0);
  add("root-sprawl-2", BREAK[0], BREAK[1] + 2.4, 2);

  const spot = { at: [BREAK[0], BREAK[1] + 1.5], door: BREAK } as const;
  return {
    ground: {
      legend: { x: "dark-rock", r: "rock", t: "ballast", p: "platform", f: isEnvers ? "ash-path" : "cemetery-path", s: "steps" }, outside: "dark-rock",
      rows: ground.rows, heights: ground.heights,
    },
    models, scatter: { seed: 3, wildSurfaces: [], rules: [] }, season: "autumn", look: isEnvers ? "underground-envers" : "underground",
    story: isEnvers ? ENVERS_STORY : MONTREAL_STORY,
    hero: { figure: "civilian", at: isEnvers ? spot.at : [170, 172.5], turn: -Math.PI / 2 }, movement: "dodge",
    // The wall closes behind the hero, so the spot takes nobody back.
    crossing: isEnvers ? { ...spot, reach: 0, to: "underground" } : { ...spot, reach: 1, to: "underground-envers" },
    ...(isEnvers && { ways: [{ at: EXIT, reach: 1.2, to: "first-look-envers", arrive: onPath(3), turn: -Math.PI * 0.75 }] }),
  };
}
