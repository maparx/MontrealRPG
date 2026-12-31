# Lessons learned

Newest first. Each lesson says what happened, why, and what to do next time. When one comes up twice, move it
into a rule, a skill or an automatic check, then note that here.

| Date | Area | What happened | Cause | Do this |
| --- | --- | --- | --- | --- |
| 2026-12-31 | Sculpting tools | The face of the civilian had a hole from the nose to the chin | The free body has an open mouth with a hollow behind it, which counts as outside | Fill hollows of the free body before shaping it, and look at a cut through it (`headf` in `civilian.py`) |
| 2026-12-31 | Speed | The first fix for pauses on the Mac did not help | It came from reading the code and timing the processor. Nobody counted what each frame asks of the graphics card | List the work of every frame along the way first, and look for the frame that stands out at the time of the pause |
| 2026-12-30 | Publishing | Matth measured the old engine on their Mac, after being told that the new one was online | Two merges seconds apart published at the same time and the older one finished last. The next two were not published, because a check stalled and another ran out of time | Before asking for a test of the website, confirm that the publish job of the newest merge succeeded and ran last. Compare the version in the results |
| 2026-12-28 | Placing models | Trees in the Plateau block grew through balconies, and Matth found them first | The layout and its test only looked at trunks, not at branches or balconies | Keep things apart by how far they reach at every height, measured from the model, and test that |
| 2026-12-27 | Sculpting tools | Building a figure hung without an error | Numba had already used its threads when Python split into several processes | Start worker processes with `spawn`, not `fork`, when a script uses Numba |
| 2026-12-26 | Tests | The browser test of the fight ran out of time on GitHub | It needs about 31 frames, and GitHub draws one in seconds, because it has no graphics card | Tests of controls use `skipDrawing`. Only tests with pictures draw |
| 2026-12-26 | Balance | The first fight passed all its tests, but standing still and striking won without a scratch | Every hit cancelled the enemy's attack, and no test asked how a whole fight ends | Let simulated players of different skill play a whole fight, and test who should win |
| 2026-12-26 | Tests | A new test failed twice on GitHub and never here. The first fix was a guess and changed nothing | GitHub draws frames more slowly, which showed two faults of the game: a slow click counted as a hold, and a lamp straight ahead stopped the hero | Replay the rules without a screen and explain the exact numbers before changing a test. Let browser tests print what happened |
| 2026-12-24 | Engine | A wide view of the ground repainted tiles while drawing and hung the page | Every test used the same camera, which never needed more tiles than the engine keeps | Look at a new engine part from near, far and low, not only from the camera of the game |
| 2026-12-24 | Git LFS | The first upload of a model failed in a cloud workspace | Its network blocked `lfs.github.com`, which Git LFS uses besides GitHub itself | Allow that host in any new workspace before adding assets |
| 2026-12-23 | Planning | The Godot setup was replaced one day after it was built | The main place people will play was settled after the engine was chosen | Before choosing a costly tool, confirm the main platform and ask whether any earlier prototype exists |
