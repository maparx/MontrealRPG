---
name: build-kit-piece
description: Builds or changes a generated 3D piece, prop or house style for the city, such as a window, staircase, lamp, fence or triplex. Use when a place needs a building part or street object that the kit does not have. Not for downloaded models (add-asset).
---

# Build a kit piece

1. Look at `gallery.html` first. A new style of house is often enough: add a recipe to
   `game/content/models/triplexes.json` or `houses.json`, with no new code.
2. For something real, find its size and its years in a source, and add the source to `docs/reference/montreal.md`.
   Take facts from it, never drawings, photos or logos. Use the `montreal-world` skill.
3. Choose the cheapest way to make it:

   | It is | Build it in `game/src/models/` as |
   | --- | --- |
   | Boxes, rods, balls and blades | Parts of a model in `props.ts` |
   | A soft, worn or carved shape | A sculpted piece in `street-pieces.ts`, `plex-pieces.ts` or `building-pieces.ts`, then a model that uses it |
   | A new kind of house | A file like `triplex.ts` that puts pieces together |

4. Copy the closest existing piece and change it. Models use small units: `UNITS_PER_METRE` is one metre, and a storey,
   bay or stair must match its neighbours. Take colours from `palette.ts` and chance from `seededRandom`.
5. Snow is part of the winter model. Look at `season.ts` for what summer takes off, and check both seasons.
6. If it stops the hero, give a prop its radius in `game/content/models/obstacles.json`, and a house its `solids`.
7. Write a test in `game/tests/` for what must hold, such as stairs that end at the balcony.
8. Look at it: `npm run build`, then `gallery.html#name`, from near and far. Then stand it in a place next to the
   hero and a house. Is the size right? Does it float, shimmer or grow through something?
9. Finish with the `verify-game` skill. If the draw calls or the download came close to a budget in the plan, say so.
