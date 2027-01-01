# System: movement, dash and camera

- **Status:** Draft
- **Updated:** 2026-12-31
- **Pillar served:** exploring comes before fighting
- **Depends on:** the [crossing](crossing.md), and the walking rules of the test fight in [combat](combat.md)

All numbers are assumptions until Matth has tried them.

## Purpose

An ordinary person walks through a cemetery. Moving feels light and exact, never heroic. In L'Envers the hero discovers that
they can pass where nobody should, and the dash is the first sign that this place has changed them.

## Rules

### Moving

- The hero runs toward the mouse or in the direction of the keys, as in the test fight. Slopes, walls and lamps work the same way.
- A stick that is pushed a little makes the hero walk.
- Sprinting is faster and turns more slowly. It has no limit, because nothing hunts the player in this chapter.

### Dodge and dash

- One button does both. In Montreal it is a quick step aside. In L'Envers it is the dash.
- Both go in the direction the player holds, or toward the mouse, or straight ahead without either.
- Walls, fences, gates and roots stop both. A dash never passes a gate.
- A new dodge or dash waits for `rest` after the last one.

### Gaps

- A gap is a marked strip of a place that a body cannot walk into. Its edge stops the hero like a wall, so nobody falls by
  walking or sprinting.
- Each gap names the ground from which it can be crossed, and the landing on the other side. A pale light lies on the
  landing, also in the darkest stretch.
- A dash from that ground within `aim` of the landing always arrives on it. The player has to decide, not to measure.
- Any other dash into a gap is a miss. The hero sinks into the fog, the picture darkens briefly, and they stand on the last
  safe ground again. Nothing is lost, and they can try again at once.
- A gap narrower than a dodge does not exist, so a dodge never crosses one.

### Camera

- It follows the hero from above, always in the same direction, so the keys keep their meaning.
- The player zooms by hand. The game never changes that choice, and keeps it for the next visit.
- At an overlook the camera lowers with the hero's place, as it does today. It starts from the zoom of the player and returns to it.
- The picture never turns, shakes or moves ahead of the hero by itself.

## Numbers

They live in `game/content/balance/movement.json`. The gap itself belongs to the place, in `make-first-look.ts`.

| Value | Now | Reason |
| --- | --- | --- |
| Walking | 1.5 m/s | An unhurried person |
| Running, the normal speed | 3.6 m/s | The 90 metres of the first look take 25 seconds |
| Sprinting | 5.4 m/s | One and a half times as fast |
| From standing to full speed | 0.14 s | Answers at once, but has a little weight |
| Dodge | 1.8 m in 0.3 s | A step, not a roll |
| Dash | 5 m in 0.28 s | Clearly more than a person can do |
| `rest` | 0.5 s | Prevents crossing the map in dashes |
| Widest gap | 5 m | Far too wide to jump. The landings lie half a metre behind the edges, and a dash that is aimed at one always gets there |
| Start of a dash over a gap | 2.2 m around a landing | Nobody has to search for the exact spot |
| `aim` | 35 degrees to each side | A key press in one of eight directions is never more than 22.5 degrees off |
| Return after a miss | 0.9 s | Short enough to try again without annoyance |
| Zoom | 13 to 26 m, starts at 23 m | Near enough to see the coat, far enough to see the next lamp |

Example: the hero stands at a gap that lies 30 degrees to the right of straight up on the screen. The player holds W
and presses the dash button. The dash would go 30 degrees wrong, which is within 35, so the hero lands on the light.

## Controls, interface, sound and effects

| Action | Mouse alone | Keyboard alone | Gamepad |
| --- | --- | --- | --- |
| Run | Hold, or click a spot | W, A, S, D or arrows | Left stick |
| Sprint | Hold near the edge of the picture | Shift | Right trigger |
| Dodge or dash | Right click | Space | First button |
| [Turn the ground](turning.md) | Wheel button | E | Third button |
| Zoom | Wheel | + and - | Right stick, up and down |

- Space and the first button still strike in places that have enemies. The dodge waits for combat there.
- The hero lights up pale as the dash begins, and it has a soft sound of its own. Behind the hero, pale traces of the body
  break up into ash within half a second.
- The civilian has recorded movements for standing, walking, running and sprinting, and one leap for dodge and dash. The legs keep in
  step while the speed changes, and each footprint and sound falls where a foot comes down (`game/src/app/stride.ts`).
- On a wet path, on leaves and on stone the steps sound different. That comes with the final sounds.

## Edge cases

- Dash at a wall: the hero slides along it, or stops.
- Dash during a crossing: forgotten, because time stands still.
- Dash that starts during a dash: remembered for 0.15 s, then it follows as soon as `rest` allows.
- Two gaps in reach: the landing closest to the direction counts.
- Return after a miss: the last ground from which a dash was possible, facing the gap.
- Zoomed in at an overlook: the camera lowers from there and ends in the same view as always.
- A click on ground behind a gap: the hero runs to the edge and stops.

## Acceptance criteria

- [x] From standing, the hero reaches running speed within 0.2 seconds, at any frame rate
- [x] A dash in each of 32 directions around a gap lands on the light within `aim`, and misses outside it
- [x] A dash that is repeated against the mausoleum stays in front of its wall
- [x] After a miss, the hero stands on safe ground within a second and can dash again
- [x] Walking and sprinting along the edge of a gap for a minute never ends in a fall
- [x] A test crosses the gap with the keyboard alone, and back with the mouse alone
- [x] The landing is brighter than the ground around it in a still picture of the darkest stretch
- [x] The zoom stays after loading the page again
- [ ] Matth finds the movement light, and the first dash surprising

## Open questions

- Whether the hero can dash from the first step in L'Envers or learns it at the first gap. Recommended: from the first step,
  because the first look has only one gap. The full chapter can teach it in the wood.
