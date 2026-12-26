---
name: verify-game
description: Checks that the game and repository work before a change is called done. Use after changing game code, data, scenes or assets, or when asked to test, run, build or screenshot the game.
---

# Verify the game

If `game/node_modules` is missing, run `npm ci` in `game/`.

1. Run `python3 scripts/check_project.py`.
2. In `game/`, run `npm run check` and `npm test`.
3. In `game/`, run `npm run build`, then `npm run test:browser`. It opens the finished build in Chromium and fails on
   any error or a blank picture. It needs a fresh build, because it does not make one.
4. Exercise the changed feature with a test, including one failure case. Rules go in `game/tests/`. What only a
   browser can show goes in `game/browser-tests/`.
5. For a visible change, look at `game/test-results/start.png` yourself. Check scale, lighting, overlap and readable
   text. For another view, save a picture from a browser test.
6. If a picture differs from the approved one, find out why. Only when the change is meant to look different, run
   `npm run approve-pictures`, look at each new picture, and mention it in the pull request.
7. Compare the result with the acceptance criteria in the design document or plan, one by one.

Cloud workspaces draw in software. If the browser is missing, run `npx playwright install chromium` in `game/`.

Report what passed, what failed and what was not tested. Never present a skipped step as passed. Software drawing
says nothing about frame rate, and a picture says nothing about feel. List those for a person to check.
