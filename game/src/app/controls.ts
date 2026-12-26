/** What the player holds down at this moment. */
export interface Held {
  /** To the right and up on the screen, up to a length of 1. */
  readonly direction?: readonly [number, number];
  /** The point of the picture under the mouse or finger, from -1 to 1 to the right and up. */
  readonly point?: readonly [number, number];
}

const KEYS: Readonly<Record<string, readonly [number, number]>> = {
  KeyW: [0, 1], KeyA: [-1, 0], KeyS: [0, -1], KeyD: [1, 0],
  ArrowUp: [0, 1], ArrowLeft: [-1, 0], ArrowDown: [0, -1], ArrowRight: [1, 0],
};
const DEAD_ZONE = 0.2; // how far a stick can rest from its middle

/** The direction of the keys that are down. Opposite keys cancel out, and slanted is not faster than straight. */
export function keyDirection(down: Iterable<string>): readonly [number, number] | undefined {
  let x = 0, y = 0;
  for (const code of down) {
    x += KEYS[code]?.[0] ?? 0;
    y += KEYS[code]?.[1] ?? 0;
  }
  [x, y] = [Math.sign(x), Math.sign(y)];
  const length = Math.hypot(x, y);
  return length > 0 ? [x / length, y / length] : undefined;
}

/** A gamepad stick, whose `y` points down. */
export function stickDirection(x: number, y: number): readonly [number, number] | undefined {
  const length = Math.hypot(x, y);
  if (length < DEAD_ZONE) return undefined;
  const strength = Math.min((length - DEAD_ZONE) / (0.95 - DEAD_ZONE), 1);
  return [(x / length) * strength, (-y / length) * strength];
}

/** Listens to the mouse, a finger, the keyboard and a gamepad. */
export class Controls {
  private readonly down = new Set<string>();
  private point: readonly [number, number] | undefined;
  private pointer: number | undefined;

  constructor(canvas: HTMLCanvasElement) {
    const place = ({ clientX, clientY }: PointerEvent) => {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      this.point = [((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2];
    };
    canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || this.pointer !== undefined) return;
      this.pointer = event.pointerId;
      canvas.setPointerCapture(event.pointerId);
      place(event);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerId === this.pointer) place(event);
    });
    const release = ({ pointerId }: PointerEvent) => {
      if (pointerId === this.pointer) this.pointer = undefined;
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    // Physical places of keys, so that they also fit French keyboards.
    addEventListener("keydown", ({ code, ctrlKey, altKey, metaKey }) => {
      if (code in KEYS && !ctrlKey && !altKey && !metaKey) this.down.add(code);
    });
    addEventListener("keyup", ({ code }) => this.down.delete(code));
    addEventListener("blur", () => {
      this.down.clear();
      this.pointer = undefined;
    });
  }

  /** A short click counts once, even when it began and ended between two frames. */
  read(): Held {
    const point = this.point;
    if (this.pointer === undefined) this.point = undefined;
    const direction = keyDirection(this.down) ?? readStick();
    return { ...(direction && { direction }), ...(point && { point }) };
  }
}

function readStick(): readonly [number, number] | undefined {
  for (const pad of navigator.getGamepads()) {
    const direction = pad && stickDirection(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    if (direction) return direction;
  }
  return undefined;
}
