# MontrealRPG: agent instructions

A single-player action RPG with Diablo-style combat, set in a city inspired by Montreal.
The current goal is a vertical slice: one district, one class, a few enemies, one boss and loot.

## Before you start

1. Read `docs/STATUS.md` for the current phase and the open questions.
2. Read the plan in `docs/plans/` that covers your task, if there is one.
3. Search `docs/lessons.md` for the area you are about to touch.
4. Read the matching document in `docs/design/` before building or changing a game system.

Read `docs/logs/` only when you need the history behind something.

## Where things go

| Content | Location | Skill |
| --- | --- | --- |
| Current state | `docs/STATUS.md` | `finish-work` |
| Multiphase plans | `docs/plans/` | `phase-plan` |
| Creative and system design | `docs/design/` | `design-doc`, `montreal-world` |
| Decisions | `docs/decisions/` | `record-decision` |
| Technical facts and sources | `docs/reference/` | |
| Asset licences and credits | `docs/reference/assets.md` | `add-asset` |
| Lessons learned | `docs/lessons.md` | `finish-work` |
| Work logs | `docs/logs/` | `finish-work` |
| Game project | `game/` | `verify-game` |
| Repository tooling | `scripts/` | |

Do not create other top-level folders or document locations without a recorded decision.

## Working rules

- Work on a branch. Open one pull request per coherent change.
- Work that spans several sessions or pull requests needs a plan first.
- Design comes before code: a game system needs a design document with testable acceptance criteria.
- Balance values (damage, speed, drop rates, costs) live in data files, never in code.
- Game logic stays separate from display, so it can be tested without a screen.
- Text the player sees goes through localization, with French and English entries.
- A bug fix comes with a test that failed before the fix.
- Prefer the smallest change that meets the acceptance criteria. Do not build for imagined future needs.
- Look up engine features in the documentation for the pinned version instead of relying on memory.

## Before you call work done

- Run `python3 scripts/check_project.py` and fix what it reports.
- For game changes, use the `verify-game` skill. Look at the screenshots yourself.
- State what you tested and what you could not test. Combat feel and real frame rate need a person
  on a real computer.
- Use the `finish-work` skill to update the status, log and lessons in the same pull request.

## Ask Matth first

- Changing the game's direction, setting, tone or scope.
- Spending money or signing up for a service.
- Adding an asset whose licence is not on the allowed list in `docs/reference/assets.md`.
- Deleting or replacing approved creative work.

## This repository is public

- Never commit secrets, personal details or private conversations. That includes work logs.
- Never commit assets that may not be redistributed publicly. Most purchased packs fall in this group.
- Diablo is a reference for camera, combat pace and loot. Never copy its names, art, text, music or story.

## Engine

Godot 4.8 with GDScript. Desktop is the main version, and the browser build must keep working.

| Purpose | Command |
| --- | --- |
| Install Godot if it is missing | `python3 scripts/setup_godot.py` |
| Test the game | `scripts/test_game.sh` |
| Take a picture | `scripts/screenshot.sh <file.png> desktop` or `browser` |
| Build | `scripts/build_game.sh` |

The rest is in `docs/reference/commands.md` and `docs/reference/engine.md`. Skills that start with `godot-`, and a
few general ones such as `rpg` and `game-feel`, are borrowed. Do not edit them. See
`docs/reference/borrowed-skills.md`.

## Keeping these instructions useful

Keep this file under 200 lines. Put folder-specific standards in `.claude/rules/`, procedures in
`.claude/skills/`, and anything that must always hold in `scripts/check_project.py`. When a lesson
comes up twice, move it into one of those.
