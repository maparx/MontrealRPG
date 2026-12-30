# A richer mausoleum and Oratoire

- **Date:** 2026-12-30
- **Plan or task:** [L'Envers](../plans/lenvers.md), phase 1, step 2

Matth found both buildings less rich than the block of the Plateau. That block mixes several materials, deep shadows, warm
light and a detailed ground. The cemetery had one pale stone on bare brown soil.

## Changed

- **Ground:** short grass, drifts of fallen leaves and wet cobbles. Any surface can have `litter` in `surfaces.json`. The leaves
  come from one picture that is drawn once at the start.
- **Mausoleum:** blocks of four different stones with dark joints, rain streaks and moss, and a copper roof. In Montreal it has
  candles by the door, ivy and two small cedars. A low iron fence surrounds the plot in both worlds.
- **Oratoire:** `bake-shade.ts` works out the shade under ledges and beside towers before release, because the shadows of the
  engine do not reach that far. Wooded slopes stand on both sides. They are one mesh instead of 2,100 separate parts.
  The gallery leaves them out, because they would bury what stands beside them.
- **Light:** the sun of the November evening comes more from the side, so the columns throw shadows.

## Checked

- By test: shade is darker under a ledge, windows stay bright, and the fence leaves the door free. The path stays clear.
- By eye: still pictures of both worlds at the mausoleum and at the overlook. Both approved pictures were
  renewed, and the one of the corner house, which has the angel's stone beside it.
- At most 308 draw calls at the places looked at. The limit is 500.

## Remaining

- Speed on the Mac. The model files are now 3.6 MB zipped at most, also for places without a cemetery.
- The angel and the graves are still plain shapes.
- From the low camera of the overlook, the leaves close by look smeared.
