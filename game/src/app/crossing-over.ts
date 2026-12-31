import numbers from "../../content/balance/crossing.json";
import type { Vec3 } from "../core/matrix.ts";
import type { Change, Renderer, World } from "../engine/renderer.ts";
import { type Crossing, type CrossingSpot, NOT_CROSSING, stepCrossing } from "../rules/crossing.ts";
import type { FightPlace, Game } from "./game.ts";

const DOOR_MIDDLE = 1.2; // metres above the land

/** One of the two worlds, with the spot that leads to the other. */
export interface Side {
  readonly world: World;
  readonly place: FightPlace;
  readonly spot: CrossingSpot & { readonly door: readonly [number, number] };
}

/** Takes the hero from one world to the other and back. Time stands still meanwhile. */
export class CrossingOver {
  private readonly renderer: Renderer;
  private here: Side;
  private there: Side;
  private state: Crossing = NOT_CROSSING;
  /** How often the hero has crossed. */
  count = 0;
  /** Whether the other world has all that the picture needs, as far as anyone looked. */
  isReady = false;

  constructor(renderer: Renderer, here: Side, there: Side) {
    this.renderer = renderer;
    this.here = here;
    this.there = there;
  }

  get isStill(): boolean {
    return this.state.passed !== undefined;
  }

  /** What the renderer has to mix in while the crossing lasts. */
  get change(): Change | undefined {
    const { passed } = this.state;
    return passed === undefined ? undefined : this.changeAt(passed / numbers.length);
  }

  changeAt(share: number): Change {
    const [x, y] = this.here.spot.door, land = this.here.place.landAt?.(x, y) ?? 0, from: Vec3 = [x, y, land + DOOR_MIDDLE];
    return matchMedia("(prefers-reduced-motion: reduce)").matches ? { share } : { share, from };
  }

  /** Call it before each frame. Returns whether a crossing begins. */
  advance(game: Game, seconds: number, aspect: number): boolean {
    const { hero: { at } } = game, { at: [x, y] } = this.here.spot;
    const wasStill = this.isStill;
    this.state = stepCrossing(this.state, this.here.spot, at, seconds, numbers);
    if (this.isStill && !wasStill) {
      this.cross(game);
      return true;
    }
    if (!this.isStill && Math.hypot(at[0] - x, at[1] - y) < numbers.nearby) this.isReady = this.renderer.getReady(this.there.world, game.camera, aspect);
    return false;
  }

  /** Changes sides at once. */
  cross(game: Game): void {
    [this.here, this.there] = [this.there, this.here];
    this.renderer.enter(this.here.world);
    game.enter(this.here.place);
    this.count++;
  }
}
