import en from "../../content/text/chapter.en.json";
import fr from "../../content/text/chapter.fr.json";
import numbers from "../../content/balance/story.json";
import type { Spot } from "../rules/obstacles.ts";
import { type Progress, SILENCE, type Speech, type StoryPlace, mark, stepSpeech, thingNear } from "../rules/story.ts";
import type { TextKey } from "./text.ts";

interface ChapterTexts {
  readonly finds: Readonly<Record<string, { readonly title: string; readonly text: string }>>;
  readonly voices: Readonly<Record<string, readonly string[]>>;
  readonly gates: Readonly<Record<string, string>>;
}

const TEXTS: Readonly<Record<"en" | "fr", ChapterTexts>> = { en, fr };

export interface StorySound {
  readonly name: "page" | "gate" | "refuse" | "speaker";
  readonly at: Spot;
}

const find = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;

/** Shows what can be read, opened and heard, and remembers it. */
export class Story {
  private readonly texts: ChapterTexts;
  private readonly label: (key: TextKey) => string;
  private readonly openGate: (id: string) => void;
  private readonly button = find<HTMLButtonElement>("act");
  private readonly page = find<HTMLDialogElement>("page");
  private readonly voice = find<HTMLElement>("voice");
  private speech: Speech = SILENCE;
  /** A short answer to a press, such as that a gate is locked. */
  private answer = { text: "", left: 0 };
  progress: Progress;

  /** `press` counts as the button for reading. */
  constructor(language: "en" | "fr", label: (key: TextKey) => string, progress: Progress, press: () => void, openGate: (id: string) => void) {
    this.texts = TEXTS[language];
    this.label = label;
    this.progress = progress;
    this.openGate = openGate;
    this.button.addEventListener("click", press);
    this.button.addEventListener("mousedown", (event) => event.preventDefault()); // Else the button keeps the focus, and the space bar presses it.
    this.page.querySelector("button")!.textContent = this.withKey("close");
    this.page.addEventListener("click", () => this.page.close());
  }

  /** Names the key as well, except on a phone. */
  private withKey(key: TextKey): string {
    return this.label(key) + (matchMedia("(pointer: coarse)").matches ? "" : " (F)");
  }

  /** Whether the hero has to wait, because the player reads. */
  get isStill(): boolean {
    return this.page.open;
  }

  /** Shows a short message. */
  say(key: TextKey): void {
    const text = this.label(key);
    this.answer = { text, left: Math.max(text.length / numbers.pace, numbers.shortest) };
  }

  /** Nothing more is said from the place before. */
  enter(): void {
    this.speech = SILENCE;
    this.answer.left = 0;
  }

  /** `press` is the button for reading. It also closes the page. Returns what can be heard. */
  advance(place: StoryPlace, hero: Spot, seconds: number, press: boolean): readonly StorySound[] {
    if (this.page.open) {
      if (press) this.page.close();
      return [];
    }
    const sounds: StorySound[] = [], near = thingNear(place, this.progress, hero, numbers.reach);
    const { speech, id } = stepSpeech(this.speech, place, this.progress, hero, (voice) => this.texts.voices[voice]!, seconds, numbers);
    if (id !== undefined) {
      this.progress = mark(this.progress, "heard", id);
      sounds.push({ name: "speaker", at: hero });
    }
    this.speech = speech;
    this.answer.left -= seconds;
    if (press && near) sounds.push({ name: "find" in near ? this.read(near.find.id) : this.open(near.gate), at: hero });
    this.show(near === undefined ? "" : "find" in near ? `${this.texts.finds[near.find.id]!.title} · ${this.withKey("read")}` : `${this.texts.gates[near.gate.id]} · ${this.withKey("openGate")}`);
    return sounds;
  }

  private read(id: string): StorySound["name"] {
    const { title, text } = this.texts.finds[id]!, { page } = this;
    page.querySelector("h2")!.textContent = title;
    page.querySelector("div")!.replaceChildren(...text.split("\n").map((line) => Object.assign(document.createElement("p"), { textContent: line })));
    page.showModal();
    this.progress = mark(this.progress, "found", id);
    return "page";
  }

  private open({ id, needs }: { readonly id: string; readonly needs?: string }): StorySound["name"] {
    const isLocked = needs !== undefined && !this.progress.found.includes(needs);
    this.say(isLocked ? "locked" : "unlocked");
    if (isLocked) return "refuse";
    this.progress = mark(this.progress, "opened", id);
    this.openGate(id);
    return "gate";
  }

  private show(prompt: string): void {
    const { button, voice, answer, speech } = this, said = answer.left > 0 ? answer.text : speech.lines[0] ?? "";
    button.hidden = prompt === "";
    if (button.textContent !== prompt) button.textContent = prompt;
    voice.classList.toggle("speaker", answer.left <= 0);
    voice.hidden = said === "";
    if (voice.textContent !== said) voice.textContent = said;
  }
}
