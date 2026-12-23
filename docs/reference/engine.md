# Engine

Our own WebGL 2 engine in TypeScript. The reasons are in [decision 0005](../decisions/0005-custom-engine.md), and what
is still missing is in [the plan](../plans/custom-engine.md).

## Folders

Create a folder when its first file is needed. `scripts/check_project.py` enforces the last column.

| Folder | Holds | May use |
| --- | --- | --- |
| `game/src/core/` | Maths, repeatable randomness, the format of maps, height and collision | Nothing else |
| `game/src/engine/` | Drawing, animation and sound. Knows nothing about the game | `core` |
| `game/src/rules/` | Combat, loot, enemies and saves. Runs without a screen | `core` |
| `game/src/models/` | Code that generates models before release | `core` |
| `game/src/app/` | Starts the game, loads content, shows menus, turns game events into sound and effects | `core`, `engine`, `rules`, `content` |
| `game/src/tools/` | Editor, model gallery and import | Everything |
| `game/content/` | Data only: districts, balance values, light, weather, French and English text | |
| `game/assets/` | Art and sound files | |

Only `engine` may talk to WebGL. The app and the tools load content, then pass it down.

## Conventions

- Distances are in metres, and y points up.
- Colours in data are linear light from 0 to 1. The engine converts them for the screen.

## Tools

Versions are fixed in `game/package.json`.

| Tool | Used for | Licence |
| --- | --- | --- |
| TypeScript | Language and type checks | Apache 2.0 |
| Vite | Local server and builds | MIT |
| Vitest | Tests without a browser | MIT |
| Playwright | Tests and pictures in a browser | Apache 2.0 |

Playwright stays on the version whose browser is installed in our cloud workspaces.

## Libraries shipped with the game

None yet. List each one here with its purpose, licence and download size.

## Browser limits

- The game needs WebGL 2 and says so when it is missing.
- WebGPU is not required. On Linux it works [only with some browsers and graphics
  cards](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status).
- WebGL 2 only guarantees images up to 2,048 pixels wide, so large maps cannot live in one image.
