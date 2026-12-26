import type { Motion } from "../core/animation.ts";
import type { Footprint } from "../engine/footprints.ts";
import type { Camera } from "../engine/look.ts";
import type { Moment } from "../engine/renderer.ts";
import { createView, pointOnGround } from "../engine/view.ts";
import { type Hero, type HeroNumbers, type Wish, stepHero } from "../rules/hero.ts";
import type { Obstacles, Spot } from "../rules/obstacles.ts";
import type { Held } from "./controls.ts";

const STEP = 1 / 60; // seconds. The rules always move on by this much, so they do not depend on the frame rate
const LONGEST_FRAME = 0.1; // seconds. A slower computer sees the game slow down instead of jump
const FOLLOW = 7; // how quickly the camera catches up, per second
const SHORT_PRESS = 0.25; // seconds. After a longer press, the hero stops when the player lets go
const CLOSE = 0.1; // metres from a goal that count as there
const FILL = 45; // seconds until a footprint has filled with snow
const MOST_PRINTS = 400;

/** The running animation and what belongs to it. */
export interface Stride {
  readonly figure: string;
  /** Seconds. */
  readonly length: number;
  /** Metres per second at which the feet do not slide. */
  readonly speed: number;
  readonly steps: readonly { readonly time: number; readonly side: number }[];
  /** Metres. */
  readonly foot: { readonly length: number; readonly width: number };
  /** The sound of each step. */
  readonly sound: string;
}

interface Print extends Omit<Footprint, "depth"> {
  readonly made: number;
}

/** Runs the rules, and turns the hero into a figure, footprints and a camera. */
export class Game {
  private readonly obstacles: Obstacles;
  private readonly numbers: HeroNumbers;
  readonly stride: Stride;
  private readonly view: Camera;
  private before: Hero;
  private now: Hero;
  private left = 0;
  private time = 0;
  private goal: Spot | undefined;
  private pressed = 0;
  private stuck = 0;
  private middle: Spot;
  private readonly prints: Print[] = [];

  constructor(start: Pick<Hero, "at" | "turn">, obstacles: Obstacles, numbers: HeroNumbers, stride: Stride, view: Camera) {
    this.now = this.before = { ...start, speed: 0, walked: 0 };
    this.middle = start.at;
    this.obstacles = obstacles;
    this.numbers = numbers;
    this.stride = stride;
    this.view = view;
  }

  /** Where the hero is drawn: between the last two steps of the rules, so it moves evenly at any frame rate. */
  get hero(): Hero {
    const { before, now } = this, share = this.left / STEP;
    const mix = (a: number, b: number) => a + (b - a) * share;
    return {
      at: [mix(before.at[0], now.at[0]), mix(before.at[1], now.at[1])], turn: mix(before.turn, now.turn),
      speed: mix(before.speed, now.speed), walked: mix(before.walked, now.walked),
    };
  }

  get camera(): Camera {
    return { ...this.view, target: [...this.middle, this.view.target[2]] };
  }

  /** Moves the game on. `aspect` is the width of the picture divided by its height. Returns where feet came down. */
  advance(seconds: number, held: Held, aspect: number): readonly Spot[] {
    const passed = Math.min(seconds, LONGEST_FRAME), wish = this.readWish(held, passed, aspect), feet: Spot[] = [];
    for (this.left += passed; this.left >= STEP; this.left -= STEP) {
      this.before = this.now;
      this.now = stepHero(this.now, wish, STEP, this.obstacles, this.numbers);
      this.time += STEP;
      feet.push(...this.leavePrints());
    }
    const { at } = this.hero, share = 1 - Math.exp(-FOLLOW * passed);
    this.middle = [this.middle[0] + (at[0] - this.middle[0]) * share, this.middle[1] + (at[1] - this.middle[1]) * share];
    return feet;
  }

  /** What to draw. `time` drives the idle animation. */
  moment(time: number): Moment {
    const { stride, numbers, hero: { at, turn, speed, walked } } = this;
    const run = Math.min(speed / (numbers.speed * 0.6), 1);
    const motions: Motion[] = [
      { clip: "idle", time, weight: 1 - run }, { clip: "run", time: walked / stride.speed, weight: run },
    ];
    return {
      actors: [{ id: "hero", figure: stride.figure, at, turn, motions: motions.filter(({ weight }) => weight > 0) }],
      footprints: this.prints.map(({ made, ...print }) => ({ ...print, depth: Math.max(1 - (this.time - made) / FILL, 0) })),
    };
  }

  /** Keys and sticks steer directly. A press on the ground sets a goal, which stays after a short press. */
  private readWish({ direction, point }: Held, passed: number, aspect: number): Wish {
    if (direction) {
      this.goal = undefined;
      const { yaw } = this.view, [x, y] = direction;
      return { direction: [-Math.sin(yaw) * x - Math.cos(yaw) * y, Math.cos(yaw) * x - Math.sin(yaw) * y] };
    }
    if (point) {
      this.goal = pointOnGround(createView(this.camera, aspect), point) ?? this.goal;
      this.pressed += passed;
      this.stuck = 0;
    } else {
      if (this.pressed > SHORT_PRESS) this.goal = undefined;
      this.pressed = 0;
    }
    if (!this.goal) return {};
    // Give up on a goal behind something, and stop when there.
    const [x, y] = this.now.at;
    this.stuck = this.now.speed < this.numbers.speed * 0.2 ? this.stuck + passed : 0;
    if (Math.hypot(this.goal[0] - x, this.goal[1] - y) < CLOSE || this.stuck > 0.3) this.goal = undefined;
    return this.goal ? { goal: this.goal } : {};
  }

  private leavePrints(): Spot[] {
    const { before, now, stride: { length, speed, steps, foot } } = this, feet: Spot[] = [];
    const from = before.walked / speed, to = now.walked / speed;
    for (const { time, side } of steps) {
      if (Math.floor((to - time) / length) <= Math.floor((from - time) / length)) continue;
      const at: Spot = [now.at[0] - Math.sin(now.turn) * side, now.at[1] + Math.cos(now.turn) * side];
      this.prints.push({ at, turn: now.turn, size: [foot.length, foot.width], made: this.time });
      feet.push(at);
    }
    while (this.prints.length > MOST_PRINTS || this.time - (this.prints[0]?.made ?? Infinity) > FILL) this.prints.shift();
    return feet;
  }
}
