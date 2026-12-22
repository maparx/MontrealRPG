---
name: add-asset
description: Brings a 3D model, texture, animation, sound, music or font into the game and records its licence and credit. Use before adding, replacing or removing any asset that we did not make from scratch.
---

# Add an asset

The repository is public, so committing a file redistributes it to everyone.

1. Find the licence on the author's own page, not on a site that reposts the file. Open and read it.
2. Compare it with the allowed list in `docs/reference/assets.md`. If it is not listed, or it forbids
   redistribution or commercial use, do not commit the file. Ask Matth.
3. Look for recognizable brands, logos, real people or content from another game. A free licence from someone
   who does not own the content is worth nothing.
4. Check that the style fits the art direction document, if it exists.
5. Put it in `game/assets/third_party/<pack>/`, with the original licence file beside it. Import only the
   files that are used. Use lowercase names with underscores.
6. Add a row to `docs/reference/assets.md`: pack, author, source link, licence, credit text and date.
7. Check scale, orientation, materials and collision in the game, next to an existing object.
8. Run `python3 scripts/check_project.py`.

Our own work goes in `game/assets/original/`. For AI-generated files, record the tool and its usage terms in the
same table, and get Matth's agreement before the first use of each tool.
