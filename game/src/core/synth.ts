import type { Random } from "./random.ts";

/** One ingredient of a sound: a tone, or noise of which only a part of the pitches is let through. */
export interface SoundLayer {
  readonly source: "sine" | "triangle" | "square" | "low noise" | "band noise" | "high noise";
  /** Hertz, at the start and at the end. A sound that loops uses the first only. */
  readonly pitch: readonly [number, number];
  /** For noise: how narrow the band is. 0.7 is wide, 5 whistles. */
  readonly sharpness?: number;
  /** Narrow noise needs more than a tone to be heard. Very loud peaks are rounded off. */
  readonly loudness: number;
  /** Seconds after the start of the sound. */
  readonly delay?: number;
  /** Seconds. A sound that loops lasts as long as its loop. */
  readonly length?: number;
  /** For a loop: slow rise and fall, a whole number of times in one loop, by a share of the pitch and loudness. */
  readonly sway?: { readonly times: number; readonly pitch: number; readonly loudness: number };
  /** For a loop: this many short bursts at random moments, instead of a steady sound. */
  readonly bursts?: number;
}

/** A sound described by numbers. */
export interface SoundRecipe {
  /** Seconds, for a sound that repeats without end. */
  readonly loop?: number;
  readonly layers: readonly SoundLayer[];
}

const ATTACK = 0.004, SEAM = 0.5; // seconds

/** Computes a sound: one number from -1 to 1 for each sample. */
export function synthesize(recipe: SoundRecipe, rate: number, random: Random): Float32Array<ArrayBuffer> {
  const { loop, layers } = recipe;
  const ends = layers.map(({ delay = 0, length = 0 }) => delay + length);
  const sound = new Float32Array(Math.ceil((loop ?? Math.max(...ends)) * rate));
  for (const layer of layers) {
    if (loop === undefined) addBurst(sound, layer, rate, random, (layer.delay ?? 0) * rate, layer.loudness);
    else if (layer.bursts === undefined) addSteady(sound, layer, rate, random);
    else {
      for (let i = 0; i < layer.bursts; i++) {
        const loudness = layer.loudness * (0.15 + 0.85 * random() ** 3);
        addBurst(sound, layer, rate, random, random() * sound.length, loudness, 0.7 + random() * 0.8);
      }
    }
  }
  return sound.map((value) => Math.tanh(value));
}

/** A sound that starts at once and dies away. What passes the end of a loop comes back at its start. */
function addBurst(
  sound: Float32Array, layer: SoundLayer, rate: number, random: Random, start: number, loudness: number, tune = 1,
): void {
  const { pitch: [from, to], length } = layer;
  if (!length) throw new Error("A short sound needs a length");
  const count = Math.floor(length * rate), next = createSource(layer, rate, random), first = Math.floor(start);
  for (let i = 0; i < count; i++) {
    const share = i / count, strength = Math.min(i / rate / ATTACK, 1) * (1 - share) * Math.exp(-4 * share);
    sound[(first + i) % sound.length]! += next(from * (to / from) ** share * tune) * strength * loudness;
  }
}

/** Fills a whole loop. Its end fades into what comes before its start, so the seam cannot be heard. */
function addSteady(sound: Float32Array, layer: SoundLayer, rate: number, random: Random): void {
  const { pitch: [pitch], loudness, sway } = layer, next = createSource(layer, rate, random);
  const seam = Math.min(Math.floor(SEAM * rate), sound.length);
  const { times, pitch: bend, loudness: swell } = sway ?? { times: 0, pitch: 0, loudness: 0 };
  for (let i = -seam; i < sound.length; i++) {
    const wave = Math.sin((i / sound.length) * Math.PI * 2 * times);
    const value = next(pitch * (1 + wave * bend)) * loudness * (1 + wave * swell);
    // The run-up lies over the last part of the loop and grows while that part fades.
    const grown = i < 0 ? (i + seam) / seam : (sound.length - i) / seam;
    sound[i < 0 ? i + sound.length : i]! += grown < 1 ? value * Math.sin((grown * Math.PI) / 2) : value;
  }
}

/** Returns a function that gives the next sample at a pitch. */
function createSource({ source, sharpness = 0.7 }: SoundLayer, rate: number, random: Random): (pitch: number) => number {
  if (source === "sine" || source === "triangle" || source === "square") {
    let turn = 0;
    return (pitch) => {
      turn = (turn + pitch / rate) % 1;
      if (source === "sine") return Math.sin(turn * Math.PI * 2);
      return source === "square" ? (turn < 0.5 ? 1 : -1) : 1 - 4 * Math.abs(turn - 0.5);
    };
  }
  // A state variable filter. It stays stable while its pitch moves.
  let one = 0, two = 0, g = 0, share = 0, count = 0;
  const damping = 1 / sharpness;
  return (pitch) => {
    // The pitch moves slowly, so following it every 32 samples is enough and much faster.
    if (count++ % 32 === 0) {
      g = Math.tan(Math.PI * Math.min(pitch / rate, 0.45));
      share = 1 / (1 + g * (g + damping));
    }
    const high = (random() * 2 - 1 - (damping + g) * one - two) * share;
    const band = g * high + one, low = g * band + two;
    one = g * high + band;
    two = g * band + low;
    return source === "low noise" ? low : source === "band noise" ? band * damping : high;
  };
}
