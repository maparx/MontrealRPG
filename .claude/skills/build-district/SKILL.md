---
name: build-district
description: Lays out a street, block or district of the game, from the city's open data or by hand, and changes places in the district editor. Use when making a new place or moving, adding or removing houses, trees, lamps and ground.
---

# Build a district

Read `docs/reference/montreal.md`, `docs/design/` and the `montreal-world` skill for the period and tone. Use
`level-design` for where the player goes. A whole new district changes the scope, so it needs Matth's agreement and a plan.

## Start the layout

- **From a real street:** `python3 scripts/import_city_block.py` copies its lots and trees into `game/content/maps/`. Use the
  city's data service only. Record the command, date and credit in `docs/reference/montreal.md`. Then turn lots into houses with
  a file like `game/src/tools/make-plateau-block.ts`.
- **By hand:** copy a file in `game/content/places/`. `docs/reference/engine.md` explains its parts.

Name the place in `PLACES` in `game/src/app/street.ts`. To open it in the editor, also add it to `TITLES` in
`game/src/tools/editor.ts`, with a title in French and English.

## Change it in the editor

Open `editor.html?place=name`. "Save as a file" downloads the place. Put that file in `game/content/places/`, and
compare it with the version before.

A place that a script lays out has no file there. Repeat a small change in the script. After large changes by hand, let `PLACES`
open the saved file, and remove the script's output, so that only one of them counts.

## Check it

1. Keep things apart by how far they reach at every height, not by where they stand. Branches, balconies, stairs
   and roofs count. Test this, as in `game/tests/plateau-block.test.ts`.
2. Buildings stand on level ground, and the hero starts on a free square.
3. The camera looks from one side. Tall houses on the near side hide the street, so keep them low or farther away.
4. Walk through all of it with `?place=name&peaceful`, and look at it in winter and with `&season=summer`.
5. Houses next to each other differ, but belong to the same street. Lamps light the way the player should take.
6. Finish with the `verify-game` skill, and ask Matth to look at it before calling the look approved.
