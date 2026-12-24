# 0006: Host the game on GitHub Pages

- **Status:** Accepted
- **Date:** 2026-12-23
- **Decided by:** Matth

## Context

The game runs entirely in the browser and needs no server of its own. Playing it on a phone or measuring its speed
on a real computer required installing the tools first.

## Decision

GitHub Actions publishes the game to GitHub Pages after each merge to `main`, once the checks pass.

## Options rejected

- **Only download builds from pull requests:** they expire after 14 days and do not open directly on a phone.

## Consequences

- Hosting is free while the repository is public. Anyone with the link can play.
- GitHub [limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) the site to
  1 GB and about 100 GB of downloads a month. A first download of 15 MB allows roughly 6,000 first loads.
- Pages only serves files, so accounts, online saves and multiplayer would need something else.

## Reconsider if

- The game needs a server, starts to sell something, comes near the limits, or the repository becomes private.
