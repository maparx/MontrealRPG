---
paths:
  - "game/**"
---

# Game code and data

- Write typed GDScript for Godot 4.8. C# cannot be built for the browser.
- Put tunable values in data files. Name the design document section they come from.
- Scale time-dependent behaviour by elapsed time, so results do not depend on frame rate.
- Interface code displays state and sends requests. It never changes game state directly.
- Systems communicate through signals, not by reaching into each other.
- Use a seeded random generator for loot, damage and generation, so tests can repeat a result.
- Every menu and action works with mouse and keyboard and with a gamepad.
- Save data carries a version number from the first save format onward.
- Third-party art and sound go in `game/assets/third_party/<pack>/`. Our own go in `game/assets/original/`.
- Commit the `.uid` and `.import` files that Godot creates beside a source file, and move them with it.

## Desktop and browser

- The desktop version uses Forward+. The browser version uses the Compatibility renderer.
- Effects that only Forward+ has, such as volumetric fog, may improve the look. The game must stay readable
  and playable without them.
- Do not use threads or native extensions: the browser build has both turned off.
- Audio bus effects and reverb do not work in the browser by default. Never let gameplay depend on them.
