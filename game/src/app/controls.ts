/** What the player holds down at this moment. */
export interface Held {
  /** To the right and up on the screen, up to a length of 1. */
  readonly direction?: readonly [number, number];
  /** The point of the picture under the mouse or finger, from -1 to 1 to the right and up. */
  readonly point?: readonly [number, number];
  /** The mouse or finger was let go right after it was pressed. This shows once, together with the point. */
  readonly tapped?: boolean;
  /** The button or key for striking. In a place to explore, it dodges or dashes. */
  readonly strike?: boolean;
  /** Where the right mouse button was pressed. This shows once, together with `strike`. */
  readonly aim?: readonly [number, number];
  /** The button for the power of the place was pressed. This shows once. */
  readonly turn?: boolean;
  /** The button for reading and opening was pressed. This shows once. */
  readonly act?: boolean;
  readonly sprint?: boolean;
  /** Steps of the wheel or key since the last time. More is farther away. */
  readonly zoomSteps?: number;
  /** How hard a stick asks to go nearer or farther, from -1 to 1. */
  readonly zoomSpeed?: number;
}

const KEYS: Readonly<Record<string, readonly [number, number]>> = {
  KeyW: [0, 1], KeyA: [-1, 0], KeyS: [0, -1], KeyD: [1, 0],
  ArrowUp: [0, 1], ArrowLeft: [-1, 0], ArrowDown: [0, -1], ArrowRight: [1, 0],
};
const TURN = "KeyE", TURN_BUTTON = 2; // the third button of a gamepad
const ACT = "KeyF", ACT_BUTTON = 3; // the fourth button of a gamepad
const STRIKE = "Space", SPRINT = ["ShiftLeft", "ShiftRight"];
const ZOOM: Readonly<Record<string, number>> = { Equal: -1, NumpadAdd: -1, Minus: 1, NumpadSubtract: 1 };
const NOTCH = 100; // how much one step of a common mouse wheel counts in the browser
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
  private aim: readonly [number, number] | undefined;
  private zoomSteps = 0;
  private turned = false;
  private wasTurning = false;
  private acted = false;
  private wasActing = false;

  constructor(canvas: HTMLCanvasElement) {
    const find = ({ clientX, clientY }: MouseEvent) => {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      return [((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2] as const;
    };
    const place = (event: PointerEvent) => {
      this.point = find(event);
    };
    // Browsers report a second button of the mouse only here, not as another pointer.
    canvas.addEventListener("mousedown", (event) => {
      if (event.button === 1) {
        event.preventDefault(); // Some browsers would start to scroll.
        this.turn();
      }
      if (event.button !== 2) return;
      this.struck = true;
      this.aim = find(event);
    });
    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    canvas.addEventListener("wheel", ({ deltaY, deltaMode }) => {
      this.zoomSteps += deltaMode === 0 ? deltaY / NOTCH : Math.sign(deltaY);
    }, { passive: true });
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
    addEventListener("keydown", ({ code, ctrlKey, altKey, metaKey, repeat }) => {
      if (code === TURN && !repeat && !ctrlKey && !altKey && !metaKey) this.turn();
      if (code === ACT && !repeat && !ctrlKey && !altKey && !metaKey) this.act();
      if (code in ZOOM && !ctrlKey && !metaKey) this.zoomSteps += ZOOM[code]!;
      if ((code in KEYS || code === STRIKE || SPRINT.includes(code)) && !ctrlKey && !altKey && !metaKey) {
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

  /** Counts as a press of the button for the power. */
  turn(): void {
    this.turned = true;
  }

  /** Counts as a press of the button for reading and opening. */
  act(): void {
    this.acted = true;
  }

  /** A short click counts once, even when it began and ended between two frames. */
  read(): Held {
    const { point, tapped, aim, zoomSteps } = this, strike = this.struck || this.down.has(STRIKE) || isPressed(0);
    const sprint = SPRINT.some((key) => this.down.has(key)) || isPressed(7), zoomSpeed = readStick(2)?.[1] ?? 0;
    const isTurning = isPressed(TURN_BUTTON), turn = this.turned || (isTurning && !this.wasTurning);
    const isActing = isPressed(ACT_BUTTON), act = this.acted || (isActing && !this.wasActing);
    this.wasActing = isActing;
    this.wasTurning = isTurning;
    this.acted = this.turned = this.struck = false;
    this.aim = undefined;
    this.zoomSteps = 0;
    if (this.pointer === undefined) {
      this.point = undefined;
      this.tapped = false;
    }
    const direction = keyDirection(this.down) ?? readStick();
    return {
      ...(direction && { direction }), ...(point && { point, tapped }), ...(strike && { strike }), ...(aim && { aim }), ...(turn && { turn }), ...(act && { act }),
      ...(sprint && { sprint }), ...(zoomSteps !== 0 && { zoomSteps }), ...(zoomSpeed !== 0 && { zoomSpeed: -zoomSpeed }),
    };
  }
}

/** The left stick, or the right one from axis 2. */
function readStick(axis = 0): readonly [number, number] | undefined {
  for (const pad of navigator.getGamepads()) {
    const direction = pad && stickDirection(pad.axes[axis] ?? 0, pad.axes[axis + 1] ?? 0);
    if (direction) return direction;
  }
  return undefined;
}

export function isPressed(button: number): boolean {
  return navigator.getGamepads().some((pad) => pad?.buttons[button]?.pressed);
}
