# Add moving cloth

- **Date:** 2026-12-24
- **Plan or task:** [Custom engine](../plans/custom-engine.md), phase 2, fourth part

## Changed

- The knight's cape now moves like cloth. It trails when the knight walks, drifts in the wind and stays out of the body.
- Any figure can have cloth by naming the piece in `content/models/figures.json`.
- Noted that Matth finds the published game smooth on their phone.

## Checked

- By eye in a sequence of frames, walking past the fire.
- By test: cloth hangs, barely stretches, trails, stays out of the body, survives slow frames and sudden jumps, and
  repeats in still frames.
- Moving one cape takes about 0.2 ms per frame in the cloud workspace.

## Remaining

- How the cape looks in motion on a real screen.
- Cloth does not touch other figures or furniture. Many capes at once may need a cheaper version for distant figures.
- Sound.
