# System: crossing between the worlds

- **Status:** Draft
- **Updated:** 2026-12-31
- **Pillar served:** the same place, changed
- **Depends on:** the path of the first look, in both worlds

This describes the crossing of the first look, at the mausoleum. All numbers are assumptions until Matth has tried it.

## Purpose

The player sees one place become the other, without a word of explanation. The picture keeps its framing, so the eye
finds the same door, angel and stones, and then sees what is wrong with them.

## Rules

- A place can name one spot where the hero crosses, and the place on the other side. Both worlds use the same map.
- Coming within `reach` of the spot starts the crossing. No key is needed, so it works with every kind of control.
- Time stops: the hero and the rain hang still. The other world spreads from the door over the still picture, with a pale,
  ragged edge. When it has reached the corners, time goes on and the player has control again.
- The hero keeps their spot, direction and speed, and the camera does not move.
- The hero can cross back. The spot works again only after they have gone `leave` metres away from it.
- The other world gets ready a little in every frame while the hero comes near, so the crossing itself does not wait.

## Numbers

`game/content/balance/crossing.json`:

| Value | Meaning | Now |
| --- | --- | --- |
| `length` | Seconds that time stands still | 1.8 |
| `leave` | Metres from the spot before it works again | 3 |
| `nearby` | Metres from the spot at which the other world gets ready | 45 |

The spot and its `reach` belong to the place, in `make-first-look.ts`.

Example: a hero who runs at 4 metres per second from the start of the path has about 8 seconds until the door. That is
about 240 frames at 30 per second. In the browser test the other world was ready before the hero reached the door.

## Edge cases

- The hero arrives before the other world is ready: what is missing is loaded at once, with a short stop.
- The window changes size during the crossing: the still picture no longer fits, so the new world shows at once.
- The player prefers reduced motion: the new world fades in evenly instead of spreading.
- A press or click during the crossing is forgotten.

## Controls, interface, sound and effects

- A low, soft swell sounds from the door. It is made from numbers, like every other sound.
- There is no prompt or text in the first look.

## Acceptance criteria

- [x] A test crosses with the keyboard alone, and back with the mouse alone
- [x] The hero stands on the same spot before and after
- [x] The hero who stays at the door does not cross back, and one who leaves and returns does
- [x] In a still picture halfway, both worlds show the same door in the same place
- [ ] Matth sees no stop when the other world appears

## Open questions

- Whether the story needs the player to do something at the door first, such as examining the carving. That waits for the
  interactions of phase 2.
