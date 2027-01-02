import { TOP_LEVEL, type TilePlace, type TilePlan, parentOf } from "./ground-tiles.ts";

interface Kept<T> {
  readonly content: T;
  lastUsed: number;
}

export interface DrawnTile<T> {
  readonly place: TilePlace;
  readonly content: T;
  /** Whether it fills in for a finer tile that is not painted yet. */
  readonly isStandIn: boolean;
}

/** Keeps the painted tiles that were used last, and decides which one to paint next. */
export class TileStore<T> {
  private readonly capacity: number;
  private readonly paint: (place: TilePlace, old: T | undefined) => T;
  private readonly tiles = new Map<string, Kept<T>>();
  private readonly spare: T[] = [];
  private uses = 0;
  /** How many tiles were painted so far. */
  painted = 0;

  /** `paint` paints a tile, and may paint over an old one that is no longer needed. */
  constructor(capacity: number, paint: (place: TilePlace, old: T | undefined) => T) {
    this.capacity = capacity;
    this.paint = paint;
  }

  /**
   * Returns the tiles to draw. A tile takes long to paint, so after the first picture only one is painted at a time.
   * Until its turn comes, a coarser one stands in. If there is none, the largest tile around it is painted at once.
   */
  choose({ visible, soon }: TilePlan): DrawnTile<T>[] {
    if (this.painted === 0) for (const place of visible) this.use(place);
    // Painting throws the tile away that was used longest ago. So first mark all that are planned, the least important
    // first. Otherwise a tile of this very picture could go, and then the next one, until all are painted again.
    const isLargest = ([, , level]: TilePlace) => level === TOP_LEVEL;
    for (const place of [...soon.filter((tile) => !isLargest(tile)).reverse(), ...soon.filter(isLargest), ...visible]) {
      if (this.has(place)) this.use(place);
    }
    const drawn = new Map<string, DrawnTile<T>>();
    for (const place of visible) {
      let shown = place;
      while (!this.has(shown) && !isLargest(shown)) shown = parentOf(shown);
      drawn.set(String(shown), { place: shown, content: this.use(shown), isStandIn: shown !== place });
    }
    const next = [...visible, ...soon].find((place) => !this.has(place));
    if (next) this.use(next);
    return [...drawn.values()];
  }

  /** Paints at most one tile of a picture that may be shown later. Returns whether all of them are painted. */
  getReady({ visible }: TilePlan): boolean {
    const missing = visible.filter((place) => !this.has(place));
    // Painting may throw the oldest tile away, so mark those that this picture needs.
    for (const place of visible) if (this.has(place)) this.use(place);
    if (missing[0]) this.use(missing[0]);
    return missing.length === 0;
  }

  /** Forgets a tile, so that it is painted anew when it is needed. */
  forget(place: TilePlace): void {
    const tile = this.tiles.get(String(place));
    if (tile) this.spare.push(tile.content);
    this.tiles.delete(String(place));
  }

  /** Takes everything out, so that it can be deleted. */
  empty(): T[] {
    const all = [...this.spare, ...[...this.tiles.values()].map(({ content }) => content)];
    this.spare.length = 0;
    this.tiles.clear();
    return all;
  }

  private has(place: TilePlace): boolean {
    return this.tiles.has(String(place));
  }

  private use(place: TilePlace): T {
    const key = String(place);
    let tile = this.tiles.get(key);
    if (!tile) {
      this.painted++;
      this.tiles.set(key, (tile = { content: this.paint(place, this.takeOld()), lastUsed: 0 }));
    }
    tile.lastUsed = this.uses++;
    return tile.content;
  }

  private takeOld(): T | undefined {
    if (this.spare.length > 0) return this.spare.pop();
    if (this.tiles.size < this.capacity) return undefined;
    const [key, tile] = [...this.tiles].reduce((a, b) => (a[1].lastUsed < b[1].lastUsed ? a : b));
    this.tiles.delete(key);
    return tile.content;
  }
}
