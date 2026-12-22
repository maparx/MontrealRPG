---
paths:
  - "game/**"
---

# Game code and data

- Put tunable values in data files. Name the design document section they come from.
- Scale time-dependent behaviour by elapsed time, so results do not depend on frame rate.
- Interface code displays state and sends requests. It never changes game state directly.
- Systems communicate through events or signals, not by reaching into each other.
- Use a seeded random generator for loot, damage and generation, so tests can repeat a result.
- Every menu and action works with mouse and keyboard and with a gamepad.
- Save data carries a version number from the first save format onward.
- Third-party art and sound go in `game/assets/third_party/<pack>/`. Our own go in `game/assets/original/`.
