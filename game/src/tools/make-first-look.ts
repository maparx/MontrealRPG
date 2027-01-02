import type { PlayableFile } from "../app/street.ts";
import type { PlaceFile } from "../core/place.ts";
import { clamp } from "../core/numbers.ts";
import { seededRandom } from "../core/random.ts";
import { CELL } from "../core/units.ts";
import { MOUNTAIN_FOOT } from "./mountain-foot.ts";

// The path of the first look, in simple shapes: a bend with graves, a mausoleum and an angel, a wood, and a rise from which
// the Oratoire shows. Both worlds have the same path, stones and trees. See `docs/plans/lenvers.md`.

export type World = "montreal" | "envers";

const SIZE = 150; // ground squares along each side
const START = [152, 148] as const; // metres on the map
export const PATH_LENGTH = 90; // metres, up to the overlook
const HALF_PATH = 1.7, RISE = [47, 84], TOP = 8, VALLEY = -7, HILL = [133, 165, 5.5]; // metres
const ORATORY = { along: 180, right: 11 }, MAUSOLEUM = [36, -2.8], ANGEL = [26, 4.4] as const; // metres along the path, and to the right of it
const DOOR_SIDE = 3; // metres of open ground in front of the mausoleum
const DOOR_X = 3.75, DOOR_Y = 5, CROSSING_Y = 7.6; // metres from the corner of the mausoleum
const ARCHES = [54, 59.5, 72.5]; // metres along the path
const GAP = { along: 67.17, wide: 5, deep: 5, cut: 0.65 }; // metres: where the ground of L'Envers has split, and how
const LAMPS = [6, 22, 40, 58], STILL_BURNS = 40; // metres along the path. In L'Envers all but one are dead
const HEDGE = { along: 50, every: 1.65 }; // metres: roots that close L'Envers from one edge of the map to the other
const NOOK = { along: 57, aside: 10.5, size: 2.7 }; // metres: a ring of roots beside the path, with a burning lamp in it

const SIDE_PATH = { along: 90, far: 12, half: 1.5 }; // metres: from the overlook to the foot of the mountain

const smooth = (from: number, to: number, value: number) => {
  const share = clamp((value - from) / (to - from), 0, 1);
  return share * share * (3 - 2 * share);
};

/** Metres that the path lies to the right of a straight line. It bends once around the mausoleum. */
const bend = (along: number) => 6 * Math.sin(clamp(along / PATH_LENGTH, 0, 1) * Math.PI) ** 2;

/** From metres along the path and to the right of the straight line to the map. The path leads away from the camera. */
const toMap = (along: number, right: number): [number, number] =>
  [START[0] - (along + right) * Math.SQRT1_2, START[1] - (along - right) * Math.SQRT1_2];
const fromMap = (x: number, y: number): [number, number] =>
  [(START[0] - x + START[1] - y) * Math.SQRT1_2, (START[0] - x - START[1] + y) * Math.SQRT1_2];

/** A point on the middle of the path, this many metres from its start. */
export const onPath = (along: number) => toMap(along, bend(along));

/** The height of the land in metres. In L'Envers the ground has split across the path. */
export function heightAt(x: number, y: number, world: World = "montreal"): number {
  const [along, right] = fromMap(x, y);
  const rolling = 0.35 * Math.sin(x / 9) * Math.cos(y / 11) * smooth(HALF_PATH + 2, 14, Math.abs(right - bend(along))) * smooth(44, 56, along);
  const split = world === "envers" && Math.abs(along - GAP.along) < GAP.cut ? GAP.deep : 0;
  return TOP * smooth(RISE[0]!, RISE[1]!, along) + (VALLEY - TOP) * smooth(PATH_LENGTH + 4, 122, along) +
    (HILL[2]! - VALLEY) * clamp((along - HILL[0]!) / (HILL[1]! - HILL[0]!), 0, 1) + rolling - split;
}

/** The landings on both sides of the gap. */
export const GAP_SIDES = [-1, 1].map((side) => toMap(GAP.along + side * (GAP.wide / 2 + 0.45), bend(GAP.along))) as [[number, number], [number, number]];

/** A point on the path that leads away from the overlook, this many metres from the middle of the path. */
export const onSidePath = (far: number) => toMap(SIDE_PATH.along, bend(SIDE_PATH.along) + far);

export function makeFirstLook(scatter: PlaceFile["scatter"], world: World, seed = 1854): PlayableFile {
  const random = seededRandom(seed), isEnvers = world === "envers", soil = isEnvers ? "dead-soil" : "fallen-leaves";
  const models: { model: string; at: [number, number]; turn?: number }[] = [];
  const taken: { at: [number, number]; radius: number }[] = [];
  const add = (model: string, at: readonly [number, number], turn = 0, radius = 0) => {
    const place = at.map((value) => Math.round(value * 100) / 100) as [number, number];
    models.push({ model, at: place, turn: Math.round(turn * 1000) / 1000 });
    taken.push({ at: place, radius });
  };
  const isFree = ([x, y]: readonly [number, number], radius: number) =>
    x > 2 && y > 2 && x < SIZE * CELL - 2 && y < SIZE * CELL - 2 &&
    taken.every((other) => Math.hypot(x - other.at[0], y - other.at[1]) > radius + other.radius);
  const awayFromPath = (along: number, right: number) => Math.abs(right - bend(along));

  // A low fence around the plot, with an opening in front of the door. Metres from the corner of the vault.
  const fence: [number, number, number][] = [];
  for (let i = 0; i < 6; i++) fence.push([9.4, 0.4 + i * CELL, Math.PI / 2]);
  for (const x of [-0.6, 0.65, 5.65, 6.9, 8.15]) fence.push([x, 7.9, 0]);
  const corner = toMap(MAUSOLEUM[0]!, MAUSOLEUM[1]!).map((value) => Math.round(value / CELL) * CELL) as [number, number];
  add("mausoleum", corner);
  add(isEnvers ? "vault-roots" : "vault-garden", corner);
  fence.forEach(([x, y, turn]) => add("grave-fence", [corner[0] + x, corner[1] + y], turn));
  taken.push({ at: [corner[0] + 3.75, corner[1] + 3.1 + DOOR_SIDE / 2], radius: 6.5 });
  // The angel looks at whoever comes along the path.
  add("angel", toMap(ANGEL[0], bend(ANGEL[0]) + ANGEL[1]), -Math.PI / 4 - 0.4, 2.5);
  for (const model of ["oratory", "oratory-wood"]) add(model, toMap(ORATORY.along, ORATORY.right), -Math.PI / 4, 16);
  LAMPS.forEach((along, i) => add(isEnvers && along !== STILL_BURNS ? "dead-lamp" : "street-lamp", toMap(along, bend(along) + (i % 2 === 0 ? 2.5 : -2.5)), 0, 1));
  if (isEnvers) ARCHES.forEach((along, i) => add(`root-arch-${i + 1}`, onPath(along), Math.PI * 0.75));

  // Rows of graves on both sides of the bend.
  for (let along = -14; along < 46; along += 3.2) for (let row = -9; row <= 9; row++) {
    const right = bend(clamp(along, 0, 46)) + row * 2.3 + (random() - 0.5) * 0.4, at = toMap(along + (random() - 0.5) * 0.5, right);
    const kind = 1 + Math.floor(random() * 6), isMissing = random() < 0.22;
    if (Math.abs(row) < 2 || isMissing || !isFree(at, 0.6)) continue;
    add(`headstone-${kind}`, at, -Math.PI / 4 + (random() - 0.5) * 0.12, 0.6);
  }
  // The wood stands closer on the rise. A gap stays open towards the Oratoire.
  for (let i = 0; i < 2600; i++) {
    const along = -18 + random() * 190, right = (random() - 0.5) * 110, turn = random() * 6, inLeaf = random() < 0.4;
    if (along > HILL[0]!) continue; // The hill has small trees of its own, which make it look far away.
    const inWood = along > 44 && along < PATH_LENGTH - 4, isPast = along >= PATH_LENGTH - 4;
    const at = toMap(along, right), spacing = inWood ? 1.9 : 3.4;
    if (awayFromPath(along, right) < (isPast ? 7 + (along - PATH_LENGTH) * 0.1 : 4.2) || !isFree(at, spacing)) continue;
    // Trees between the camera and the path would hide the hero.
    if (along < 40 && awayFromPath(along, right) < 8) continue;
    add(inLeaf && !isEnvers ? "tree" : "bare-tree", at, turn, spacing);
  }

  // In L'Envers, roots creep over the ground beside the path, more of them up the rise. They come last, so that both
  // worlds keep the same graves and trees.
  for (let i = 0; isEnvers && i < 90; i++) {
    const along = 8 + 78 * random() ** 0.7, side = random() < 0.5 ? -1 : 1, out = 2.6 + random() * 5;
    const at = toMap(along, bend(along) + side * out);
    if (isFree(at, 0.7)) add(`root-sprawl-${1 + (i % 2)}`, at, random() * 6, 0.7);
  }

  // Nothing stands in the gap, in the hedge, or between the path and the nook. Taking things out afterwards keeps the rest of the wood the same in both worlds.
  const isOverGap = ({ at }: { at: [number, number] }) => Math.abs(fromMap(...at)[0] - GAP.along) < GAP.wide / 2 + 0.4;
  const isInHedge = ({ at }: { at: [number, number] }) => Math.abs(fromMap(...at)[0] - HEDGE.along) < 1.1;
  const nook = toMap(NOOK.along, bend(NOOK.along) + NOOK.aside);
  const isAtNook = ({ model, at }: { model: string; at: [number, number] }) => {
    const [along, right] = fromMap(...at), aside = right - bend(along);
    return /tree|sprawl/.test(model) && aside > 0 && aside < NOOK.aside + 4 && Math.abs(along - NOOK.along) < NOOK.size + 1.3;
  };
  const isOnSidePath = ({ model, at }: { model: string; at: [number, number] }) => {
    const [along, right] = fromMap(...at);
    // The camera stands low behind the hero here, so trees on its side go as well.
    const isBehind = right > 4.5 && along > SIDE_PATH.along - 15 && along < SIDE_PATH.along;
    return /tree|sprawl/.test(model) && right > -2 && right < SIDE_PATH.far + 5 && (isBehind || Math.abs(along - SIDE_PATH.along) < SIDE_PATH.half + 1.5);
  };
  const standing = models.filter((it) => !isAtNook(it) && !isOnSidePath(it) && !(isEnvers && (isOverGap(it) || isInHedge(it))));
  const chance = seededRandom(seed + 1); // keeps the rocks along the gap as they were
  const grow = (at: readonly [number, number], turn: number) => {
    if (Math.min(...at) < 0 || Math.max(...at) > SIZE * CELL) return; // up to the edge, so that nobody slips past
    standing.push({ model: `root-hedge-${1 + Math.floor(chance() * 3)}`, at: at.map((value) => Math.round(value * 100) / 100) as [number, number], turn: Math.round(turn * 1000) / 1000 });
  };
  for (let right = -130; isEnvers && right < 130; right += HEDGE.every) grow(toMap(HEDGE.along + (chance() - 0.5) * 0.6, right), Math.PI * 0.75 + (chance() - 0.5) * 0.3);
  for (let i = 0; isEnvers && i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    grow([nook[0] + Math.cos(angle) * NOOK.size, nook[1] + Math.sin(angle) * NOOK.size], angle + Math.PI / 2);
  }
  if (isEnvers) standing.push({ model: "street-lamp", at: nook.map((value) => Math.round(value * 100) / 100) as [number, number], turn: 0 });
  // Broken rock follows both edges, with its torn side towards the gap. The path climbs, so the lower
  // edge has rocks of its own.
  for (const side of [-1, 1]) for (let right = -45; isEnvers && right < 55; right += 1.35) {
    const [x, y] = toMap(GAP.along + side * (2.2 + random() * 0.2), right), turn = Math.PI * (side < 0 ? 0.75 : -0.25);
    if (x < 1 || y < 1 || x > SIZE * CELL - 1 || y > SIZE * CELL - 1) continue;
    standing.push({ model: `gap-rock-${(side < 0 ? 4 : 1) + Math.floor(random() * 3)}`, at: [Math.round(x * 100) / 100, Math.round(y * 100) / 100], turn: Math.round((turn + (random() - 0.5) * 0.3) * 1000) / 1000 });
  }
  if (isEnvers) for (const at of GAP_SIDES) standing.push({ model: "landing", at: [...at], turn: 0 });
  // Last, so that the lamps before it keep their flicker.
  standing.push({ model: isEnvers ? "street-lamp" : "dead-lamp", at: onSidePath(SIDE_PATH.far - 1).map((value) => Math.round((value - 1.6) * 100) / 100) as [number, number], turn: 0 });

  // Something to read: a tag on the hedge, and a newspaper in front of the mausoleum.
  const note = isEnvers ? { id: "tag", model: "cloth-tag", at: toMap(HEDGE.along - 1.25, bend(HEDGE.along) + 0.5), turn: -Math.PI / 4 } :
    { id: "newspaper", model: "newspaper", at: [corner[0] + 3.2, corner[1] + 10.4] as [number, number], turn: -0.5 };
  note.at = note.at.map((value) => Math.round(value * 100) / 100) as [number, number];
  standing.push({ model: note.model, at: note.at, turn: Math.round(note.turn * 1000) / 1000 });

  const rows = Array.from({ length: SIZE }, (_, fromTop) => Array.from({ length: SIZE }, (_, x) => {
    const [along, right] = fromMap((x + 0.5) * CELL, (SIZE - fromTop - 0.5) * CELL);
    const [mapX, mapY] = [(x + 0.5) * CELL, (SIZE - fromTop - 0.5) * CELL];
    if (Math.abs(mapX - corner[0] - 3.75) < 1.4 && mapY > corner[1] && mapY < corner[1] + 9.4) return "f"; // a paved way to the vault
    if (along > HILL[0]! - 6) return "h";
    if (Math.abs(along - SIDE_PATH.along) < SIDE_PATH.half && right > 0 && right < SIDE_PATH.far + 2) return "f";
    return along > -25 && along < PATH_LENGTH + 2 && awayFromPath(along, right) < HALF_PATH ? "f" : "s";
  }).join(""));
  const heights = Array.from({ length: SIZE + 1 }, (_, fromTop) =>
    Array.from({ length: SIZE + 1 }, (_, x) => Math.round(heightAt(x * CELL, (SIZE - fromTop) * CELL, world) * 100)));
  return {
    ground: { legend: { f: isEnvers ? "ash-path" : "cemetery-path", s: soil, h: "hill-grass" }, outside: soil, rows, heights },
    models: standing, scatter: { ...scatter, wildSurfaces: [soil] }, season: "autumn", look: isEnvers ? "envers" : "november-dusk",
    hero: { figure: "civilian", at: onPath(3), turn: -Math.PI * 0.75 },
    movement: isEnvers ? "dash" : "dodge",
    ...(isEnvers && { turning: { hint: onPath(HEDGE.along) }, gaps: [{ sides: GAP_SIDES, wide: GAP.wide }] }),
    crossing: {
      at: [corner[0] + DOOR_X, corner[1] + CROSSING_Y], reach: 0.9, door: [corner[0] + DOOR_X, corner[1] + DOOR_Y],
      to: isEnvers ? "first-look" : "first-look-envers",
    },
    story: { finds: [{ id: note.id, at: note.at }] },
    ways: [{ at: onSidePath(SIDE_PATH.far), reach: 1.5, to: isEnvers ? "mountain-envers" : "mountain", ...MOUNTAIN_FOOT }],
    overlooks: [{ at: onPath(PATH_LENGTH), reach: 24, pitch: 0.1, distance: 13 }],
  };
}
