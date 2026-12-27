# System: combat

- **Status:** Draft
- **Updated:** 2026-12-26
- **Pillar served:** none yet, because the game brief is not written. It serves phase 3 of the
  [engine plan](../../plans/custom-engine.md).
- **Depends on:** nothing

This describes one test fight without a story. A warrior fights fiends. It shows whether our engine can carry the game.
All numbers are assumptions until Matth has played.

## Purpose

Moving feels immediate. Each hit feels heavy. A crowd is dangerous when it surrounds the hero, and satisfying to
break up.

## Rules

### Moving

- The hero runs toward the mouse or finger while it is held. A short click sets a spot to run to.
- W, A, S, D, the arrow keys and a gamepad stick steer directly, as seen on the screen.
- Everyone follows the height of the land. Slopes and stairs do not change their speed. Land steeper than
  `steepest` in `fight.json` (0.6 metres up per metre) stops them like a wall. So does water deeper than `deepestWade`
  (0.45 metres).
- The hero slides along walls, and steps around a lamp or barrel that is in the way. It gives up on a spot that it cannot reach.

### Attacking

- A click on an enemy runs to it and strikes. Holding goes on until the enemy falls. Space and the
  first gamepad button strike the nearest enemy within reach, or straight ahead.
- A strike hits every enemy in a half circle in front of the hero, once.
- The hero stands still during a strike. A new wish to move cuts off the part after the hit.
- An enemy that is hit flashes and is pushed back. If its weapon is already raised, it stays and finishes its strike.
  Otherwise a hero who keeps striking would never be in danger.

### Enemies

- An enemy notices the hero, runs up and stops within reach. It raises its weapon for a moment that the player can
  see, then strikes. The hero avoids the strike by leaving its reach.
- Enemies keep apart from each other. At most 4 attack at once, and the others wait around the hero.

### Dying

- An enemy without health falls, and its body stays for a few seconds.
- When the hero falls, the fight starts again after 3 seconds.
- When all enemies have fallen, the hero heals and a new group comes after 5 seconds. This is only for the test fight.

## Numbers

Files in `game/content/balance/`. The wanted result: an enemy falls after 3 strikes, and a hero who only strikes loses
to 20 enemies, and one who steps away from raised weapons wins. Simulated players without a pause need 20 to 25 seconds.

| Value | Hero | Enemy |
| --- | --- | --- |
| Running speed | 4 m/s | 3 m/s |
| Health | 100 | 30 |
| Damage of a strike | 10 to 12 | 6 to 8 |
| Length of a strike | 0.55 s, hits after 0.22 s | 1.2 s, hits after 0.6 s |
| Reach | 1.7 m, 180 degrees | 1.3 m, 90 degrees |
| Pause between strikes | none | 2 to 3 s |
| Push of a hit | none | 0.6 m |

Worked example, for a hero who does nothing: 4 enemies attack at once. Each strikes about every 3.7 seconds, a strike of 1.2 seconds plus a pause of
2.5. That is 4 x 7 / 3.7 = 7.6 damage each second, so 100 health lasts 13 seconds.

## Edge cases

- Health never goes below 0. A dead enemy cannot be hit or strike, even if its strike had begun.
- When a hit lands at the same moment on both sides, both count.
- An enemy pushed against a wall stops there.
- After a pause or a very slow frame, the fight continues where it was. It never jumps ahead.

## Controls, interface, sound and effects

- Sounds: steps, swing, hit, enemy falling, hero hurt.
- A hit by the hero stops everything for 0.05 seconds. Every hit throws sparks and shakes the camera a little.
- A health bar for the hero, and a small one over an enemy that was hit.

## Acceptance criteria

- [x] The hero reaches full speed within 0.12 seconds and never passes through an obstacle
- [x] The hero covers the same distance at 30 and at 144 frames per second
- [x] One strike hits all enemies in front, each once, and none behind
- [x] An enemy falls after 3 strikes
- [x] A hero who only strikes loses to 20 enemies, and one who steps away from raised weapons wins
- [x] The hero can leave the reach of an enemy after it raises its weapon, by running
- [x] No more than 4 enemies attack at once
- [ ] With 20 enemies, the fight holds 60 frames per second at 1080p on Matth's computer
- [ ] Matth finds that the hits feel good

## Open questions

- Matth: does running feel right, or should it be faster?
- Matth: should holding the mouse button on an enemy keep striking? The assumption is yes.
