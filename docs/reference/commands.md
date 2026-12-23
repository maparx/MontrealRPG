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

Run these in the main folder:

| Purpose | Command |
| --- | --- |
| Check documents, skills, data, code folders and asset licences | `python3 scripts/check_project.py` |
| Test the project checker itself | `python3 -m unittest discover -s scripts` |

GitHub runs every check on each pull request and keeps the build for 14 days.
