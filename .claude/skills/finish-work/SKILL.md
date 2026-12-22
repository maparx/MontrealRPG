---
name: finish-work
description: Closes a piece of work by updating the status, plan, log and lessons, then preparing the pull request. Use when a task is complete, paused or handed over.
---

# Finish work

1. Run `verify-game` for game changes, or `python3 scripts/check_project.py` for everything else.
2. Update the plan: tick finished tasks and check the exit criteria.
3. Update `docs/STATUS.md` so that it describes today. Replace old lines instead of adding to them.
4. Copy `docs/templates/log.md` to `docs/logs/YYYY-MM-DD-<topic>.md`. Keep it under 40 lines: what changed, what
   was checked, what remains.
5. Add to `docs/lessons.md` only if something surprised you and would cost the next agent time. Search first.
   If a similar lesson exists, move it into a rule, a skill or `scripts/check_project.py`.
6. Read the full diff. Remove debug code, stray files, secrets and personal details.
7. Open the pull request: what changes for the player or the team, how it was checked, and what a person still
   needs to try.

For paused work, make the next step in the status specific enough to start without asking.
