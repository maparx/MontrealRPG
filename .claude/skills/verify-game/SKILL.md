---
name: verify-game
description: Checks that the game and repository work before a change is called done. Use after changing game code, data, scenes or assets, or when asked to test, run or screenshot the game.
---

# Verify the game

The engine is not chosen yet, so only step 1 applies today. The commands for the other steps are added to
`docs/reference/commands.md` when the engine is set up.

1. Run `python3 scripts/check_project.py`.
2. Import or build the project from a clean state and read the log for errors. A zero exit code is not enough.
3. Run the automated tests that cover the change.
4. Start the game, reach the changed feature and exercise it, including one failure case.
5. For a visible change, capture a screenshot and look at it. Check scale, lighting, overlap and readable text.
6. Compare the result with the acceptance criteria in the design document, one by one.

Report what passed, what failed and what was not tested. Never present a skipped step as passed. Software
rendering says nothing about frame rate, and a screenshot says nothing about feel. List those for a person to check.
