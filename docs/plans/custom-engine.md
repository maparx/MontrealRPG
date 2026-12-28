# Plan: custom engine

- **Status:** Active
- **Updated:** 2026-12-27

## Goal

Our own browser engine can show and run a Montreal district with a look close to the prototype and a fight that
feels good. The reasons are in [decision 0005](../decisions/0005-custom-engine.md).

## Out of scope

- Story, characters and names, which wait for Matth's brief.
- Networking and multiplayer.
- The content of the first district, which gets its own plan.

## Phases

### Phase 1: switch the repository

**Result:** an empty TypeScript game opens in the browser, with tests, pictures and builds.

- [x] Remove Godot and its skills
- [x] Create the TypeScript project in `game/`
- [x] Test the rules, the finished build and the missing-graphics message
- [x] Check which folder may use which
- [x] Update instructions, skills and documents

**Exit criteria**

- [x] The checks pass on GitHub

### Phase 2: move the engine

**Result:** one neutral street corner looks like the prototype side by side.

- [x] Move lighting, shadows, snow and stone into `game/src/engine/`
- [x] Move footprints, flames, sparks and smoke into `game/src/engine/`
- [x] Add moving cloth: `game/src/core/cloth.ts` moves it and `game/src/engine/` draws it
- [x] Move sound into `game/src/engine/`, with each sound described in data
- [x] Turn each area's ground from drawing code into data
- [x] Move the model generator into `game/src/models/` and run it before release, not in the player's browser
- [x] Add colour textures, 64 bones per figure and recorded animation
- [x] Add bump and roughness textures, once there is a figure that has them
- [x] Import one textured, animated figure from a model file, and prove Git LFS with it
- [x] Add a gallery page that shows every model under the same light
- [x] Check draw calls and download size automatically
- [x] Compare pictures with approved ones automatically
- [x] Add a speed test page with a fixed resolution

**Exit criteria**

- [x] The street corner matches the prototype side by side, and Matth agrees
- [x] The imported figure walks and attacks in the same light, shadow and fog
- [x] Speed is measured on a phone. Matth dropped the measurement on a computer

### Phase 3: prove one fight

**Result:** a hero fights 20 enemies, without a story.

The [design of the fight](../design/systems/combat.md) holds the rules and numbers.

- [x] Movement with mouse, finger, keyboard and gamepad, with a camera that follows
- [x] Attacks, enemy behaviour and sound, with the rules tested without a screen
- [x] Hit effects: flash, push, short stop, camera shake and sparks
- [x] The speed test includes the fight, and running into new ground no longer paints several tiles in one frame
- [ ] Find the cause of the slowest frames, which the speed test measured on a phone
- [x] A house that hides the hero opens, so the hero stays in sight
- [x] Light a scene with more than 20 lamps, and let chosen lamps cast shadows
- [ ] Set the art source and the download limit for a district

**Exit criteria. This is the point to continue or change engine.**

- [x] The fight runs very well on Matth's phone. Matth dropped the measurement on a computer
  ([decision 0007](../decisions/0007-keep-custom-engine.md))
- [x] Matth judges the look and the feel of the hits to be close enough to the reference video

### Phase 4: build the large world

**Result:** a figure walks across a 500 m test area with slopes and stairs.

- [x] A 500 m test area, whose things load in squares of 15 m as the player moves
- [x] Slopes and stairs, with collision
- [x] See-through surfaces, such as water and glass

**Exit criteria**

- [ ] No frame takes longer than 33 ms while a square loads, on Matth's phone

### Phase 5: prove Montreal

**Result:** one residential street with triplexes and outdoor staircases.

- [ ] Import a layout from the city's open data
- [x] A first street with triplexes, laid out by hand
- [x] A shared kit of building pieces, with style files that combine them
- [ ] The first version of the district editor
- [ ] Skills for building a kit piece and a district

**Exit criteria**

- [ ] Matth approves the street in winter and in summer

### Phase 6: add the game rules

**Result:** movement, combat and loot follow the approved brief and design documents.

**Exit criteria**

- [ ] Matth has approved the brief before this phase starts
- [ ] The rules are tested without a screen

### Phase 7: build the first district

**Result:** a playable slice, planned separately.

## Budgets

These are proposals until phases 2 and 3 measure them.

| Measure | Target |
| --- | --- |
| Frame rate on Matth's computer | 60 per second at 1080p |
| Frame rate on a mid-range phone | 30 per second |
| First download before play | 15 MB or less |
| Download for one district | 60 MB or less |
| Draw calls in any view | 500 or fewer |

## Risks and open questions

- **Art source:** the warrior and the fiend are sculpted with code on a free body. After seeing them, Matth chooses between this way and
  free, bought, AI-made or commissioned art. Most bought packs cannot be in a public repository and would need private storage.
- Cloud workspaces have no graphics card, so speed and feel need a real computer.
- The city's 3D data has not been downloaded or tested.
