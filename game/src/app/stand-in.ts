import type { Motion } from "../core/animation.ts";
import type { Actor } from "../engine/figure-field.ts";

/** A figure that walks to and fro and swings its weapon at each end. It shows animation until there is a player. */
export interface StandIn {
  readonly figure: string;
  /** Metres. */
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  /** Metres per second. */
  readonly speed: number;
}

interface StandInClips {
  /** Seconds. */
  readonly attackLength: number;
  /** Metres per second at which the feet of the walk do not slide. */
  readonly walkSpeed: number;
}

const BLEND = 0.2, REST = 1; // seconds

/** Where the figure is and what it does at a moment. The same moment always gives the same answer. */
export function moveStandIn({ figure, from, to, speed }: StandIn, clips: StandInClips, time: number): Actor {
  const away = [to[0] - from[0], to[1] - from[1]] as const;
  const walking = Math.hypot(...away) / speed, attackEnd = walking + REST + clips.attackLength;
  const oneWay = attackEnd + REST;
  const moment = time - Math.floor(time / (oneWay * 2)) * oneWay * 2;
  const back = moment >= oneWay, now = back ? moment - oneWay : moment;
  const along = Math.min(now / walking, 1), share = back ? 1 - along : along;

  /** 0 outside the period, 1 inside, and a short slope at both ends. */
  const during = (start: number, end: number) => Math.min(Math.max(Math.min(now - start, end - now) / BLEND + 0.5, 0), 1);
  const walk = during(0, walking), attack = during(walking + REST, attackEnd);
  const motions: Motion[] = [
    { clip: "idle", time, weight: 1 - walk - attack },
    { clip: "walk", time: (now * speed) / clips.walkSpeed, weight: walk },
    { clip: "attack", time: now - walking - REST, weight: attack },
  ];
  // Turn around, by the left, just before walking back.
  const direction = Math.atan2(away[1], away[0]), turned = Math.min(Math.max((now - oneWay) / BLEND / 2 + 1, 0), 1);
  return {
    figure,
    at: [from[0] + away[0] * share, from[1] + away[1] * share],
    turn: direction + (back ? Math.PI : 0) + turned * Math.PI,
    motions: motions.filter(({ weight }) => weight > 0),
  };
}
