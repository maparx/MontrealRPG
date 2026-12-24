import type { Motion } from "../core/animation.ts";
import type { Actor } from "../engine/figure-field.ts";
import type { Footprint } from "../engine/footprints.ts";

/** A figure that walks to and fro and swings its weapon at each end. It shows animation until there is a player. */
export interface StandIn {
  readonly figure: string;
  /** Metres. */
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  /** Metres per second. */
  readonly speed: number;
}

export interface Gait {
  /** Seconds. */
  readonly attackLength: number;
  /** Seconds from the start of an attack until the weapon swings. */
  readonly strike: number;
  readonly walkLength: number;
  /** Metres per second at which the feet of the walk do not slide. */
  readonly walkSpeed: number;
  readonly steps: readonly { readonly time: number; readonly side: number }[];
  /** Metres. */
  readonly foot: { readonly length: number; readonly width: number };
}

const BLEND = 0.2, REST = 1; // seconds
const FILL = 45; // seconds until a footprint has filled with snow

function plan({ from, to, speed }: StandIn, { attackLength }: Gait) {
  const away = [to[0] - from[0], to[1] - from[1]] as const, distance = Math.hypot(...away);
  const walking = distance / speed;
  return { away, distance, walking, direction: Math.atan2(away[1], away[0]), oneWay: walking + attackLength + REST * 2 };
}

/** Where the figure is and what it does at a moment. The same moment always gives the same answer. */
export function moveStandIn(standIn: StandIn, gait: Gait, time: number): Actor {
  const { figure, from, speed } = standIn, { away, walking, direction, oneWay } = plan(standIn, gait);
  const attackEnd = walking + REST + gait.attackLength;
  const trip = Math.floor(time / oneWay), back = Math.abs(trip % 2) === 1, now = time - trip * oneWay;
  const along = Math.min(now / walking, 1), share = back ? 1 - along : along;

  /** 0 outside the period, 1 inside, and a short slope at both ends. */
  const during = (start: number, end: number) =>
    Math.min(Math.max(Math.min(now - start, end - now) / BLEND + 0.5, 0), 1);
  const walk = during(0, walking), attack = during(walking + REST, attackEnd);
  const motions: Motion[] = [
    { clip: "idle", time, weight: 1 - walk - attack },
    { clip: "walk", time: (now * speed) / gait.walkSpeed, weight: walk },
    { clip: "attack", time: now - walking - REST, weight: attack },
  ];
  // Turn around, by the left, just before walking back.
  const turned = Math.min(Math.max((now - oneWay) / BLEND / 2 + 1, 0), 1);
  return {
    id: `stand-in ${figure} ${from}`,
    figure,
    at: [from[0] + away[0] * share, from[1] + away[1] * share],
    turn: direction + (back ? Math.PI : 0) + turned * Math.PI,
    motions: motions.filter(({ weight }) => weight > 0),
  };
}

/** The steps that the figure takes after one moment and up to another. */
function stepsBetween(standIn: StandIn, gait: Gait, after: number, until: number) {
  const { from, to, speed } = standIn, { away, distance, direction, oneWay } = plan(standIn, gait);
  const steps: { readonly at: readonly [number, number]; readonly turn: number; readonly time: number }[] = [];
  for (let trip = Math.max(Math.floor(after / oneWay), 0); trip * oneWay <= until; trip++) {
    const back = trip % 2 === 1, sign = back ? -1 : 1, start = back ? to : from;
    for (let round = 0; round * gait.walkLength * gait.walkSpeed < distance; round++) {
      for (const step of gait.steps) {
        const walked = (round * gait.walkLength + step.time) * gait.walkSpeed;
        const time = trip * oneWay + walked / speed;
        if (walked > distance || time > until || time <= after) continue;
        const x = (away[0] / distance) * sign, y = (away[1] / distance) * sign;
        steps.push({
          at: [start[0] + x * walked - y * step.side, start[1] + y * walked + x * step.side],
          turn: direction + (back ? Math.PI : 0), time,
        });
      }
    }
  }
  return steps;
}

/** The prints that the figure has left behind and that snow has not filled yet. */
export function standInFootprints(standIn: StandIn, gait: Gait, time: number): Footprint[] {
  return stepsBetween(standIn, gait, time - FILL, time).map(({ at, turn, time: made }) =>
    ({ at, turn, size: [gait.foot.length, gait.foot.width], depth: 1 - (time - made) / FILL }));
}

/** What the figure can be heard doing after one moment and up to another. */
export function standInSounds(standIn: StandIn, gait: Gait, after: number, until: number) {
  const { walking, oneWay } = plan(standIn, gait);
  const heard: { readonly event: "step" | "strike"; readonly at: readonly [number, number] }[] =
    stepsBetween(standIn, gait, after, until).map(({ at }) => ({ event: "step", at }));
  const strike = walking + REST + gait.strike;
  for (let trip = Math.max(Math.floor(after / oneWay), 0); trip * oneWay + strike <= until; trip++) {
    if (trip * oneWay + strike > after) heard.push({ event: "strike", at: trip % 2 === 1 ? standIn.from : standIn.to });
  }
  return heard;
}
