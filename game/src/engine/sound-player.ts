import { type Ear, hear } from "../core/hearing.ts";
import { seededRandom } from "../core/random.ts";
import { type SoundRecipe, synthesize } from "../core/synth.ts";

/** A sound that never stops. Without a place, it is heard everywhere. */
export interface SteadySound {
  readonly name: string;
  readonly at?: readonly [number, number];
}

const RATE = 32_000; // samples per second. The browser converts them for the speakers
const LOUDNESS = 0.7;
const VARY = 0.12; // share by which the pitch of a repeated sound changes, so that it does not tire the ear

/** Plays sounds that are described by numbers. Browsers allow this only after the player has clicked or typed. */
export class SoundPlayer {
  private readonly samples: ReadonlyMap<string, Float32Array<ArrayBuffer>>;
  private readonly steady: readonly SteadySound[];
  private readonly buffers = new Map<string, AudioBuffer>();
  private context: AudioContext | undefined;
  private output: AudioNode | undefined;
  private readonly placed: { readonly at: readonly [number, number]; readonly gain: GainNode; readonly pan: StereoPannerNode }[] = [];
  private ear: Ear;

  constructor(recipes: Readonly<Record<string, SoundRecipe>>, steady: readonly SteadySound[], ear: Ear) {
    // Computed while the game loads, so that the first click does not hold up the picture.
    this.samples = new Map(Object.entries(recipes).map(([name, recipe]) =>
      [name, synthesize(recipe, RATE, seededRandom(name.length))]));
    this.steady = steady;
    this.ear = ear;
  }

  /** Call this from a click or key press the first time. */
  async resume(): Promise<void> {
    if (!this.context) this.start((this.context = new AudioContext()));
    await this.context.resume();
  }

  async pause(): Promise<void> {
    await this.context?.suspend();
  }

  /** Moves the point where sounds are heard. */
  listenAt(ear: Ear): void {
    this.ear = ear;
    for (const { at, gain, pan } of this.placed) {
      const { loudness, side } = hear(ear, at);
      gain.gain.value = loudness;
      pan.pan.value = side;
    }
  }

  /** Plays a sound once. Nothing happens while the player is paused. */
  play(name: string, at: readonly [number, number]): void {
    const { context, output } = this;
    if (context?.state !== "running" || !output) return;
    const { source } = this.connect(context, output, name, at);
    source.playbackRate.value = 1 + (Math.random() * 2 - 1) * VARY;
    source.start();
  }

  private start(context: AudioContext): void {
    // Keeps many sounds at once from crackling.
    const limiter = context.createDynamicsCompressor(), volume = context.createGain();
    volume.gain.value = LOUDNESS;
    volume.connect(limiter).connect(context.destination);
    this.output = volume;
    for (const [name, samples] of this.samples) {
      const buffer = context.createBuffer(1, samples.length, RATE);
      buffer.copyToChannel(samples, 0);
      this.buffers.set(name, buffer);
    }
    for (const { name, at } of this.steady) {
      const { source, gain, pan } = this.connect(context, volume, name, at);
      if (at) this.placed.push({ at, gain, pan });
      source.loop = true;
      source.start();
    }
  }

  private connect(
    context: AudioContext, output: AudioNode, name: string, at?: readonly [number, number],
  ) {
    const buffer = this.buffers.get(name);
    if (!buffer) throw new Error(`There is no sound called "${name}"`);
    const { loudness, side } = at ? hear(this.ear, at) : { loudness: 1, side: 0 };
    const source = context.createBufferSource(), gain = context.createGain(), pan = context.createStereoPanner();
    source.buffer = buffer;
    gain.gain.value = loudness;
    pan.pan.value = side;
    source.connect(gain).connect(pan).connect(output);
    return { source, gain, pan };
  }
}
