import numbers from "../../content/balance/ways.json";
import { NOT_TRAVELLING, type Travel, arrive, stepTravel } from "../rules/ways.ts";
import type { Game } from "./game.ts";
import type { Pair, Street } from "./street.ts";

const RETRY = 2; // seconds until a place that did not load is asked for again
const LONGEST_WAIT = 3; // seconds in the dark until what is missing appears in view after all

/** Takes the hero from one map to the next, with a short moment in the dark. Time stands still until the next place is there. */
export class Journey {
  private readonly street: Street;
  private readonly open: (name: string) => Promise<Pair>;
  /** The places that the ways lead to. Each one loads early, and is `undefined` until it is there. */
  private readonly next = new Map<string, Pair | undefined>();
  private travel: Travel = NOT_TRAVELLING;
  /** Seconds since the hero came to this map, until it is ready. */
  private waited: number | undefined;
  /** How often the hero has come to another map. */
  count = 0;

  /** `open` loads the place with this name, and the other world of it. */
  constructor(street: Street, open: (name: string) => Promise<Pair>) {
    this.street = street;
    this.open = open;
  }

  /** Whether the hero has to wait. */
  get isStill(): boolean {
    return this.travel.way !== undefined || this.waited !== undefined;
  }

  /** From 0 to 1. */
  get dark(): number {
    return this.travel.dark;
  }

  /** Call it before each frame. Returns whether the hero now stands in another place. */
  advance(game: Game, seconds: number, aspect: number): boolean {
    const { street: { ways, renderer } } = this;
    if (this.waited !== undefined) {
      this.waited += seconds;
      if (renderer.getReady(renderer.current, game.camera, aspect) || this.waited > LONGEST_WAIT) this.waited = undefined;
      return false;
    }
    for (const { to } of ways) this.load(to);
    this.travel = stepTravel(this.travel, ways, game.hero.at, seconds, numbers);
    const { way, dark } = this.travel, pair = way && this.next.get(way.to);
    if (!way || !pair || dark < 1) return false;
    this.street.move(game, pair, way.arrive, way.turn);
    this.travel = arrive(this.travel);
    this.next.clear();
    this.waited = 0;
    this.count++;
    return true;
  }

  private load(name: string): void {
    if (this.next.has(name)) return;
    this.next.set(name, undefined);
    const forget = () => setTimeout(() => this.next.delete(name), RETRY * 1000);
    this.open(name).then((pair) => this.next.set(name, pair), forget);
  }
}
