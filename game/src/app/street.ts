import fightNumbers from "../../content/balance/fight.json";
import surfaces from "../../content/ground/surfaces.json";
import lamps from "../../content/looks/lamps.json";
import envers from "../../content/looks/envers.json";
import novemberDusk from "../../content/looks/november-dusk.json";
import seasons from "../../content/looks/seasons.json";
import summerEvening from "../../content/looks/summer-evening.json";
import underground from "../../content/looks/underground.json";
import undergroundEnvers from "../../content/looks/underground-envers.json";
import winterDay from "../../content/looks/winter-day.json";
import winterEvening from "../../content/looks/winter-evening.json";
import winterMorning from "../../content/looks/winter-morning.json";
import turningNumbers from "../../content/balance/turning.json";
import movementNumbers from "../../content/balance/movement.json";
import figures from "../../content/models/figures.json";
import obstacleSizes from "../../content/models/obstacles.json";
import montrealStreet from "../../content/places/montreal-street.json";
import streetCorner from "../../content/places/street-corner.json";
import { clipLength } from "../core/animation.ts";
import { type Picture, decodeFigure } from "../core/figure.ts";
import { type ModelPack, decodePack } from "../core/model-pack.ts";
import { type PlaceFile, type Placement, blockWildLand, readGround, standBuilding } from "../core/place.ts";
import { type Building, createSight } from "../core/sight.ts";
import { scatter } from "../core/scatter.ts";
import type { Vec3 } from "../core/matrix.ts";
import { landAt } from "../core/terrain.ts";
import { CELL, UNITS_PER_METRE } from "../core/units.ts";
import type { FigureSource } from "../engine/figure-field.ts";
import type { Camera, Detail } from "../engine/look.ts";
import { type FrameReport, type Place, Renderer, type World } from "../engine/renderer.ts";
import type { SteadySound } from "../engine/sound-player.ts";
import type { CrossingSpot } from "../rules/crossing.ts";
import type { Burst, Gap } from "../rules/explorer.ts";
import type { FightNumbers } from "../rules/fight.ts";
import type { Obstacles, Spot } from "../rules/obstacles.ts";
import type { StoryPlace } from "../rules/story.ts";
import type { Way } from "../rules/ways.ts";
import type { Look } from "./animate.ts";
import { CrossingOver } from "./crossing-over.ts";
import { type FightPlace, Game } from "./game.ts";
import type { Overlook } from "./overlook.ts";
import { type Gait, type StandIn, moveStandIn, standInFootprints } from "./stand-in.ts";

export const CAMERA: Camera = {
  target: [14.5, 11.5, 0.625], distance: 23, pitch: 0.93, yaw: Math.PI / 4, fieldOfView: 0.5,
};

/** Near the ground, with the horizon in view. */
export const LOW_CAMERA: Camera = { ...CAMERA, distance: 9, pitch: 0.16 };

/** Every model and figure of the game. */
export interface Models {
  readonly pack: ModelPack;
  readonly figures: Readonly<Record<string, FigureSource>>;
}

async function load(name: string): Promise<Response> {
  const response = await fetch(`${import.meta.env.BASE_URL}models/${name}`);
  if (!response.ok) throw new Error(`${name} did not load: ${response.status}`);
  return response;
}

const loadBytes = async (name: string) => (await load(`${name}.bin`)).arrayBuffer();

/** Light and weather. A place names one of them. */
const LOOKS = {
  "envers": envers, "november-dusk": novemberDusk, "underground": underground, "underground-envers": undergroundEnvers,
  "summer-evening": summerEvening, "winter-day": winterDay, "winter-evening": winterEvening, "winter-morning": winterMorning,
} as const;

/** A map with the people who start on it. */
export interface PlayableFile extends PlaceFile {
  /** Without it, the place has the light of a winter day. */
  readonly look?: keyof typeof LOOKS;
  /** The season of its models, when the place is not drawn up in winter. */
  readonly season?: Season;
  /** Where the camera lowers to show the distance. */
  readonly overlooks?: readonly Overlook[];
  /** The spot that leads to another place with the same map, where its door is, and the name of that place. */
  readonly crossing?: CrossingSpot & { readonly door: Spot; readonly to: string };
  /** What the button for quick movement does here, in a place to explore instead of to fight in. */
  readonly movement?: Burst;
  readonly gaps?: readonly Gap[];
  /** The hero can turn the ground here, which shows the other side of the crossing. A text names the key near `hint`. */
  readonly turning?: { readonly hint: Spot };
  /** What leads to places with another map. */
  readonly ways?: readonly Way[];
  /** What there is to read, open and hear. */
  readonly story?: StoryPlace;
  readonly hero: Start;
  readonly enemies?: { readonly figure: string; readonly at: readonly Spot[] };
  readonly standIns?: readonly StandIn[];
}

interface Start {
  readonly figure: string;
  readonly at: Spot;
  readonly turn: number;
}

export const STREET_CORNER = streetCorner as unknown as PlayableFile;

/** A residential street with triplexes. */
export const MONTREAL_STREET = montrealStreet as unknown as PlayableFile;

/** Winter is how places are drawn up. Each other season is an entry in `content/looks/seasons.json`. */
export type Season = keyof typeof seasons;
export const isSeason = (name: string | null): name is Season => name !== null && name in seasons;

/** The same place in another season: other light, ground and more plants. Load its models with `loadModels(season)`. */
export function changeSeason(file: PlayableFile, season: Season): PlayableFile {
  const { look, surfaces: replaced, plants } = seasons[season];
  const swap = (surface: string) => (replaced as Readonly<Record<string, string>>)[surface] ?? surface;
  const { legend, outside } = file.ground, { wildSurfaces, rules } = file.scatter;
  return {
    ...file, look: look as keyof typeof LOOKS,
    ground: {
      ...file.ground, outside: swap(outside), legend: Object.fromEntries(Object.entries(legend).map(([letter, name]) => [letter, swap(name)])),
    },
    scatter: {
      ...file.scatter, wildSurfaces: wildSurfaces.map(swap),
      rules: rules.map((rule) => (rule.where === "wild" ? { ...rule, perSquare: rule.perSquare * plants } : rule)),
    },
  };
}

/** 500 by 500 metres of streets, made by `src/tools/make-test-area.ts`. */
export async function loadTestArea(): Promise<PlayableFile> {
  const file = await (await load("test-area.json")).json() as PlaceFile;
  return { ...file, hero: { ...STREET_CORNER.hero, at: [203, 203] } };
}

/** One block of rue Fabre in the Plateau, made by `src/tools/make-plateau-block.ts` from the city's open data. */
export const loadPlateauBlock = async () => await (await load("plateau-block.json")).json() as PlayableFile;

/** A path in a cemetery in simple shapes, as it is in Montreal or in L'Envers. Made by `src/tools/make-first-look.ts`. */
export const loadFirstLook = async (world: "" | "-envers" = "") => await (await load(`first-look${world}.json`)).json() as PlayableFile;

/** The route of the chapter in plain shapes. Made by `make-underground.ts` and `make-mountain.ts` in `src/tools/`. */
const loadPlace = (name: string) => async () => await (await load(`${name}.json`)).json() as PlayableFile;

const draftKey = (place: string) => `draft-${place}`;

/** A place as the player changed it in the editor. It is kept in the browser, one for each place. */
export function loadDraft(place: string): PlayableFile | undefined {
  const text = localStorage.getItem(draftKey(place));
  return text === null ? undefined : JSON.parse(text) as PlayableFile;
}

export const keepDraft = (place: string, file: PlayableFile) => localStorage.setItem(draftKey(place), JSON.stringify(file));

/** Every place with a name. The game and the editor open them by it. */
export const PLACES: Readonly<Record<string, () => PlayableFile | Promise<PlayableFile>>> = {
  "street-corner": () => STREET_CORNER, "montreal-street": () => MONTREAL_STREET, "plateau-block": loadPlateauBlock,
  "test-area": loadTestArea, "first-look": () => loadFirstLook(), "first-look-envers": () => loadFirstLook("-envers"),
  "underground": loadPlace("underground"), "underground-envers": loadPlace("underground-envers"),
  "mountain": loadPlace("mountain"), "mountain-envers": loadPlace("mountain-envers"),
};

async function loadFigure(name: string): Promise<FigureSource> {
  const figure = decodeFigure(await loadBytes(name));
  // Keep the numbers exactly as they are in the file.
  const open = ({ bytes, type }: Picture) =>
    createImageBitmap(new Blob([bytes], { type }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const pictures = await Promise.all(
    Object.entries(figure.pictures).map(async ([kind, picture]) => [kind, await open(picture)] as const),
  );
  return { figure, pictures: Object.fromEntries(pictures) };
}

/** The names of the figures that a place shows. */
export const figuresIn = ({ hero, enemies, standIns = [] }: PlayableFile): readonly string[] =>
  [...new Set([hero, ...(enemies ? [enemies] : []), ...standIns].map(({ figure }) => figure))];

/** Loads every model of a season, and the figures with these names. */
export async function loadModels(season?: Season, names: readonly string[] = Object.keys(figures)): Promise<Models> {
  const [pack, ...sources] = await Promise.all([loadBytes(season ? seasons[season].models : "street").then(decodePack), ...names.map(loadFigure)]);
  return { pack, figures: Object.fromEntries(names.map((name, i) => [name, sources[i]!])) };
}

const CLOSED_GATE = "iron-gate", OPEN_GATE = "iron-gate-open";

/** Puts a map in the light and weather of the game. Gates come last in its list, and those in `opened` stand open. */
export function preparePlace({ pack, figures: sources }: Models, file: PlaceFile & Pick<PlayableFile, "look" | "story">, opened: readonly string[] = []): Place {
  const grid = readGround(file, (model) => pack.models[model]?.footprint);
  const placements = file.models.map(({ model, at, turn = 0 }) => {
    const { footprint } = pack.models[model] ?? {};
    if (!footprint) return { model, at, turn };
    const { origin, turn: quarters } = standBuilding(footprint, at, turn);
    return { model, at: origin, turn: quarters };
  });
  placements.push(...scatter(grid, file.scatter), ...(file.story?.gates ?? []).map(({ id, at, turn }) => ({ model: opened.includes(id) ? OPEN_GATE : CLOSED_GATE, at, turn })));
  return { grid, placements, water: file.water ?? [], surfaces, lamps, look: LOOKS[file.look ?? "winter-day"], figures: sources } as unknown as Place;
}

/** A place, and the one on the other side of its crossing. */
export interface Pair {
  /** The name of the place, in `PLACES`. */
  readonly name?: string;
  readonly file: PlayableFile;
  readonly across?: PlayableFile | undefined;
}

export interface Street {
  /** Sounds that never stop. */
  readonly steadySounds: readonly SteadySound[];
  readonly renderer: Renderer;
  /**
   * Draws the street with a figure that walks to and fro, as it is at this time in seconds. The same time always gives
   * the same picture, for tests and speed measurements. The size is in pixels.
   */
  draw(time: number, width: number, height: number): FrameReport;
  /** Starts a game with the hero on their first spot, or on another one. */
  startGame(withEnemies: boolean, at?: Spot, turn?: number): Game;
  /** Leads to the place on the other side, if there is one. */
  readonly crossing: CrossingOver | undefined;
  /** What leads to other maps from where the hero is now. */
  readonly ways: readonly Way[];
  /** Goes on in another place, and forgets this one. Gates that were opened before are open. */
  move(game: Game, pair: Pair, at: Spot, turn: number): void;
  /** The name of the place where the hero is, and its story. */
  readonly name: string;
  readonly story: StoryPlace;
  /** Opens a gate of the place where the hero is, for good. */
  openGate(id: string): void;
}

/** One place, or two that a crossing connects, with what the game needs to know about them. */
interface Opened {
  readonly here: FightPlace;
  readonly worlds: readonly World[];
  readonly steadySounds: readonly SteadySound[];
  readonly crossing?: CrossingOver;
}

export function openStreet(
  canvas: HTMLCanvasElement, models: Models, detail: Detail, file: PlayableFile = STREET_CORNER, camera = CAMERA, across?: PlayableFile, name = "", alreadyOpen: readonly string[] = [],
): Street {
  const opened = [...alreadyOpen], place = preparePlace(models, file, opened), renderer = new Renderer(canvas, models.pack, place, detail);
  const describe = (place: Place, { hero, enemies, overlooks, movement, gaps, ways, story }: PlayableFile, name = ""): FightPlace => ({
    at: hero.at, turn: hero.turn, enemies: enemies?.at ?? [], obstacles: findObstacles(models.pack, place),
    landAt: (x, y) => landAt(place.grid, x, y), isHidden: createSight(findBuildings(models.pack, place)), overlooks: overlooks ?? [],
    lamps: findLamps(models.pack, place),
    ...(movement && { movement }), ...(gaps && { gaps }), ...(ways && { ways }), ...(story && { story }), name,
  });
  /** `world` is where the renderer has already drawn up the place. */
  const open = ({ name, file, across }: Pair, place: Place, world: World): Opened => {
    const here = describe(place, file, name), steadySounds = findSteadySounds(models.pack, place, file);
    if (!file.crossing || !across?.crossing) return { here, worlds: [world], steadySounds };
    const other = preparePlace(models, across, opened), there = { ...describe(other, across, file.crossing.to), enemies: [] }, otherWorld = renderer.addWorld(other);
    const turn = (place: FightPlace, other: FightPlace, { turning }: PlayableFile) => ({ ...place, ...(turning && { turning: { ...turning, other, numbers: turningNumbers } }) });
    const first = turn(here, there, file);
    const crossing = new CrossingOver(
      renderer, { world, place: first, spot: file.crossing }, { world: otherWorld, place: turn(there, here, across), spot: across.crossing },
    );
    return { here: first, worlds: [world, otherWorld], steadySounds, crossing };
  };
  const hereNow = () => now.crossing?.current ?? now.here;
  let now = open({ name, file, across }, place, renderer.current);
  const standIns = (file.standIns ?? []).map((standIn) => {
    const { attack, walk } = models.figures[standIn.figure]!.figure.clips, { foot, clips } = figures.warrior;
    const { speed: walkSpeed, steps } = clips.walk;
    const gait: Gait = {
      attackLength: clipLength(attack!), walkLength: clipLength(walk!), walkSpeed, steps, foot,
    };
    return { standIn, gait };
  });
  return {
    renderer,
    get steadySounds() {
      return now.steadySounds;
    },
    get crossing() {
      return now.crossing;
    },
    get ways() {
      return hereNow().ways ?? [];
    },
    get name() {
      return hereNow().name ?? "";
    },
    get story() {
      return hereNow().story ?? {};
    },
    openGate(id) {
      const { obstacles, story: { gates = [] } = {} } = hereNow(), index = gates.findIndex((gate) => gate.id === id), { at } = gates[index]!;
      opened.push(id);
      const { placements } = renderer.current.place, number = placements.length - gates.length + index;
      renderer.swap(renderer.current, number, OPEN_GATE);
      // The list belongs to this street alone, and the rules look at it anew in every step.
      const round = obstacles.round as Round[], open = solidsOf(models.pack, { model: OPEN_GATE, at, turn: gates[index]!.turn });
      const closed = new Set(solidsOf(models.pack, { model: CLOSED_GATE, at, turn: gates[index]!.turn }).map((it) => String(it.at)));
      round.splice(0, round.length, ...round.filter((it) => !closed.has(String(it.at))), ...open);
    },
    draw(time, width, height) {
      const moment = {
        actors: standIns.map(({ standIn, gait }) => moveStandIn(standIn, gait, time)),
        footprints: standIns.flatMap(({ standIn, gait }) => standInFootprints(standIn, gait, time)),
      };
      return renderer.draw(camera, moment, time, width, height);
    },
    startGame(withEnemies, at, turn) {
      const { here } = now, start = { ...here, at: at ?? here.at, turn: turn ?? here.turn, enemies: withEnemies ? here.enemies : [] };
      const hero = findLook(models, file.hero.figure), looks = { hero, enemy: file.enemies ? findLook(models, file.enemies.figure) : hero };
      return new Game(start, fightNumbers as unknown as FightNumbers, movementNumbers, looks, camera);
    },
    move(game, pair, at, turn) {
      const { worlds } = now, place = preparePlace(models, pair.file, opened), world = renderer.addWorld(place);
      renderer.enter(world);
      for (const old of worlds) renderer.removeWorld(old);
      now = open(pair, place, world);
      game.move(now.here, at, turn);
    },
  };
}

function findLook(models: Models, name: string): Look {
  const { foot, clips: recipes } = figures[name as keyof typeof figures], { run } = recipes, { clips } = models.figures[name]!.figure;
  const own = { foot, figure: name, runLength: clipLength(clips["run"]!), runSpeed: run.speed, steps: run.steps };
  if (!("attack" in recipes)) {
    const { speed } = movementNumbers.run, at = { walk: speed / 3, run: speed, sprint: movementNumbers.sprint.speed };
    const paces = (["walk", "run", "sprint"] as const).map((clip) => ({
      clip, length: clipLength(clips[clip]!), speed: recipes[clip].speed, steps: recipes[clip].steps, at: at[clip],
    }));
    return { ...own, strikeAt: 0, attackLength: 0, flinches: false, paces };
  }
  return {
    ...own, strikeAt: recipes.attack.strike, attackLength: clipLength(clips["attack"]!), flinches: "hurt" in clips,
  };
}

/** Boxes around what can hide the hero: each building, and the leaves of each tree. */
function findBuildings(pack: ModelPack, { grid, placements }: Place): Building[] {
  return placements.flatMap(({ model, at: [x, y], turn }) => {
    const { footprint, pieces, crown } = pack.models[model]!;
    if (crown) {
      const [radius, low, high] = [crown.radius, crown.low, crown.high].map((value) => value / UNITS_PER_METRE) as unknown as Vec3;
      const land = landAt(grid, x, y);
      return [{ low: [x - radius, y - radius, land + low], high: [x + radius, y + radius, land + high] }];
    }
    if (!footprint) return [];
    const [wide, deep] = footprint.map((squares) => squares * CELL) as [number, number], c = Math.cos(turn), s = Math.sin(turn);
    const farX = x + wide * c - deep * s, farY = y + wide * s + deep * c; // the corner across from the origin
    const top = pieces.reduce((most, { at }) => Math.max(most, at[2]), 0) / UNITS_PER_METRE;
    const land = landAt(grid, x, y);
    return [{ low: [Math.min(x, farX), Math.min(y, farY), land], high: [Math.max(x, farX), Math.max(y, farY), land + top] }];
  });
}

type Round = Obstacles["round"][number];

/** The round things that stop a body at a placed model. */
function solidsOf(pack: ModelPack, { model, at, turn }: Placement): Round[] {
  const radius = (obstacleSizes as Readonly<Record<string, number>>)[model], c = Math.cos(turn), s = Math.sin(turn);
  const solids = (pack.models[model]!.solids ?? []).map((solid) => {
    const [x, y, size] = solid.map((value) => value / UNITS_PER_METRE) as unknown as Vec3;
    return { at: [at[0] + x * c - y * s, at[1] + x * s + y * c] as const, radius: size };
  });
  return radius === undefined ? solids : [{ at, radius }, ...solids];
}

function findObstacles(pack: ModelPack, { grid, placements, water }: Place): Obstacles {
  return { grid: blockWildLand(grid, water, fightNumbers), round: placements.flatMap((placement) => solidsOf(pack, placement)) };
}

/** Where lamps burn that the hero can drain. */
function findLamps(pack: ModelPack, { placements }: Place): Spot[] {
  return placements.filter(({ model }) => pack.models[model]!.lights.some(({ kind }) => kind === "lamp")).map(({ at }) => at);
}

/** The weather, and every lamp that makes a sound. */
function findSteadySounds(pack: ModelPack, { placements }: Place, { look = "winter-day" }: PlayableFile): SteadySound[] {
  const kinds = lamps as Readonly<Record<string, { readonly sound?: string }>>;
  const heard = placements.flatMap(({ model, at: [x, y] }) =>
    (pack.models[model]?.lights ?? []).flatMap(({ kind }): SteadySound[] => {
      const name = kinds[kind]?.sound;
      return name ? [{ name, at: [x, y] }] : [];
    }));
  return [{ name: LOOKS[look].sound }, ...heard];
}

/** The size in pixels of a picture that fills the canvas, but has no more pixels than the detail allows. */
export function pictureSize({ clientWidth, clientHeight }: HTMLCanvasElement, { mostPixels }: Detail): [number, number] {
  const scale = Math.min(devicePixelRatio, Math.sqrt(mostPixels / Math.max(1, clientWidth * clientHeight)));
  return [Math.max(16, Math.round(clientWidth * scale)), Math.max(16, Math.round(clientHeight * scale))];
}
