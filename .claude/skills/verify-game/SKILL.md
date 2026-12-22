---
name: verify-game
description: Checks that the game and repository work before a change is called done. Use after changing game code, data, scenes or assets, or when asked to test, run, build or screenshot the game.
---

# Verify the game

If Godot is missing, run `python3 scripts/setup_godot.py`. Add `--templates` when you need builds.

1. Run `python3 scripts/check_project.py`.
2. Run `scripts/test_game.sh`. It imports the project, runs the tests and plays the main scene without a screen.
   It fails on engine errors as well as on failed tests.
3. After creating, moving or editing scenes and resources, run
   `python3 .claude/skills/godot-nodes-scenes/scripts/check_godot_project.py game`.
4. Exercise the changed feature with a test in `game/tests/`, including one failure case.
5. For a visible change, take both pictures and look at them:
   `scripts/screenshot.sh /tmp/desktop.png desktop` and `scripts/screenshot.sh /tmp/browser.png browser`.
   Add a scene path as the third argument for another scene. Check scale, lighting, overlap and readable text.
6. When rendering, audio, input, loading or export settings change, run `scripts/build_game.sh web`, then
   `node scripts/check_web_build.cjs`.
7. Compare the result with the acceptance criteria in the design document, one by one.

The desktop picture needs a Vulkan driver. In a cloud workspace, install `mesa-vulkan-drivers` with apt.

Report what passed, what failed and what was not tested. Never present a skipped step as passed. Software
rendering says nothing about frame rate, and a screenshot says nothing about feel. List those for a person to check.
