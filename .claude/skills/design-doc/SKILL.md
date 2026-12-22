---
name: design-doc
description: Writes or revises a creative or game system document in docs/design, such as the game brief, world, story, art direction, combat, loot or enemies. Use before building a game system or when the design changes.
---

# Design document

1. Read `docs/design/README.md`, the game brief and every document this one depends on.
2. Choose the template: `docs/templates/game-brief.md` for the brief, `docs/templates/system-design.md` for a
   game system. World, story and art direction documents are free-form.
3. Save systems in `docs/design/systems/<name>.md` and the rest in `docs/design/<name>.md`.
4. Fill in what Matth has said or approved. Put real choices about direction to them as questions with a
   recommendation. Decide small details yourself and mark them as assumptions.
5. For numbers, start from the result you want (seconds to defeat an enemy, minutes per level), then derive
   the formula. Include one worked example.
6. Describe what happens at the edges: zero, maximum, two effects at once, death during an action.
7. Write acceptance criteria that a test or a player can check.
8. Check it against the brief. If it serves no pillar, say so and propose cutting it.
9. Add it to the table in `docs/design/README.md`.

Status moves from `Draft` to `Approved` only when Matth agrees. Use `montreal-world` for anything about the
city, its people or its language.
