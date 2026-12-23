# Switch to the custom engine

- **Date:** 2026-12-23
- **Plan or task:** [Custom engine](../plans/custom-engine.md), phase 1

## Changed

- Recorded the choice of our own browser engine, which replaces Godot.
- Replaced the Godot project, scripts, GitHub job and 11 Godot skills with a small TypeScript project.
- Added a check for which code folder may use which, and which may talk to the graphics card.
- Wrote the custom engine plan with the changes from its review, and closed the setup plan.

## Checked

- Types, 7 tests without a browser, the build and 2 browser tests pass from a fresh copy of the repository.
- The picture of the test street shows every box in the right place.
- A wrong value, a type error, a broken shader and a forbidden import each make their check fail.

## Remaining

- Move the prototype's engine in, which is phase 2.
- Run it on a real computer with a graphics card.
