# Commands

You need Node.js 22.18 or later. The project check also needs Python 3.10 or later.

## First time

```
cd game
npm ci
npx playwright install chromium
```

The last line installs the browser used for tests. Install Git LFS before adding or downloading art:
`git lfs install`.

## Every day

Run these in `game/`:

| Purpose | Command |
| --- | --- |
| Play at <http://localhost:5173>, updated as files change | `npm run dev` |
| Check types | `npm run check` |
| Test the rules | `npm test` |
| Generate the models, if their code changed | `npm run models` |
| Build the website into `game/dist/` | `npm run build` |
| Play the finished build | `npm run preview` |
| Test the finished build and save `test-results/start.png` | `npm run test:browser` |
| Accept how the finished build looks now | `npm run approve-pictures` |

Run these in the main folder:

| Purpose | Command |
| --- | --- |
| Check documents, skills, data, code folders and asset licences | `python3 scripts/check_project.py` |
| Test the project checker itself | `python3 -m unittest discover -s scripts` |

The browser tests compare three views with the pictures in `game/browser-tests/approved/`. When a change is meant to
look different, build, approve the pictures, look at them, and commit them. When it is not, a failed comparison is a
bug: `game/test-results/` then holds the expected picture, the new one and their difference.

GitHub runs every check on each pull request and keeps the build for 14 days.

## The public website

The game is published at <https://maparx.github.io/MontrealRPG/>. After each merge to `main`, GitHub runs the checks
again and publishes the build they tested. If a check fails, the previous version stays online.
Merges wait for each other, so an older version never replaces a newer one. When several wait, only the newest is published.
The speed test shows which commit it was built from.

This needs one repository setting: Settings, Pages, Source, "GitHub Actions". If the publish job failed because the
setting was off, turn it on and run the failed job again.

The site lives in a subfolder, so links to files must stay relative. A path that starts with `/` works on
your computer and breaks there.
