# Ground that was painted again and again

- **Date:** 2026-12-31
- **Plan or task:** [L'Envers](../plans/lenvers.md), phase 1, the pauses in the speed test

## Why

With version 447db44, the cemetery path still paused on the Mac: 250 ms after 5.8 seconds, 200 ms after 7.3 and 217 ms
after 8.2. A fight had one pause of 267 ms, almost all of it on the processor.

## Found

- Three times near the overlook, one frame painted 40 or 41 ground tiles. Painting a tile throws the oldest one away when the
  memory is full. With the low camera, that could be a tile of the same picture. Drawing then painted it again, which threw
  the next one away, and so on. This happens on every computer, and faster ones only hide it better.
- The first hit in a fight waited for its shader. So did the first house that opened, the first pond and the first footprints.

## Changed

- `src/engine/tile-store.ts` decides which tiles stay, and can be tested without a screen. It marks every tile of the
  picture before it paints one. Drawing never paints.
- Before the first picture, the engine finishes every shader and draws once with those for hits and opened houses.

## Checked

- A new test walks the path to the overlook. With the old choice of tiles it fails, on both qualities.
- In the browser, the path now paints at most one ground tile in a frame after the start.
- The browser tests of the fight, the opened house and the walks failed before, because a shader was finished during play.
- All tests pass, and the approved pictures match without being renewed.

## Remaining

- Confirmed on a phone (Mali-G715) on 2026-12-31: the slowest frame in the cemetery took 34 ms. A laptop is still to come.
