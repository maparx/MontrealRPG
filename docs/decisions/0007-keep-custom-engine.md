# 0007: Keep our own engine after the test fight

- **Status:** Accepted, except for speed and phones: see [0011](0011-speed-on-the-mac.md)
- **Date:** 2026-12-27
- **Decided by:** Matth

## Context

[Decision 0005](0005-custom-engine.md) chose our own engine, and the [plan](../plans/custom-engine.md) set the test fight
as the point to continue or to change. Two criteria were open: 60 frames per second at 1080p on Matth's computer, and
Matth's judgement of the look and the hits.

## Decision

We continue with our own engine. Matth finds that the fight looks good and that the game runs very well on their phone,
and does not need the measurement on a computer.

## Options rejected

- **Measure on the computer first:** the phone is the slower device, so waiting would not change the choice.
- **Change engine now:** nothing in the test fight calls for it.

## Consequences

- Phase 4, the large world, starts.
- The frame rate on a computer remains unmeasured. The budget of 60 per second stays as a target.
- Speed is judged on the phone first.

## Reconsider if

- A large map or a real district cannot keep 30 frames per second on a phone.
