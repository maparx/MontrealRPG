import {
  type Models, PLACES, type PlayableFile, keepDraft, loadDraft, loadModels, pictureSize, preparePlace,
} from "../app/street.ts";
import { type TextKey, chooseLanguage, text } from "../app/text.ts";
import { type Vec3, project } from "../core/matrix.ts";
import type { GroundGrid } from "../core/place.ts";
import { landAt } from "../core/terrain.ts";
import { CELL } from "../core/units.ts";
import { GraphicsUnavailableError } from "../engine/gl.ts";
import { type Camera, HIGH_DETAIL, LOW_DETAIL } from "../engine/look.ts";
import { Renderer } from "../engine/renderer.ts";
import { type View, createView, pointOnGround } from "../engine/view.ts";
import {
  type Box, History, type Spot, addThing, boxAround, checkPlace, findHit, paintGround, removeThing, replaceThing, snap, turnThing,
  writePlace,
} from "./edit-place.ts";

// Changes a place while looking at it in the light of the game. The rules are in `edit-place.ts`.

const language = chooseLanguage(navigator.languages);
const say = (key: TextKey) => text(language, key);
const find = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const canvas = find<HTMLCanvasElement>("#view"), marks = find<SVGElement>("#marks"), outline = find<SVGPathElement>("#marks path");
const status = find<HTMLElement>("#status"), message = find<HTMLElement>("#message");
const placeList = find<HTMLSelectElement>("#place"), brushList = find<HTMLSelectElement>("#brush"), modelList = find<HTMLSelectElement>("#model");
const button = (id: string) => find<HTMLButtonElement>(`#${id}`);
const detail = matchMedia("(pointer: coarse)").matches ? LOW_DETAIL : HIGH_DETAIL;

const NEAREST = 12, FARTHEST = 60; // metres from the camera to the middle of the picture
const TITLES: Readonly<Record<string, TextKey>> = {
  "street-corner": "streetCorner", "montreal-street": "montrealStreet", "plateau-block": "plateauBlock",
};
const OWN_FILE = "own-file"; // the name of a place that the player opened from a file
const EDGES = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

/** What the pointer is doing since it went down. */
type Drag =
  | { readonly kind: "look"; readonly from: Spot }
  | { readonly kind: "move"; readonly index: number; readonly offset: Spot; at?: Spot }
  | { readonly kind: "paint"; readonly squares: Map<string, Spot> };

class Editor {
  private readonly models: Models;
  private readonly name: string;
  /** The place without any change, if the game has it. */
  private readonly original: PlayableFile | undefined;
  private readonly renderer: Renderer;
  private readonly history: History;
  private grid: GroundGrid;
  private boxes: readonly Box[] = [];
  private selected = -1;
  private drag: Drag | undefined;
  private camera: Camera;

  constructor(models: Models, name: string, file: PlayableFile, original: PlayableFile | undefined) {
    this.models = models;
    this.name = name;
    this.original = original;
    this.history = new History(file);
    this.grid = checkPlace(models.pack, file);
    this.renderer = new Renderer(canvas, models.pack, preparePlace(models, file), detail);
    this.camera = { target: [...file.hero.at, 0], distance: 34, pitch: 1, yaw: Math.PI / 4, fieldOfView: 0.5 };
    this.refresh();
    this.listen();
    requestAnimationFrame(this.frame);
  }

  private get file(): PlayableFile {
    return this.history.now;
  }

  private get view(): View {
    return createView(this.camera, canvas.clientWidth / canvas.clientHeight);
  }

  /** Shows the place as it is now, after a change or an undo. */
  private show(): void {
    this.grid = checkPlace(this.models.pack, this.file);
    this.renderer.change(preparePlace(this.models, this.file));
    if (this.selected >= this.file.models.length) this.selected = -1;
    this.refresh();
    try {
      keepDraft(this.name, this.file);
    } catch {
      this.report("draftNotKept");
    }
  }

  private refresh(): void {
    this.boxes = this.file.models.map((thing) => boxAround(this.models.pack, this.grid, thing));
    brushList.replaceChildren(new Option(say("selectThings"), ""), ...Object.entries(this.file.ground.legend)
      .map(([letter, name]) => new Option(name, letter, false, letter === brushList.value)));
    const thing = this.file.models[this.selected];
    status.textContent = thing ? `${thing.model}: ${thing.at.map((value) => value.toFixed(2)).join(", ")}` : say("nothingSelected");
    button("turn").disabled = button("remove").disabled = !thing;
    button("undo").disabled = !this.history.canUndo;
    button("startOver").disabled = !this.original;
    button("redo").disabled = !this.history.canRedo;
    canvas.dataset.things = String(this.file.models.length);
  }

  private report(key: TextKey): void {
    status.textContent = say(key);
  }

  private isPossible(file: PlayableFile): boolean {
    try {
      checkPlace(this.models.pack, file);
      return true;
    } catch {
      return false;
    }
  }

  private tryChange(file: PlayableFile, selected = this.selected): void {
    if (!this.isPossible(file)) {
      this.report("doesNotFit");
      return;
    }
    this.history.change(file);
    this.selected = selected;
    this.show();
  }

  private pointAt({ clientX, clientY }: PointerEvent): { ground: Spot | undefined; through: Vec3 } {
    const { left, top, width, height } = canvas.getBoundingClientRect(), { view } = this;
    const point = [((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2] as const;
    return {
      ground: pointOnGround(view, point, (x, y) => landAt(this.grid, x, y)), through: project(view.inverse, [...point, 1]),
    };
  }

  private press(event: PointerEvent): void {
    if (event.button !== 0 || this.drag) return;
    const { ground, through } = this.pointAt(event);
    if (!ground) return;
    canvas.setPointerCapture(event.pointerId);
    if (brushList.value !== "") {
      this.drag = { kind: "paint", squares: new Map() };
      this.move(event);
      return;
    }
    const index = findHit(this.boxes, this.view.eye, through), before = this.selected;
    this.selected = index;
    this.refresh();
    // Only something that was selected before moves, so a click or a drag across the map never moves a house by accident.
    if (index >= 0 && index === before) {
      const { at } = this.file.models[index]!;
      this.drag = { kind: "move", index, offset: [at[0] - ground[0], at[1] - ground[1]] };
    } else this.drag = { kind: "look", from: ground };
  }

  private move(event: PointerEvent): void {
    const { drag } = this, { ground } = this.pointAt(event);
    if (!drag || !ground) return;
    if (drag.kind === "look") {
      const [x, y] = this.camera.target;
      this.lookAt(x + drag.from[0] - ground[0], y + drag.from[1] - ground[1]);
    } else if (drag.kind === "move") {
      const { model } = this.file.models[drag.index]!;
      drag.at = snap(this.models.pack, model, [ground[0] + drag.offset[0], ground[1] + drag.offset[1]]);
    } else {
      const square = [Math.floor(ground[0] / CELL), Math.floor(ground[1] / CELL)] as const;
      drag.squares.set(String(square), square);
    }
  }

  private release(): void {
    const { drag } = this;
    this.drag = undefined;
    if (drag?.kind === "move" && drag.at) {
      const thing = this.file.models[drag.index]!;
      if (String(drag.at) !== String(thing.at)) this.tryChange(replaceThing(this.file, drag.index, { ...thing, at: drag.at }));
    } else if (drag?.kind === "paint") this.tryChange(paintGround(this.file, [...drag.squares.values()], brushList.value));
  }

  private lookAt(x: number, y: number): void {
    const inside = (value: number, squares: number) => Math.min(Math.max(value, 0), squares * CELL);
    this.camera = { ...this.camera, target: [inside(x, this.grid.width), inside(y, this.grid.depth), 0] };
  }

  private add(): void {
    const [x, y] = this.camera.target, model = modelList.value, [wide, deep] = this.models.pack.models[model]!.footprint ?? [0, 0];
    const at = snap(this.models.pack, model, [x - (wide * CELL) / 2, y - (deep * CELL) / 2]);
    this.tryChange(addThing(this.file, { model, at, turn: 0 }), this.file.models.length);
  }

  private turn(): void {
    const thing = this.file.models[this.selected];
    if (thing) this.tryChange(replaceThing(this.file, this.selected, turnThing(this.models.pack, thing)));
  }

  private remove(): void {
    if (this.selected >= 0) this.tryChange(removeThing(this.file, this.selected), -1);
  }

  private step(way: "undo" | "redo"): void {
    if (way === "undo" ? !this.history.canUndo : !this.history.canRedo) return;
    this.history[way]();
    this.show();
  }

  private save(): void {
    const link = document.createElement("a"), address = URL.createObjectURL(new Blob([writePlace(this.file)], { type: "application/json" }));
    link.href = address;
    link.download = `${this.name}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(address), 1000);
  }

  private async openFile(file: File): Promise<void> {
    try {
      const place = JSON.parse(await file.text()) as PlayableFile;
      checkPlace(this.models.pack, place);
      preparePlace(this.models, place);
      if (!(place.hero.figure in this.models.figures)) throw new RangeError("There is no such hero");
      keepDraft(OWN_FILE, place);
    } catch {
      this.report("notAPlace");
      return;
    }
    openPlace(OWN_FILE);
  }

  private listen(): void {
    canvas.addEventListener("pointerdown", (event) => this.press(event));
    canvas.addEventListener("pointermove", (event) => this.move(event));
    canvas.addEventListener("pointerup", () => this.release());
    canvas.addEventListener("pointercancel", () => (this.drag = undefined));
    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      const distance = Math.min(Math.max(this.camera.distance * Math.exp(event.deltaY * 0.001), NEAREST), FARTHEST);
      this.camera = { ...this.camera, distance };
    }, { passive: false });
    button("add").addEventListener("click", () => this.add());
    button("turn").addEventListener("click", () => this.turn());
    button("remove").addEventListener("click", () => this.remove());
    button("undo").addEventListener("click", () => this.step("undo"));
    button("redo").addEventListener("click", () => this.step("redo"));
    button("startOver").addEventListener("click", () => this.original && this.tryChange(this.original, -1));
    button("save").addEventListener("click", () => this.save());
    button("play").addEventListener("click", () => {
      keepDraft(this.name, this.file);
      window.open(`./?place=${this.name}&draft&peaceful`);
    });
    const file = find<HTMLInputElement>("#file");
    button("open").addEventListener("click", () => file.click());
    file.addEventListener("change", () => {
      if (file.files?.[0]) void this.openFile(file.files[0]);
      file.value = "";
    });
    addEventListener("keydown", (event) => {
      const { code, key, ctrlKey, metaKey, shiftKey, target } = event;
      if (target instanceof HTMLSelectElement || this.drag) return;
      const letter = key.toLowerCase(), command = ctrlKey || metaKey;
      if (command && (letter === "y" || (letter === "z" && shiftKey))) this.step("redo");
      else if (command && letter === "z") this.step("undo");
      else if (!command && letter === "r") this.turn();
      else if (code === "Delete" || code === "Backspace") this.remove();
      else return;
      event.preventDefault();
    });
  }

  /** Lines around the selected thing, or around the squares under the brush. */
  private drawMarks(): void {
    const { drag } = this, view = this.view, boxes: Box[] = [];
    let isWrong = false;
    if (drag?.kind === "paint") {
      for (const [x, y] of drag.squares.values()) {
        const land = landAt(this.grid, x * CELL, y * CELL);
        boxes.push({ low: [x * CELL, y * CELL, land], high: [(x + 1) * CELL, (y + 1) * CELL, land] });
      }
    } else if (this.selected >= 0) {
      const thing = this.file.models[this.selected]!, moved = drag?.kind === "move" && drag.at ? { ...thing, at: drag.at } : thing;
      if (moved !== thing) isWrong = !this.isPossible(replaceThing(this.file, this.selected, moved));
      boxes.push(boxAround(this.models.pack, this.grid, moved));
    }
    const { clientWidth, clientHeight } = canvas;
    outline.setAttribute("d", boxes.flatMap(({ low, high }) => {
      const corners = Array.from({ length: 8 }, (_, i) => {
        const [x, y] = project(view.matrix, [i & 1 ? high[0] : low[0], i & 2 ? high[1] : low[1], i & 4 ? high[2] : low[2]]);
        return `${(((x + 1) / 2) * clientWidth).toFixed(1)} ${(((1 - y) / 2) * clientHeight).toFixed(1)}`;
      });
      return EDGES.map(([a, b]) => `M${corners[a]}L${corners[b]}`);
    }).join(""));
    marks.classList.toggle("wrong", isWrong);
  }

  private readonly frame = (milliseconds: number) => {
    const { hero } = this.file, time = milliseconds / 1000;
    const actors = [{ id: "hero", figure: hero.figure, at: hero.at, turn: hero.turn, motions: [{ clip: "idle", time, weight: 1 }] }];
    const { drawCalls } = this.renderer.draw(this.camera, { actors, footprints: [] }, time, ...pictureSize(canvas, detail));
    canvas.dataset.drawCalls = String(drawCalls);
    this.drawMarks();
    requestAnimationFrame(this.frame);
  };
}

/** Loads the page again, because the engine draws one map at a time. */
const openPlace = (name: string) => location.assign(`?place=${name}`);

/** The changes that were kept, unless the game no longer has something that they use. */
function readDraft({ pack }: Models, name: string): PlayableFile | undefined {
  try {
    const draft = loadDraft(name);
    if (draft) checkPlace(pack, draft);
    return draft;
  } catch {
    return undefined;
  }
}

async function start(): Promise<void> {
  const names = Object.keys(TITLES), wanted = new URLSearchParams(location.search).get("place") ?? "", own = loadDraft(OWN_FILE);
  const name = names.includes(wanted) || (own && wanted === OWN_FILE) ? wanted : names[0]!;
  const [models, original] = await Promise.all([loadModels(), PLACES[name]?.()]);
  modelList.replaceChildren(...Object.keys(models.pack.models).sort().map((model) => new Option(model)));
  placeList.replaceChildren(...names.map((place) => new Option(say(TITLES[place]!), place)), ...(own ? [new Option(say("ownFile"), OWN_FILE)] : []));
  placeList.value = name;
  placeList.addEventListener("change", () => openPlace(placeList.value));
  new Editor(models, name, readDraft(models, name) ?? original ?? await PLACES[names[0]!]!(), original);
}

document.documentElement.lang = language;
document.title = say("editor");
document.body.className = "editor";
for (const label of document.querySelectorAll<HTMLElement>("[data-text]")) label.textContent = say(label.dataset["text"] as TextKey);
try {
  await start();
} catch (error) {
  message.textContent = say(error instanceof GraphicsUnavailableError ? "graphicsUnavailable" : "loadingFailed");
  message.hidden = false;
  if (!(error instanceof GraphicsUnavailableError)) throw error;
}
