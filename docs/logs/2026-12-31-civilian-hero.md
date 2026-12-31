# The civilian hero

- **Date:** 2026-12-31
- **Plan or task:** [L'Envers](../plans/lenvers.md), phase 1, step 3

## Changed

- A civilian replaces the warrior in the cemetery and in L'Envers: grey wool coat, yellow tuque and scarf, jeans, boots and gloves. The
  body is half man, half woman and of average build, because the story does not say yet who the hero is.
- The coat and the end of the scarf move as cloth. Each piece of cloth can now say how much the air holds it.
- Movements for standing, walking, running, sprinting and one leap for dodge and dash. The recorded runs take huge steps, so the
  sculpting tools shorten them while the feet stay on the ground.
- Walking, running and sprinting stay in step while they blend.
- A dash leaves pale traces of the body that break up into ash. They cost no extra draw call and cast no shadow.
- A game loads only the figures that its place names. Loading a third figure everywhere had pushed the first download over its limit of
  15 MB.

## Checked

- Types, 241 rule tests and 22 browser tests. New tests check that the right foot is down at each step, and that left and right always take
  turns from walking to sprinting.
- The renewed pictures by eye: the mausoleum, the gap, the overlook and the crossing show the new hero, and nothing else in them changed. The
  corner house was renewed because the gallery grew.

## Remaining

- How the movement and the coat look at full speed. Our tests draw only a few frames per second.
