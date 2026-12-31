# 0011: Judge speed on Matth's Mac

- **Status:** Superseded by [0012](0012-speed-on-a-mid-range-laptop.md), which keeps its numbers
- **Date:** 2026-12-30
- **Decided by:** Matth

## Context

[Decision 0007](0007-keep-custom-engine.md) kept our engine, judged speed on a phone and dropped the measurement on a
computer. The speed test on Matth's computer then showed 17 frames per second on the quiet street at 1600 x 900. The
brief for L'Envers names a Mac with an Intel Core i5, UHD Graphics 617 and 8 GB of memory as the target.

## Decision

The game holds a stable 30 frames per second at 1280 x 720 on that Mac, in Firefox and Chrome. Phones are a bonus.

## Options rejected

- **Keep judging on the phone:** it is faster than the Mac, so it hides the problem.
- **60 frames per second at 1080p:** far out of reach for this graphics card.

## Consequences

- This replaces the parts of decisions 0005 and 0007 about phones and the computer. The choice of engine stays.
- A two-minute walk needs a median of at least 30 frames per second. 95% of frames take 34 ms or less, 99% take 50 ms or
  less, and every pause above 100 ms is explained. Ten minutes of play do not slow it down.
- If a scene misses this, simplify distant detail, light and effects at the same picture size first. Matth chooses from
  matched pictures before the look or the scope changes.

## Reconsider if

- Matth plays on another computer, or the approved look cannot reach the target.
