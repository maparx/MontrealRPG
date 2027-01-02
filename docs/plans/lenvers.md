# Plan: L'Envers, first chapter

- **Status:** Active
- **Updated:** 2027-01-02

## Goal

A player explores the first chapter from beginning to end in about 20 minutes, on a mid-range laptop, in French or English.
The [game brief](../design/brief.md) describes it.

Matth approved phases 1 and 2. Every later phase needs its own approval.

## Out of scope

- A combat system, enemies, loot, other powers and other districts. See
  [decision 0013](../decisions/0013-powers-and-a-boss-in-the-first-chapter.md).
- Music and recorded voices.
- The plot after the first chapter, which stays out of this public repository.

## Phases

### Phase 1: first look

**Result:** Matth walks past a mausoleum, sees the world change, and recognizes the Oratoire through trees and
fog.

Step 1, speed:

- [x] Compute only visible surfaces, and add 1280 x 720 to the speed test
- [x] A camera that lowers to the horizon, with complete ground and a far limit of its own
- [x] Simple distant versions of trees
- [x] The test path in bare shapes with light and fog, measured on the Mac: 39 frames per second in Chrome at 1280 x 720 on
  2026-12-30, with short stops of about 150 ms. The detailed place then reached 35.
  Firefox is still to be measured

Step 2, the place:

- [x] The bend, mausoleum, angel, autumn trees, drizzle, ash, roots and uphill opening
- [x] The crossing between the worlds, the lowering camera and the distant dome

Step 3, the hero:

- [x] A design document for movement, the dash and the camera
- [x] Running, sprinting, the dodge, the dash over a gap and manual zoom
- [x] The civilian with a moving coat, and movements of their own
- [x] A trace of the body that breaks up into ash when they dash

**Exit criteria**

- [ ] The same carving is recognizable before and after the crossing, in clearly different light and weather
- [ ] Matth recognizes the Oratoire without a label
- [ ] Someone who does not know the path finds the way by the light alone
- [ ] The landing of the dash is visible in the darkest stretch, and a missed dash returns to safe ground
- [ ] The path works with the mouse alone and with the keyboard alone
- [ ] A recent mid-range laptop meets [the speed target](../decisions/0012-speed-on-a-mid-range-laptop.md) in Firefox and Chrome
- [ ] Matth approves the look, separately from the speed

### Phase 2: the whole journey in plain shapes

**Result:** the chapter can be played from beginning to end, in simple shapes with draft texts. Matth approved this phase on
2027-01-01.

- [x] Step 1: [turning the ground](../design/systems/turning.md) and draining lamps, in the cemetery of the first look
- [x] Step 2: the whole route in plain shapes, from the start to the end
  - [x] [Ways](../design/systems/ways.md) from one map to the next, and the part under the city
  - [x] From the cemetery to the foot of the mountain
  - [x] The mountain, up to the summit
- [x] Step 3: [reading and opening things, and saving](../design/systems/reading-and-saving.md)
- [ ] Step 4: the boss in plain shapes

**Exit criteria**

- [ ] Matth finds turning the ground fun, and the first look keeps its speed while it is used
- [x] At least three places can only be passed, or passed better, by turning the ground
- [ ] A first-time player finishes in about 20 minutes without help, and so does one who misses every secret
- [x] Closing the browser and returning restores the right world, place and abilities
- [x] Every text exists in French and English
- [ ] Matth approves the route and the story

### Phases 3 to 5: finish the places, a third of the chapter at a time

**Result:** each third reaches the quality of the first look, with final texts, sounds and events.

**Exit criteria**

- [ ] Each place meets the speed target
- [ ] Each real monument has its source, rights and transcription recorded
- [ ] The next place loads while the player walks, without a visible stop. A short transition indoors is allowed
- [ ] Matth approves each third before the next one starts

### Phase 6: finish the chapter

**Result:** the chapter is ready to share.

**Exit criteria**

- [ ] The full journey meets the speed target in both browsers
- [ ] A native speaker has reviewed the Quebec French
- [ ] A setting for reduced motion shows the same information
- [ ] Matth approves the chapter

## Risks and open questions

- **Speed:** hidden surfaces cost the most today. Computing only visible ones should bring the street to about 33 ms per frame at
  1280 x 720, and a stable 30 frames per second needs about 25. These are estimates from software drawing.
- **The horizon:** today most ground disappears when the horizon shows, and the far limit is 6 times the camera distance.
- **Trees** are the expensive part of the scene, and leaves add about a third.
- **Land** has one height at each point, so rooms below a path must be a place of their own.
