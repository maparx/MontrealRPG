import type { PlayableFile } from "../app/street.ts";
import { seededRandom } from "../core/random.ts";
import { CELL } from "../core/units.ts";
import { SPAN } from "../models/route-blocks.ts";
import type { Gap } from "../rules/explorer.ts";
import type { Spot } from "../rules/obstacles.ts";
import type { StoryPlace } from "../rules/story.ts";
import { type Floor, carve } from "./carve.ts";
import { type World, onSidePath } from "./make-first-look.ts";
import { MOUNTAIN_FOOT } from "./mountain-foot.ts";

// The mountain in plain shapes: a clearing at its foot, a road in bends, a terrace with a view, a trail, and the summit with its
// cross. Distances are in metres and fall on the ground squares of 1.25 m. The camera looks towards the lowest x and y.

const SIZE = 144; // ground squares along each side
const BACK: Spot = [161.25, 165]; // to the cemetery
const TERRACE: Spot = [47.5, 100], CROSS: Spot = [80, 22.5];
/** Where the road of L'Envers has fallen away: wider than any dash. And where only a dash or the other side leads over. */
const FALLEN = { from: 121.25, to: 125 }, SPLIT = { at: 86.25, wide: 5 };
const ROOTS = 125, SLIDE = 62.5; // metres along y on the road, and along x on the trail: what closes the way in L'Envers
const FAR_CROSS: Spot = [110, 86]; // Montreal shows a small one on the slope, because the summit is too far away to be drawn from the foot
const CLOSED = 133; // metres along y: roots that close the road of Montreal

/** Where the hero goes in L'Envers, for tests. */
export const MOUNTAIN_ROUTE: readonly Spot[] = [
  MOUNTAIN_FOOT.arrive, [155, 145], [155, 125], [126.9, 125], [117.5, 125], [105, 125], [105, 145], [89.5, 145], [83, 145], [65, 145], [65, 128.5], [65, 120], [65, 100],
  [50, 100], [45, 92], [45, 65], [58, 65], [67, 65], [80, 65], [80, 40], [80, 32],
];
/** The spots of the route that the hero only reaches by turning the ground. */
export const MOUNTAIN_TURNS: readonly Spot[] = [4, 11, 17].map((i) => MOUNTAIN_ROUTE[i]!);

const floors: readonly Floor[] = [
  { points: [[155, 155, 0]], half: 10, letter: "p", high: 1.2 },
  { points: [[155, 155, 0], [155, 145, 0], [155, 125, 2]], half: 3.75, letter: "r" }, { points: [[155, 125, 2], [105, 125, 7]], half: 3.75, letter: "r" },
  { points: [[105, 125, 7], [105, 145, 9]], half: 3.75, letter: "r" }, { points: [[105, 145, 9], [65, 145, 13]], half: 3.75, letter: "r" },
  { points: [[65, 145, 13], [65, 100, 18]], half: 3.75, letter: "r" }, { points: [[65, 100, 18], [55, 100, 18]], half: 3.75, letter: "r" },
  { points: [[47.5, 100, 18]], half: 8.75, letter: "p", high: -6 },
  { points: [[45, 91.25, 18], [45, 65, 21]], half: 2.5, letter: "t", high: -6 }, { points: [[45, 65, 21], [80, 65, 24.5]], half: 2.5, letter: "t" },
  { points: [[80, 65, 24.5], [80, 40, 28]], half: 2.5, letter: "t" }, { points: [[80, 27.5, 28]], half: 15, letter: "p", high: 1.2 },
];

export function makeMountain(world: World): PlayableFile {
  const isEnvers = world === "envers", random = seededRandom(1924);
  const isBroken = (x: number, y: number) => (Math.abs(y - 125) < 12 && x >= FALLEN.from && x <= FALLEN.to) || (Math.abs(y - 145) < 9 && Math.abs(x - SPLIT.at) < 2);
  const ground = carve({ size: SIZE, floors, high: 2.2, low: -1.4, isHill: true, letter: "w", ...(isEnvers && { change: (x, y) => (isBroken(x, y) ? -6 : 0) }) });
  const models: { model: string; at: [number, number]; turn?: number }[] = [];
  const add = (model: string, x: number, y: number, turn = 0) =>
    models.push({ model, at: [Math.round(x * 100) / 100, Math.round(y * 100) / 100], turn: Math.round(turn * 1000) / 1000 });

  // The wood. Trees stay farther away on the side of the camera, where they would hide the road.
  const trees: Spot[] = [], grown = seededRandom(7);
  for (let i = 0; i < 5000 && trees.length < 420; i++) {
    const x = 2 + grown() * (SIZE * CELL - 4), y = 2 + grown() * (SIZE * CELL - 4), turn = grown() * 6, inLeaf = grown() < 0.35;
    const isInFront = ground.away(x - 5, y - 5) < 1 || ground.away(x - 9, y - 9) < 1, isView = (x < 42 && y < 130) || (x > FAR_CROSS[0] - 4 && Math.abs(x - y - 10 - (FAR_CROSS[0] - FAR_CROSS[1] - 10) * ((155 - x) / 40)) < 9);
    if (isView || ground.away(x, y) < (isInFront ? 7 : 2.2) || trees.some((other) => Math.hypot(other[0] - x, other[1] - y) < 3)) continue;
    trees.push([x, y]);
    add(inLeaf && !isEnvers ? "tree" : "bare-tree", x, y, turn);
  }

  // The view from the terrace: a city in the valley.
  for (let row = 0; row < 5; row++) for (let i = -6; i < 7; i++) {
    const far = 52 + row * 11, aside = i * 14 + (row % 2) * 6;
    const x = TERRACE[0] - (far + aside) * Math.SQRT1_2, y = TERRACE[1] - (far - aside) * Math.SQRT1_2, model = `far-houses-${1 + Math.floor(random() * 3)}`;
    if (ground.heightAt(x, y) < 15) add(model, x, y, -Math.PI / 4); // not up on the slope
  }
  for (let y = 91.25; y < 108; y += SPAN) add("parapet", 39.1, y, Math.PI / 2);

  if (isEnvers) add("cross-tower", ...CROSS, -Math.PI / 4);
  const lamps: readonly Spot[] = [[151, 140], [133, 128], [101.5, 128], [91, 148], [68.5, 132], [69, 97], [54.5, 93.5], [48, 79], [55, 62.3], [77, 50], [70, 37], [91, 37]];
  for (const at of lamps) add(isEnvers ? "street-lamp" : "dead-lamp", ...at);
  const closeRoad = (at: number) => {
    for (const x of [-4.4, -2.8, -1.2, 0.4, 2, 3.6, 5]) add(`root-hedge-${1 + Math.floor(random() * 3)}`, x, at + (random() - 0.5) * 0.4);
  };
  const moved = (centre: number, place: () => void) => {
    const first = models.length;
    place();
    for (const it of models.slice(first)) it.at[0] = Math.round((it.at[0] + centre) * 100) / 100;
  };
  if (isEnvers) {
    // A refuge of things that people lost.
    add("shed", 146.25, 146.25);
    add("rail-car", 146.25, 161.25);
    add("glass-pavilion", 163, 150);
    for (const [x, y] of [[151.5, 147], [152.3, 148], [147.3, 159.5], [163.5, 163]] as const) add("crate", x, y, random());
    for (const [x, y] of [[150.5, 158.8], [161, 147]] as const) add("barrel", x, y);
    for (const [x, y] of [[153, 151.5], [157.5, 156]] as const) add("bench", x, y, random() * 6);
    add("fire-basket", 155.5, 153.5);
    moved(65, () => closeRoad(ROOTS));
    for (const y of [62.6, 64, 65.6, 67.2]) add("rubble", SLIDE + random() * 0.6, y, random() * 6);
    for (const [x, y] of [[157, 134], [143, 122.6], [112, 127], [107, 137], [67, 112], [43.6, 84], [78.6, 57]] as const) add(`root-sprawl-${1 + (models.length % 2)}`, x, y, random() * 6);
    for (const x of [SPLIT.at - 2.95, SPLIT.at + 2.95]) add("landing", x, 145);
  } else {
    add("far-cross", ...FAR_CROSS, -Math.PI / 4);
    moved(155, () => closeRoad(CLOSED));
    for (const [x, y] of [[153, 137], [157, 141], [156, 148]] as const) add("root-sprawl-1", x, y, random() * 6);
  }

  if (isEnvers) {
    add("open-register", 158.3, 152.4);
    add("coin-telescope", 40.7, 100);
    add("red-thread", CROSS[0], CROSS[1] + 3.1);
    for (const [x, y] of [[152, 156.8], [42.5, 104], [88, 32]] as const) add("loudspeaker", x, y);
  } else add("road-sign", 153.2, 135.4);
  const story: StoryPlace = isEnvers ? {
    finds: [{ id: "register", at: [158.3, 153.3] }, { id: "viewer", at: [41.5, 100] }, { id: "thread", at: [CROSS[0] + 0.3, CROSS[1] + 4.2] }],
    voices: [{ id: "refuge", at: [155, 156], reach: 5 }, { id: "view", at: TERRACE, reach: 6 }, { id: "summit", at: [CROSS[0], CROSS[1] + 6], reach: 4 }],
  } : { finds: [{ id: "road-closed", at: [153.2, 136.2] }] };

  const gaps: readonly Gap[] = [{ sides: [[SPLIT.at + 2.95, 145], [SPLIT.at - 2.95, 145]], wide: SPLIT.wide, long: 6 }];
  const spot = { at: [50, 105], door: [50, 105], reach: 0 } as const; // closed until the end of the chapter
  const soil = isEnvers ? "dead-soil" : "fallen-leaves";
  return {
    ground: {
      legend: { w: soil, r: isEnvers ? "ash-path" : "cemetery-path", p: "gravel", t: "rock" }, outside: soil, rows: ground.rows, heights: ground.heights,
    },
    models, scatter: { seed: 5, wildSurfaces: [], rules: [] }, season: "autumn", look: isEnvers ? "envers" : "november-dusk",
    hero: { figure: "civilian", at: MOUNTAIN_FOOT.arrive, turn: MOUNTAIN_FOOT.turn }, movement: isEnvers ? "dash" : "dodge",
    crossing: { ...spot, to: isEnvers ? "mountain" : "mountain-envers" },
    ...(isEnvers && { turning: { hint: [FALLEN.to, 125] as const }, gaps }),
    story,
    ways: [{ at: BACK, reach: 1.2, to: isEnvers ? "first-look-envers" : "first-look", arrive: onSidePath(9), turn: Math.PI * 0.75 }],
    overlooks: [
      { at: [42, 98], reach: 12, pitch: 0.17, distance: 13 },
      ...(isEnvers ? [] : [{ at: [155, 145] as const, reach: 9, pitch: -0.09, distance: 13, lift: 2.2 }]),
    ],
  };
}
