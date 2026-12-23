# Plan: project setup

- **Status:** Replaced by the [custom engine plan](custom-engine.md) after phase 2
- **Updated:** 2026-12-23

## Goal

An agent or a person can open the repository, find the next task, build a feature and prove that it works.

## Out of scope

- Content for the vertical slice, which gets its own plan.
- Networking and multiplayer.

## Phases

### Phase 1: foundation

**Result:** instructions, documents and skills are in place for any engine.

- [x] Folder structure and document templates
- [x] Agent instructions and folder rules
- [x] Project skills
- [x] Automatic checks with their own tests

**Exit criteria**

- [x] The checks pass on GitHub
- [x] The foundation is reviewed and merged

### Phase 2: engine

**Result:** an empty game starts and is tested in a fresh workspace.

- [x] Record the engine and first platform decision
- [x] Create the game project in `game/`
- [x] Review the borrowed engine skills, then add them at a fixed version with their licence
- [x] Set up tests, commands, screenshots and builds for Linux, Windows and the browser
- [x] Configure large-file storage
- [ ] Prove large-file storage with the first real asset
- [x] Install the engine automatically in new cloud workspaces

**Exit criteria**

- [x] The game starts and its tests pass in a fresh workspace
- [ ] A deliberately broken test makes the pull request checks fail

### Phase 3: game brief

**Result:** the direction is agreed and written down.

- [ ] Answer the creative questions
- [ ] Write the brief, world and art direction
- [ ] Design movement, combat and loot

**Exit criteria**

- [ ] Matth has approved the brief

### Phase 4: trial run

**Result:** a hero moves under a Diablo-style camera.

- [ ] Build it through the full process, from design document to pull request
- [ ] Fix whatever slowed the process down

**Exit criteria**

- [ ] Matth has played it on a real computer

### Phase 5: vertical slice plan

**Result:** the first district is split into phases that can be started.

**Exit criteria**

- [ ] The first phase of the slice has approved designs and clear tasks

## Risks and open questions

- Cloud workspaces have no graphics card, so frame rate and combat feel need a real computer.
- Free asset packs may not match each other. The art direction has to say how to unify them.
