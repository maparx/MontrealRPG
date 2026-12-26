/** What the player holds down at this moment. */
export interface Held {
  /** To the right and up on the screen, up to a length of 1. */
  readonly direction?: readonly [number, number];
  /** The point of the picture under the mouse or finger, from -1 to 1 to the right and up. */
  readonly point?: readonly [number, number];
  /** The mouse or finger was let go right after it was pressed. This shows once, together with the point. */
  readonly tapped?: boolean;
  /** The button or key for striking. */
  readonly strike?: boolean;
}

const KEYS: Readonly<Record<string, readonly [number, number]>> = {
  KeyW: [0, 1], KeyA: [-1, 0], KeyS: [0, -1], KeyD: [1, 0],
  ArrowUp: [0, 1], ArrowLeft: [-1, 0], ArrowDown: [0, -1], ArrowRight: [1, 0],
};
const STRIKE = "Space";
const TAP = 250; // milliseconds. A longer press is a hold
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
  private pressedAt = 0;
  private tapped = false;
  /** Remembers a key press that ended before the next frame. */
  private struck = false;

  constructor(canvas: HTMLCanvasElement) {
    const place = ({ clientX, clientY }: PointerEvent) => {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      this.point = [((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2];
    };
    canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || this.pointer !== undefined) return;
      this.pointer = event.pointerId;
      this.pressedAt = event.timeStamp;
      this.tapped = false;
      canvas.setPointerCapture(event.pointerId);
      place(event);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerId === this.pointer) place(event);
    });
    canvas.addEventListener("pointerup", ({ pointerId, timeStamp }) => {
      if (pointerId !== this.pointer) return;
      this.pointer = undefined;
      // Times of the events themselves, because a slow computer can draw several frames during a short click.
      this.tapped = timeStamp - this.pressedAt < TAP;
    });
    canvas.addEventListener("pointercancel", ({ pointerId }) => {
      if (pointerId === this.pointer) this.pointer = undefined;
    });
    // Physical places of keys, so that they also fit French keyboards.
    addEventListener("keydown", ({ code, ctrlKey, altKey, metaKey }) => {
      if ((code in KEYS || code === STRIKE) && !ctrlKey && !altKey && !metaKey) {
        this.down.add(code);
        if (code === STRIKE) this.struck = true;
      }
    });
    addEventListener("keyup", ({ code }) => this.down.delete(code));
    addEventListener("blur", () => {
      this.down.clear();
      this.pointer = undefined;
    });
  }

  /** A short click counts once, even when it began and ended between two frames. */
  read(): Held {
    const { point, tapped } = this, strike = this.struck || this.down.has(STRIKE) || readButton();
    this.struck = false;
    if (this.pointer === undefined) {
      this.point = undefined;
      this.tapped = false;
    }
    const direction = keyDirection(this.down) ?? readStick();
    return { ...(direction && { direction }), ...(point && { point, tapped }), ...(strike && { strike }) };
  }
}

function readStick(): readonly [number, number] | undefined {
  for (const pad of navigator.getGamepads()) {
    const direction = pad && stickDirection(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    if (direction) return direction;
  }
  return undefined;
}

function readButton(): boolean {
  return navigator.getGamepads().some((pad) => pad?.buttons[0]?.pressed);
}
