# System: turning the ground

- **Status:** Draft
- **Updated:** 2027-01-01
- **Pillar served:** the same place, changed
- **Depends on:** the [crossing](crossing.md), the [movement](movement.md) and both versions of the same map

The first power of the chapter. All numbers are assumptions until Matth has tried them.

## Purpose

The two worlds are two sides of one cloth. The hero turns over a round piece of it, and the other side lies there for a
moment. The player looks at an obstacle and asks: is it there on the other side as well?

## Rules

### Turning

- The power works only in places that allow it. For now that is L'Envers. A hero who walked there first has to
  [stand on both sides](ways.md#the-power-to-turn-the-ground).
- One press turns a circle of ground. Its middle lies `ahead` metres from the hero, in the direction that the player holds or
  that the hero faces. The hero always stands inside it.
- Inside the circle everything is as in the other world: ground, walls, trees, graves, lamps and light. What exists only on
  this side is gone, and what exists only on the other side stands in the way.
- The circle opens within `opens`, stays until `lasts`, and shrinks during the last `closes` seconds.
- It can be turned again `rest` seconds after the last time. Turning again before the old circle has closed replaces it.
- A dash over a gap works as always. A dash into the part of a gap that is turned over is not a miss, because there is ground.

### Draining a lamp

- While the power rests, the same press near a burning lamp drains it. The power is ready at once.
- The lamp stays dark for `relight` seconds, and so does the ground around it.
- A lamp of the other world that burns inside the circle counts as well.
- While the power is ready, a press near a lamp turns the ground and leaves the lamp alone.

### When the circle closes

- A hero who stands where this world has no free ground sinks as after a missed dash. They come back on the last ground
  that is free without the circle. Nothing is lost.
- So no place can trap the hero: the power always comes back by itself.

## Numbers

They live in `game/content/balance/turning.json`.

| Value | Now | Reason |
| --- | --- | --- |
| `radius` | 4.5 m | Covers a gap of 5 m from edge to edge |
| `ahead` | 3 m | Opens the way in front, and still holds the hero |
| `opens` | 0.45 s | Quick, but the eye can follow it |
| `lasts` | 8 s | The circle is 9 m wide and takes 2.5 s to cross at a run, so there is time to look |
| `closes` | 1.2 s | A clear warning |
| `rest` | 14 s | Long enough that a lamp is worth a detour |
| `reach` | 2.4 m | Nobody has to search for the exact spot |
| `relight` | 40 s | The dark spot is still there when the player looks back |

Example: a hero stands 0.5 m in front of a gap of 5 m and looks across. The circle reaches from 1.5 m behind them to
7.5 m ahead, so the far edge at 5.5 m lies inside it. They walk over in 1.5 seconds.

## Controls, interface, sound and effects

| Action | Mouse alone | Keyboard alone | Gamepad | Finger |
| --- | --- | --- | --- | --- |
| Turn, or drain a lamp | Wheel button, or the round button in the corner | E | Third button | The round button |

- The edge of the circle is a pale seam with stitches. It frays while the circle closes.
- A round button shows how soon the power is ready. It also works as a button.
- A short line of text names the key near the first obstacle, and near the first lamp that can be drained. Each goes away once used.
- Turning sounds like heavy cloth, draining like a breath, and a press that does nothing like a dull thud.

## The spots in the first look

1. A hedge of roots closes L'Envers across its whole width, behind the mausoleum. Only turning opens it.
2. The gap can be dashed over as before, or walked over.
3. A ring of roots beside the path holds a burning lamp. Turning leads in, and the lamp leads out again.

## Edge cases

- The other world is not loaded yet: it gets ready all the time in a place with this power. What is missing loads at once.
- Crossing at the mausoleum while a circle is open: the circle is gone on the other side, and the power rests as before.
- A wall that the circle cuts in half: the hero can walk where it is cut, and is stopped where it still stands.
- A press during a dash, a fall or the crossing does nothing.
- Reduced motion: the circle appears without growing.
- Rain and ash do not change inside the circle.

## Acceptance criteria

- [x] No way leads past the hedge without turning the ground, and a test passes it with the keyboard and the round button
- [x] A test walks over the gap without a dash, and does not fall
- [x] A hero who stays in the gap until the circle closes is back on safe ground within a second
- [x] A drained lamp makes the power ready, is dark in the picture, and burns again after `relight`
- [x] A hero who is locked into the ring of roots gets out, with the lamp at once or by waiting
- [x] Without a circle, the approved pictures of other places stay the same
- [x] With a circle, a frame stays below 500 draw calls
- [ ] Matth finds it fun, and a mid-range laptop keeps its speed

## Open questions

- Whether the player should aim the circle freely with the mouse. Recommended: not yet. One press without aiming works the
  same with every kind of control.
