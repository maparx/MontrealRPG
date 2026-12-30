# 0005: Build the game on our own browser engine

- **Status:** Accepted, except for speed and phones: see [0011](0011-speed-on-the-mac.md)
- **Date:** 2026-12-23
- **Decided by:** Matth

## Context

Matth made a browser prototype with its own WebGL 2 engine, and its look is the direction we want. The browser is
the main place people will play. That was one of the reasons listed to reconsider [Godot](0004-godot.md).

## Decision

The game runs in the browser on our own WebGL 2 engine, written in TypeScript and started from the prototype's
drawing code and model generator. Desktop browsers come first, and phones stay playable.

## Options rejected

- **Stay with Godot:** it has a visual editor and ready-made tools, but the prototype's effects would have to be
  rebuilt, and its browser version has simpler lighting than its desktop version.
- **three.js underneath:** it helps with importing and animation, but the current look would have to be rebuilt
  inside it.
- **WebGPU only:** on Linux it is still limited to some graphics cards and browsers.

## Consequences

- We build and maintain our own tools, including a district editor, and fix graphics problems ourselves.
- Graphics calls stay in `game/src/engine/`, so WebGPU can be added later without touching the game.
- Small free libraries are allowed for solved problems, such as unpacking compressed textures and models.
- The prototype's story, names and title font are not used. It stays outside this public repository.

## Reconsider if

- The fight test in phase 3 of [the plan](../plans/custom-engine.md) fails and we cannot fix the cause. Babylon.js is
  the first alternative to try.
