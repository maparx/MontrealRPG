# MontrealRPG: agent instructions

L'Envers is a single-player game in the browser, set in Montreal and in its distorted counterpart.
The current goal is its first chapter: 10 to 15 minutes of exploration in a cemetery. Diablo-style combat comes later.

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
| Game project | `game/` | `verify-game`, `build-kit-piece`, `build-district` |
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
- Look up browser features and libraries in their documentation instead of relying on memory.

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
- Only the texts of the first chapter may be public (decision 0014). Keep the rest of the plot out of the repository. Ask Matth for it when a task needs it.
- Never commit assets that may not be redistributed publicly. Most purchased packs fall in this group.
- The prototype that the engine comes from stays out of the repository. Its story and names are not used.
- Diablo is a reference for camera, combat pace and loot. Never copy its names, art, text, music or story.

## Engine

Our own WebGL 2 engine in TypeScript. The browser is the main version. Speed is
judged on a recent mid-range laptop, and phones are a bonus: see
`docs/decisions/0012-speed-on-a-mid-range-laptop.md`.

Run these in `game/`:

| Purpose | Command |
| --- | --- |
| Install the tools if they are missing | `npm ci` |
| Play while editing | `npm run dev` |
| Check types and test the rules | `npm run check && npm test` |
| Build, then test and picture the build | `npm run build && npm run test:browser` |

`game/src/` is split into folders with fixed rules on which may use which. Read `docs/reference/engine.md` before
adding a file. The project check enforces it.

`rpg`, `game-ai`, `save-systems`, `game-feel`, `level-design`, `camera-systems`, `game-ui-ux` and
`performance-optimization` are borrowed skills. Do not edit them. Their ideas apply here, but their Godot and Unity
code does not. See `docs/reference/borrowed-skills.md`.

## Keeping these instructions useful

Keep this file under 200 lines. Put folder-specific standards in `.claude/rules/`, procedures in
`.claude/skills/`, and anything that must always hold in `scripts/check_project.py`. When a lesson
comes up twice, move it into one of those.
