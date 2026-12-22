---
name: phase-plan
description: Writes or updates a multiphase plan in docs/plans. Use when work spans several sessions or pull requests, when asked for a plan or roadmap, or when a phase finishes or changes.
---

# Phase plan

## New plan

1. Read `docs/STATUS.md`, the game brief if it exists, and existing plans. Extend a plan that already covers the goal.
2. Copy `docs/templates/plan.md` to `docs/plans/<short-name>.md`.
3. Write the goal as something a player or developer can observe when it is finished.
4. Split it into phases. Each phase must leave the game working and give something to try or check.
5. Put the riskiest unknown in the earliest phase that can answer it.
6. Give each phase exit criteria that can be answered yes or no, and the tasks that reach them.
7. List what is out of scope. This is what keeps the plan from growing.
8. Add the plan to `docs/plans/README.md` and link it from `docs/STATUS.md`.

Keep detail for the current and next phase. Later phases need only a goal and exit criteria.

## Updating a plan

- Tick a task only when it is merged, or in the pull request that completes it.
- Close a phase only when every exit criterion has been checked. Note how it was checked.
- When scope changes, edit the plan to its new state and record the reason with `record-decision`.
- Set the status to `Done` or `Dropped` when it ends. Do not delete it.
