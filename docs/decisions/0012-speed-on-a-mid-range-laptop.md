# 0012: Judge speed on a recent mid-range laptop

- **Status:** Accepted
- **Date:** 2026-12-31
- **Decided by:** Matth

## Context

[Decision 0011](0011-speed-on-the-mac.md) judged speed on Matth's Mac. That computer is old, and Matth does not want it to
limit the look of the game. The detailed cemetery reaches 35 frames per second on it in Chrome at 1280 x 720, so there was
little room left for more detail.

## Decision

The reference is a recent mid-range laptop. Matth's Mac no longer decides what the game may show.

## Options rejected

- **Keep the Mac:** its graphics chip would decide how rich every place can be.

## Consequences

- The numbers of decision 0011 stay until we can measure on such a laptop: a stable 30 frames per second at 1280 x 720, in
  Firefox and Chrome, with the same limits for slow frames. A larger picture or a higher rate can follow a measurement.
- Nobody has measured the game on a laptop of this kind yet. Results from the Mac show whether a change made the game
  slower, and nothing more.
- The limits on draw calls and on the size of the download stay.
- Phones stay a bonus.

## Reconsider if

- A measurement on a mid-range laptop shows much more or much less room than expected.
