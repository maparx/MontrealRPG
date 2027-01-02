import { type Vec3, mix, project } from "../core/matrix.ts";
import { type Random, seededRandom } from "../core/random.ts";
import type { Actor } from "../engine/figure-field.ts";
import type { Footprint } from "../engine/footprints.ts";
import type { Camera } from "../engine/look.ts";
import type { Hit, Moment } from "../engine/renderer.ts";
import { type View, createView, pointOnGround } from "../engine/view.ts";
import {
  type Enemy, type Fight, type FightEvent, type FightNumbers, type Fighter, type HeroWish, startFight, stepFight,
} from "../rules/fight.ts";
import { type Burst, type Explorer, type Gap, type MovementNumbers, startExplorer, stepExplorer } from "../rules/explorer.ts";
import { type Obstacles, type Spot, isInside } from "../rules/obstacles.ts";
import {
  NOT_TURNED, type Ground, type Turning, type TurningNumbers, findLamp, radiusOf, stepTurning, turnGround,
} from "../rules/turning.ts";
import type { StoryPlace } from "../rules/story.ts";
import type { Way } from "../rules/ways.ts";
import { type Look, animate } from "./animate.ts";
import type { Held } from "./controls.ts";
import { type Overlook, lowerCamera } from "./overlook.ts";
import { AFTER_BURST, animateExplorer, stepsTaken, strideLength } from "./stride.ts";

const STEP = 1 / 60; // seconds. The rules always move on by this much, so they do not depend on the frame rate
const LONGEST_FRAME = 0.1; // seconds. A slower computer sees the game slow down instead of jump
const FOLLOW = 7; // how quickly the camera catches up, per second
const CLOSE = 0.1; // metres from a goal that count as there
const FILL = 45; // seconds until a footprint has filled with snow
const MOST_PRINTS = 1000;
const CHEST = 0.7; // metres above the ground. The player points at the body, not at the feet
const NEAR_POINTER = 0.9; // metres from the pointer to an enemy that it still picks
const FREEZE = 0.05; // seconds that everything stops when the hero hits, so that the hit feels heavy
const SHAKE = 0.09; // metres that the camera moves at first after a hit
const SHAKE_TIME = 0.22; // seconds
const FLASH = 0.14; // seconds that a figure lights up when it is hit
const SPARKS_AT = 1; // metres above the ground
const BAR_AT = 1.9; // metres above the ground
const KEEP_HITS = 1; // second, longer than any spark lasts
const OPEN_TIME = 0.25; // seconds until a building that hides the hero has opened
const SHOW_HEALTH = 4; // seconds that an enemy shows its health after a hit
const REMEMBER = 0.25; // seconds that a press of the strike button counts, so one near the end of a strike is not lost
const EDGE = 0.8; // how far from the middle of the picture, from 0 to 1, the mouse makes the hero sprint
const ZOOM_STEP = 1.5; // metres for each step of the wheel
const ZOOM_SPEED = 10; // metres per second with a stick
const GLOW = 0.75; // how strongly the hero lights up when a dash begins
const TRACE_EVERY = 0.05; // seconds between two traces of a dash
const TRACE_LASTS = 0.5; // seconds
const ARC = 0.3; // metres that a dash over a gap rises
const FALL = 9; // metres per second, faster every second, after a miss
const DARKEN = 0.22; // seconds
const HINT_WITHIN = 11; // metres from the first place to turn the ground
const GOES_DARK = 0.5; // seconds until a drained lamp is dark, or burns again
const SINK_AFTER = 4; // seconds until a body starts to sink into the ground

/** Where everyone starts. */
export interface FightPlace {
  readonly at: Spot;
  readonly turn: number;
  readonly enemies: readonly Spot[];
  readonly obstacles: Obstacles;
  /** The height of the land in metres. Without it, the place is flat. */
  readonly landAt?: (x: number, y: number) => number;
  /** Whether a building stands between two points. */
  readonly isHidden?: (from: Vec3, eye: Vec3) => boolean;
  readonly overlooks?: readonly Overlook[];
  /** What the button for quick movement does, in a place to explore instead of to fight in. */
  readonly movement?: Burst;
  readonly gaps?: readonly Gap[];
  /** What leads to places with another map. */
  readonly ways?: readonly Way[];
  /** The name of the place, and what there is to read, open and hear. */
  readonly name?: string;
  readonly story?: StoryPlace;
  /** Where lamps burn. */
  readonly lamps?: readonly Spot[];
  /** The hero can turn the ground here. Inside the circle, the other place counts. */
  readonly turning?: { readonly other: FightPlace; readonly numbers: TurningNumbers; readonly hint: Spot };
}

/** What the player has to know about the power to turn the ground. */
export interface Power {
  /** From 0 to 1, when it is ready. */
  readonly share: number;
  /** What a press would do now, if the player has never done it. */
  readonly hint?: "turn" | "drain";
}

export interface GameSound {
  readonly name: "step" | "swing" | "hit" | "hurt" | "fall" | "dodge" | "dash" | "miss" | "turn" | "close" | "drain" | "refuse";
  readonly at: Spot;
}

/** A health bar over an enemy. */
export interface EnemyHealth {
  readonly id: string;
  /** From 0 to 1. */
  readonly health: number;
  /** The point of the picture, from -1 to 1 to the right and up. */
  readonly point: Spot;
}

interface Print extends Omit<Footprint, "depth"> {
  readonly made: number;
}

/** Runs the rules, and turns the fight into figures, footprints, sounds, health bars and a camera. */
export class Game {
  private place: FightPlace;
  private readonly numbers: FightNumbers;
  private readonly looks: { readonly hero: Look; readonly enemy: Look };
  private readonly moves: MovementNumbers;
  private readonly startView: Camera;
  /** The distance of the camera that the player chose. */
  private wantedZoom: number;
  private zoomed: number;
  private explorer: Explorer;
  /** How far the feet are, in strides of two steps, before and after the last step of the rules. */
  private stride: readonly [number, number] = [0, 0];
  /** Pale shapes that a dash leaves behind. */
  private traces: { readonly actor: Actor; readonly made: number }[] = [];
  private turning: Turning = NOT_TURNED;
  /** The direction in which the player wants to turn the ground. */
  private turnWish: number | undefined;
  /** Whether the hero has the power to turn the ground. */
  canTurn: boolean;
  private readonly used = new Set<"turn" | "drain">();
  private wasStriking = false;
  private burst: { readonly toward?: Spot } | undefined;
  private dark = 0;
  private readonly random: Random;
  private before: Fight;
  private now: Fight;
  private left = 0;
  private time = 0;
  private frozen = 0;
  private shaken = Infinity;
  private quiet = 0;
  private goal: Spot | undefined;
  private target: string | undefined;
  private pressing = false;
  private strikeWanted = 0;
  /** The press began on an enemy, so holding it keeps striking and never walks off. */
  private aiming = false;
  private keep = false;
  private stuck = 0;
  /** How far a building has opened, from 0 to 1. */
  private open = 0;
  private middle: Vec3;
  private readonly prints: Print[] = [];
  private hits: (Omit<Hit, "age"> & { readonly made: number })[] = [];
  private hitCount = 0;

  constructor(place: FightPlace, numbers: FightNumbers, moves: MovementNumbers, looks: { hero: Look; enemy: Look }, view: Camera, seed = 1) {
    this.place = place;
    this.canTurn = place.turning !== undefined;
    this.numbers = numbers;
    this.looks = looks;
    this.moves = moves;
    this.startView = view;
    this.wantedZoom = this.zoomed = view.distance;
    this.explorer = startExplorer(place.at, place.turn);
    this.random = seededRandom(seed);
    this.now = this.before = startFight(place.at, place.turn, place.enemies, numbers);
    this.middle = this.above(place.at);
  }

  /**
   * Goes on in another place with the same map. The hero and the camera stay as they are. Whoever has stood on both sides can
   * turn the ground from then on.
   */
  enter(place: FightPlace, hasCrossed = true): void {
    this.place = place;
    this.canTurn ||= hasCrossed && place.turning !== undefined;
    this.goal = this.target = this.burst = undefined;
    this.open = 0;
    this.turning = { ...NOT_TURNED, rest: this.turning.rest };
    const { burst: _, ...still } = this.explorer;
    this.explorer = { ...still, safe: still.at };
  }

  /** Goes on in a place with another map, where the hero stands on this spot. */
  move(place: FightPlace, at: Spot, turn: number): void {
    this.enter(place, false);
    this.explorer = startExplorer(at, turn);
    this.stride = [0, 0];
    this.now = this.before = startFight(at, turn, place.enemies, this.numbers);
    this.middle = this.above(at);
    this.turning = NOT_TURNED;
    this.traces = [];
    this.prints.length = 0;
  }

  /** Where the hero can go on later. There is no such spot in the air or while the ground is turned, because it may be solid without that. */
  get restingPlace(): { readonly at: Spot; readonly turn: number } | undefined {
    const { at, turn, burst, missed } = this.explorer;
    return burst || missed !== undefined || this.turning.circle ? undefined : { at, turn };
  }

  private get view(): Camera {
    return { ...this.startView, distance: this.zoomed };
  }

  /** How far away the camera stays, in metres. */
  get zoom(): number {
    return this.wantedZoom;
  }

  set zoom(metres: number) {
    const { nearest, farthest } = this.moves.zoom;
    this.wantedZoom = Math.min(Math.max(metres, nearest), farthest);
  }

  /** Where the hero is drawn: between the last two steps of the rules, so it moves evenly at any frame rate. */
  get hero(): Fighter {
    return this.between(this.before.hero, this.now.hero);
  }

  /** From 0 to 1. */
  get heroHealth(): number {
    return this.now.hero.health / this.numbers.hero.health;
  }

  /** Whether a building is open so that the player sees the hero behind it. */
  get isBuildingOpen(): boolean {
    return this.open > 0;
  }

  /** The ground that shows the other world. */
  get circle(): { readonly at: Spot; readonly radius: number; readonly loose: number } | undefined {
    const { circle } = this.turning, { numbers } = this.place.turning ?? {};
    if (!circle || !numbers) return undefined;
    return { at: circle.at, radius: radiusOf(this.turning, numbers), loose: Math.min(Math.max(1 - (numbers.lasts - circle.passed) / (numbers.closes * 2), 0), 1) };
  }

  /** The power to turn the ground, in a place that allows it. */
  get power(): Power | undefined {
    const { canTurn: isKnown, place: { turning } } = this;
    if (!turning || !isKnown) return undefined;
    const { rest } = this.turning, { numbers, hint: [x, y] } = turning, { at } = this.now.hero;
    const canTurn = rest === 0 && !this.used.has("turn") && Math.hypot(at[0] - x, at[1] - y) < HINT_WITHIN;
    const canDrain = rest > 0 && !this.used.has("drain") && this.lampNear() !== undefined;
    return { share: 1 - rest / numbers.rest, ...(canTurn ? { hint: "turn" } : canDrain ? { hint: "drain" } : {}) };
  }

  private lampNear(): Spot | undefined {
    const { turning, lamps = [] } = this.place;
    return turning && findLamp(this.turning, this.now.hero.at, lamps, turning.other.lamps ?? [], this.circle?.radius ?? 0, turning.numbers);
  }

  get enemiesLeft(): number {
    return this.now.enemies.filter(({ health }) => health > 0).length;
  }

  get camera(): Camera {
    const [x, y, land] = this.middle, strength = SHAKE * Math.max(1 - this.shaken / SHAKE_TIME, 0) ** 2;
    const view = lowerCamera(this.view, this.place.overlooks ?? [], [x, y]), height = land + view.target[2];
    if (strength === 0) return { ...view, target: [x, y, height] };
    const shift = (speed: number) => Math.sin(this.shaken * speed) * strength;
    return { ...view, target: [x + shift(95), y + shift(-80), height + shift(110)] };
  }

  /** Moves the game on. `aspect` is the width of the picture divided by its height. Returns what can be heard. */
  advance(seconds: number, held: Held, aspect: number): readonly GameSound[] {
    const passed = Math.min(seconds, LONGEST_FRAME), wish = this.readWish(held, passed, aspect);
    const sounds: GameSound[] = [];
    if (held.zoomSteps || held.zoomSpeed) this.zoom += (held.zoomSteps ?? 0) * ZOOM_STEP + (held.zoomSpeed ?? 0) * ZOOM_SPEED * passed;
    this.zoomed += (this.wantedZoom - this.zoomed) * (1 - Math.exp(-FOLLOW * passed));
    if (held.strike && (!this.wasStriking || held.aim)) {
      const toward = held.aim && this.pointAt(createView(this.camera, aspect), held.aim, 0);
      this.burst = toward ? { toward } : {};
    }
    this.wasStriking = held.strike ?? false;
    if (held.turn) this.turnWish = wish.direction ? Math.atan2(wish.direction[1], wish.direction[0]) : this.explorer.turn;
    const sprint = held.sprint || (!held.tapped && held.point !== undefined && Math.max(...held.point.map(Math.abs)) > EDGE);
    if (held.strike) this.strikeWanted = REMEMBER;
    this.shaken += passed;
    const waits = Math.min(this.frozen, passed);
    this.frozen -= waits;
    for (this.left += passed - waits; this.left >= STEP; this.left -= STEP) {
      this.before = this.now;
      if (this.place.movement) {
        this.explore(wish, sprint, sounds);
        continue;
      }
      const { fight, events } = stepFight(
        this.now, { ...wish, strike: this.strikeWanted > 0 }, STEP, this.place.obstacles, this.numbers, this.random,
      );
      this.strikeWanted -= STEP;
      this.now = fight;
      this.time += STEP;
      for (const event of events) {
        const sound = this.react(event);
        // One strike that hits a whole crowd is not louder than one that hits a single enemy.
        if (!sounds.some(({ name }) => name === sound.name)) sounds.push(sound);
      }
      this.leavePrints(sounds);
      this.startAgain();
    }
    const { at } = this.hero, share = 1 - Math.exp(-FOLLOW * passed);
    this.middle = mix(this.middle, [...at, this.heightOf(at)], share);
    const isFalling = (this.explorer.missed ?? 0) > DARKEN;
    this.dark = Math.min(Math.max(this.dark + (isFalling ? passed : -passed) / DARKEN, 0), 1);
    const { eye } = createView(this.camera, aspect), chest = this.above(at, CHEST);
    const hidden = this.place.isHidden?.(chest, eye) || (this.turning.circle !== undefined && this.place.turning?.other.isHidden?.(chest, eye)) || false;
    this.open = Math.min(Math.max(this.open + (hidden ? passed : -passed) / OPEN_TIME, 0), 1);
    return sounds;
  }

  /** Turns the ground ahead and lets some seconds pass, for a still picture. Then the hero can drain a lamp. */
  play(seconds: number, drains: boolean): void {
    const wait = (length: number, held: Held) => {
      for (let passed = 0; passed < length; passed += STEP) this.advance(STEP, passed === 0 ? held : {}, 1);
    };
    wait(seconds, { turn: true });
    if (drains) wait(1, { turn: true });
  }

  /** What to draw. `time` drives the idle animation. */
  moment(time: number): Moment {
    const { hero, enemy } = this.looks, { numbers } = this;
    const draw = (fighter: Fighter, { speed, strike }: FightNumbers["hero"], look: Look, offset: number): Actor => {
      const { id, at, turn, hurt = Infinity, fallen = 0 } = fighter;
      return {
        id, figure: look.figure, at, turn, motions: animate(fighter, speed, strike, look, time + offset),
        flash: Math.max(1 - hurt / FLASH, 0), sunk: Math.max(fallen - SINK_AFTER, 0) * 0.3,
      };
    };
    return {
      actors: [
        this.place.movement ? this.drawExplorer(this.hero, time)
          : { ...draw(this.hero, numbers.hero, hero, 0), sunk: 0 },
        ...this.traces.map(({ actor, made }) => ({ ...actor, trace: 1 - (this.time + this.left - made) / TRACE_LASTS }))
          .filter(({ trace }) => trace > 0 && trace < 1),
        ...this.enemies().map((other, i) => draw(other, numbers.enemy, enemy, i * 0.37)),
      ],
      footprints: this.prints.map(({ made, ...print }) => ({ ...print, depth: Math.max(1 - (this.time - made) / FILL, 0) })),
      opening: { at: this.above(this.hero.at, CHEST), size: this.open },
      ...(this.dark > 0 && { dark: this.dark }),
      ...(this.turning.drained.length > 0 && { drained: this.turning.drained.map(({ at, left }) => {
        const relight = this.place.turning?.numbers.relight ?? left;
        return { at, share: Math.min((relight - left) / GOES_DARK, left / GOES_DARK, 1) };
      }) }),
      hits: this.hits.map(({ made, ...hit }) => ({ ...hit, age: this.time + this.left - made })),
    };
  }

  /** One step in a place without a fight. */
  private explore(wish: HeroWish, sprint: boolean, sounds: GameSound[]): void {
    const { place, now } = this;
    this.turn(sounds);
    const { obstacles, gaps } = this.ground;
    const { hero, events } = stepExplorer(
      this.explorer, { ...wish, sprint, ...(this.burst && { ...this.burst, burst: true }) }, STEP, obstacles, gaps, place.movement!, this.moves,
    );
    this.burst = undefined;
    this.explorer = hero;
    const { at, turn, speed, walked } = hero;
    this.now = { ...now, hero: { ...now.hero, at, turn, speed, walked } };
    this.time += STEP;
    this.takeSteps(now.hero, sounds);
    for (const { kind, at: where } of events) {
      if (kind === "return") {
        // The picture is dark now, so the hero and the camera can be back at once.
        this.before = this.now;
        this.middle = this.above(where);
        this.goal = undefined;
      } else sounds.push({ name: kind, at: where });
    }
  }

  /** What stops the hero now. */
  private get ground(): Ground {
    const { obstacles, gaps = [], turning } = this.place, { circle } = this;
    return turning && circle ? turnGround({ obstacles, gaps }, turning.other, circle.at, circle.radius) : { obstacles, gaps };
  }

  private turn(sounds: GameSound[]): void {
    const { place: { turning, lamps = [] }, explorer: { at, burst, missed }, turnWish } = this;
    this.turnWish = undefined;
    if (!turning || !this.canTurn) return;
    const press = burst || missed !== undefined ? undefined : turnWish;
    const { turning: next, events } = stepTurning(this.turning, press, at, lamps, turning.other.lamps ?? [], STEP, turning.numbers);
    this.turning = next;
    for (const { kind, at: where } of events) {
      if (kind === "turn" || kind === "drain") this.used.add(kind);
      sounds.push({ name: kind, at: where });
    }
  }

  private leaveTrace(): void {
    this.traces = this.traces.filter(({ made }) => this.time - made < TRACE_LASTS);
    const actor = this.drawExplorer({ ...this.now.hero, ...this.explorer }, 0);
    this.traces.push({ made: this.time, actor: { ...actor, id: `trace ${this.time}` } });
  }

  private takeSteps(before: Fighter, sounds: GameSound[]): void {
    const { explorer: { burst, missed, at, turn, speed, walked }, looks: { hero: { paces, foot } }, stride: [, last] } = this;
    if (!paces) throw new Error("A hero who explores needs animations to walk, run and sprint");
    if (burst || missed !== undefined) {
      if (burst?.kind === "dash" && this.time - (this.traces.at(-1)?.made ?? -1) >= TRACE_EVERY - STEP / 2) this.leaveTrace();
      this.stride = [AFTER_BURST, AFTER_BURST];
      return;
    }
    const next = last + (walked - before.walked) / strideLength(speed, paces);
    this.stride = [last, next];
    for (const { side } of stepsTaken(last, next, speed, paces)) {
      const print: Spot = [at[0] - Math.sin(turn) * side, at[1] + Math.cos(turn) * side];
      this.prints.push({ at: print, turn, size: [foot.length, foot.width], made: this.time });
      sounds.push({ name: "step", at: print });
    }
    this.dropPrints();
  }

  /** The height of the ground under the hero, or of the way through the air. */
  private heightOf(at: Spot): number {
    const land = (spot: Spot) => this.landAt(spot), { burst, missed, safe } = this.explorer;
    if (missed !== undefined) return land(safe);
    if (!burst?.flight) return land(at);
    const [from, to] = burst.flight, share = Math.min(Math.hypot(at[0] - from[0], at[1] - from[1]) / Math.hypot(to[0] - from[0], to[1] - from[1]), 1);
    return land(from) + (land(to) - land(from)) * share + Math.sin(share * Math.PI) * ARC;
  }

  private drawExplorer({ id, at, turn, speed }: Fighter, time: number): Actor {
    const { burst, missed, rest } = this.explorer, { figure, paces } = this.looks.hero, land = this.landAt(at);
    const [before, now] = this.stride, stride = before + (now - before) * (this.left / STEP);
    const inAir = burst?.passed ?? missed, motions = animateExplorer(
      speed, stride, paces ?? [], time, inAir === undefined ? { endedFor: rest > 0 ? this.moves.rest - rest : Infinity } : { for: inAir },
    );
    const height = this.heightOf(at) - (missed === undefined ? 0 : (FALL / 2) * missed ** 2);
    const flash = burst?.kind === "dash" ? GLOW * (1 - burst.passed / this.moves.dash.time) : missed === undefined ? 0 : GLOW * 0.3;
    return { id, figure, at, turn, motions, flash, sunk: land - height };
  }

  /** Enemies that were hit a short while ago show their health. */
  enemyHealth(aspect: number): EnemyHealth[] {
    const { matrix } = createView(this.camera, aspect);
    return this.enemies().filter(({ health, hurt = Infinity }) => health > 0 && hurt < SHOW_HEALTH)
      .map(({ id, health, at }) => {
        const [x, y] = project(matrix, this.above(at, BAR_AT));
        return { id, health: health / this.numbers.enemy.health, point: [x, y] };
      });
  }

  private enemies(): Enemy[] {
    return this.now.enemies.map((enemy) => this.between(this.before.enemies.find(({ id }) => id === enemy.id) ?? enemy, enemy));
  }

  private between<T extends Fighter>(before: T, now: T): T {
    const share = this.left / STEP, mix = (a: number, b: number) => a + (b - a) * share;
    return {
      ...now, at: [mix(before.at[0], now.at[0]), mix(before.at[1], now.at[1])], turn: mix(before.turn, now.turn),
      speed: mix(before.speed, now.speed), walked: mix(before.walked, now.walked),
    };
  }

  private react({ kind, id, at, heading = 0 }: FightEvent): GameSound {
    const isHero = id === "hero";
    // A tap on an enemy is worth one strike.
    if (kind === "swing" && isHero) {
      this.strikeWanted = 0;
      if (!this.pressing) this.target = undefined;
    }
    if (kind === "hit") {
      this.shaken = 0;
      this.hits = this.hits.filter(({ made }) => this.time - made < KEEP_HITS);
      // The blow lands on the near side of the body.
      const place = this.above([at[0] - Math.cos(heading) * 0.3, at[1] - Math.sin(heading) * 0.3], SPARKS_AT);
      this.hits.push({ at: place, turn: heading, seed: this.hitCount++ % 100, made: this.time });
      if (!isHero) this.frozen = FREEZE;
    }
    return { name: kind === "hit" && isHero ? "hurt" : kind, at };
  }

  private startAgain(): void {
    const { place, numbers, now: { hero, enemies } } = this;
    this.quiet = enemies.some(({ health }) => health > 0) || place.enemies.length === 0 ? 0 : this.quiet + STEP;
    if ((hero.fallen ?? 0) > numbers.startsAgainAfter) {
      this.now = this.before = startFight(place.at, place.turn, place.enemies, numbers);
      this.middle = this.above(place.at);
      this.goal = this.target = undefined;
    } else if (this.quiet > numbers.nextGroupAfter) {
      const next = startFight(hero.at, hero.turn, place.enemies, numbers);
      this.now = { ...next, hero: { ...hero, health: numbers.hero.health } };
      this.quiet = 0;
    }
  }

  /** Keys and sticks steer directly. A press on an enemy strikes it, and a press on the ground sets a goal. */
  private readWish({ direction, point, tapped }: Held, passed: number, aspect: number): HeroWish {
    if (point) this.press(point, aspect, tapped ?? false);
    else {
      if (!this.keep) this.goal = this.target = undefined;
      this.pressing = false;
    }
    if (direction) {
      this.goal = this.target = undefined;
      const { yaw } = this.view, [x, y] = direction;
      const onMap: Spot = [-Math.sin(yaw) * x - Math.cos(yaw) * y, Math.cos(yaw) * x - Math.sin(yaw) * y];
      return { direction: onMap };
    }
    if (this.target !== undefined) return { target: this.target };
    if (!this.goal) return {};
    // Give up on a goal behind something, and stop when there.
    const { at: [x, y], speed, strike: striking } = this.now.hero;
    this.stuck = speed < (this.place.movement ? this.moves.run : this.numbers.hero).speed * 0.2 && striking === undefined ? this.stuck + passed : 0;
    if (Math.hypot(this.goal[0] - x, this.goal[1] - y) < CLOSE || this.stuck > 0.3) this.goal = undefined;
    return this.goal ? { goal: this.goal } : {};
  }

  private press(point: Spot, aspect: number, tapped: boolean): void {
    const view = createView(this.camera, aspect), begins = !this.pressing;
    this.pressing = !tapped;
    this.keep = tapped;
    this.stuck = 0;
    if (begins) this.target = undefined;
    const isAlive = this.now.enemies.some(({ id, health }) => id === this.target && health > 0);
    if (begins || (this.aiming && !isAlive)) this.target = this.enemyAt(this.pointAt(view, point, CHEST));
    if (begins) this.aiming = this.target !== undefined;
    this.goal = this.aiming ? undefined : this.pointAt(view, point, 0) ?? this.goal;
  }

  /** A point some metres above the land. */
  private above([x, y]: Spot, height = 0): Vec3 {
    return [x, y, this.landAt([x, y]) + height];
  }

  private landAt(spot: Spot): number {
    const { circle, place: { turning, landAt } } = this;
    return (circle && turning && isInside(circle, spot) ? turning.other.landAt : landAt)?.(...spot) ?? 0;
  }

  private pointAt(view: View, point: Spot, height: number): Spot | undefined {
    return pointOnGround(view, point, (x, y) => this.above([x, y], height)[2]);
  }

  private enemyAt(spot: Spot | undefined): string | undefined {
    if (!spot) return undefined;
    const away = ({ at }: Enemy) => Math.hypot(at[0] - spot[0], at[1] - spot[1]);
    return this.now.enemies.filter((enemy) => enemy.health > 0 && away(enemy) < NEAR_POINTER)
      .sort((a, b) => away(a) - away(b))[0]?.id;
  }

  private leavePrints(sounds: GameSound[]): void {
    const { before, now, looks } = this;
    const walk = (from: Fighter | undefined, to: Fighter, { runLength, runSpeed, steps, foot }: Look) => {
      if (!from || to.walked === from.walked) return;
      for (const { time, side } of steps) {
        const count = (walked: number) => Math.floor((walked / runSpeed - time) / runLength);
        if (count(to.walked) <= count(from.walked)) continue;
        const at: Spot = [to.at[0] - Math.sin(to.turn) * side, to.at[1] + Math.cos(to.turn) * side];
        this.prints.push({ at, turn: to.turn, size: [foot.length, foot.width], made: this.time });
        if (to.id === "hero") sounds.push({ name: "step", at }); // a crowd of steps would drown everything else
      }
    };
    walk(before.hero, now.hero, looks.hero);
    now.enemies.forEach((enemy) => walk(before.enemies.find(({ id }) => id === enemy.id), enemy, looks.enemy));
    this.dropPrints();
  }

  private dropPrints(): void {
    while (this.prints.length > MOST_PRINTS || this.time - (this.prints[0]?.made ?? Infinity) > FILL) this.prints.shift();
  }
}
