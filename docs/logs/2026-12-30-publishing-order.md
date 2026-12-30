# Publish merges in order

- **Date:** 2026-12-30
- **Plan or task:** [L'Envers](../plans/lenvers.md), phase 1, the measurement on the Mac

## Changed

- Merges to `main` are checked and published one after another. Before, an older merge could finish last and replace a newer one.
- The checks no longer install system libraries for the test browser. That step stalled for 15 minutes and stopped a release.
- The automatic check of the speed test draws each scene once, with fewer frames. The full test is unchanged.
- The speed test shows its version before it starts, and the version and the browser in its results.

## Checked

- The speed test's browser test takes 28 seconds here instead of 55.
- By eye: the page with its results.

## Remaining

- The order of publishing only shows with real merges.
- The Mac results of 30 December measured the version before the speed work, so the Mac still has to be measured.
