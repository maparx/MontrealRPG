# Lessons learned

Newest first. Each lesson says what happened, why, and what to do next time. When one comes up twice, move it
into a rule, a skill or an automatic check, then note that here.

| Date | Area | What happened | Cause | Do this |
| --- | --- | --- | --- | --- |
| 2026-12-24 | Engine | A wide view of the ground repainted tiles while drawing and hung the page | Every test used the same camera, which never needed more tiles than the engine keeps | Look at a new engine part from near, far and low, not only from the camera of the game |
| 2026-12-24 | Git LFS | The first upload of a model failed in a cloud workspace | Its network blocked `lfs.github.com`, which Git LFS uses besides GitHub itself | Allow that host in any new workspace before adding assets |
| 2026-12-23 | Planning | The Godot setup was replaced one day after it was built | The main place people will play was settled after the engine was chosen | Before choosing a costly tool, confirm the main platform and ask whether any earlier prototype exists |
