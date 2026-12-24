# Publish the game on GitHub Pages

- **Date:** 2026-12-23
- **Plan or task:** Host the game, [decision 0006](../decisions/0006-github-pages.md)

## Changed

- After a merge to `main`, the checks hand their tested build to a new job that publishes it.
- Documented the address, the setting it needs and the rule about relative links.

## Checked

- All existing checks and tests pass.
- The finished build starts and draws the street from a `/MontrealRPG/` subfolder, as on GitHub Pages.

## Remaining

- Turn on GitHub Pages in the repository settings, then confirm that the first publish works.
- Open the site on a real computer and a phone.
