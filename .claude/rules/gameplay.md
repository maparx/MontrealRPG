---
paths:
  - "game/**"
---

# Game code and data

- Write strict TypeScript. Put each file in the right folder of `game/src/`, as `docs/reference/engine.md` describes.
- Rules never import data. The app loads `game/content/` and passes the values in.
- Put tunable values in data files. Name the design document section they come from.
- Scale time-dependent behaviour by elapsed time, so results do not depend on frame rate.
- Interface code displays state and sends requests. It never changes game state directly.
- Rules report what happened, such as a hit, and never call sound, effects or menus. The app reacts to the report.
- Use a seeded random generator for loot, damage and generation, so tests can repeat a result.
- Every menu and action works with mouse and keyboard and with a gamepad.
- Save data carries a version number from the first save format onward.
- Third-party art and sound go in `game/assets/third_party/<pack>/`. Our own go in `game/assets/original/`.
- Before adding a library, check its licence, download size and upkeep, and add it to `docs/reference/engine.md`.

## Graphics

- Only `game/src/engine/` talks to WebGL. It knows nothing about the game.
- Use WebGL 2 features that every current browser has, or provide a fallback.
- Describe places, ground and weather in data. A new district must not need new shader code.
- Never lower the resolution or detail silently while measuring speed.
- Loading must not stall a frame. Do heavy work before release or in a worker.
