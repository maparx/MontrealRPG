---
paths:
  - "game/tests/**"
  - "scripts/test_*.py"
---

# Tests

- Name a test after the situation and the expected result.
- Test rules and numbers without a screen: damage, loot, experience, saves, enemy decisions.
- Watch a new regression test fail on the unfixed code before you trust it.
- Fix the random seed. A test that sometimes fails is a bug to fix, not to retry.
- Never skip, weaken or delete a test to get a passing run.
