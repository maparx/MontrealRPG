# 0004: Build the game with Godot 4.8

- **Status:** Superseded by [0005](0005-custom-engine.md)
- **Date:** 2026-12-22
- **Decided by:** Matth

## Context

Much of the work is done by agents in workspaces without a screen or graphics card. Development on a real computer
happens on Linux. Playing in a browser was considered as well.

## Decision

The game is built with Godot 4.8 in GDScript. Desktop is the main version, and a browser build is kept working from
the start.

## Options rejected

- **three.js in the browser:** the lightest web version, but level editing, animation, pathfinding, interface and
  desktop builds would have to be assembled from separate parts.
- **Unreal Engine 5.8:** the best visuals, but its assets are binary, and the agent connection needs a running editor.
- **Unity 6:** a large asset store, but every machine needs a licence.

## Consequences

- Scenes and data are text files that can be reviewed in a pull request.
- C# is not used, because it cannot be built for the browser.
- The browser version has simpler lighting than desktop, so the game must stay readable without desktop-only effects.
- The visual ceiling is lower than Unreal's. Art direction has to rely on style more than on raw detail.

## Reconsider if

- A measured fight on a real computer misses its frame rate after optimization.
- The browser becomes the main way to play.
