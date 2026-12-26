# Compare pictures automatically

- **Date:** 2026-12-24
- **Plan or task:** [Custom engine](../plans/custom-engine.md), phase 2, seventh part

## Changed

- The browser tests compare the street corner, a house and the knight with approved pictures.
- `npm run approve-pictures` replaces them after a change that is meant to look different.

## Checked

- Repeated runs give exactly the same pictures.
- A slightly cooler sun and a barrel moved by 20 cm both fail the comparison. The first, looser limits missed them.

## Remaining

- Matth's agreement that the street corner matches the prototype.
- Results of the speed test.
