# Commands

Run these from the repository root on 64-bit Linux. They need Python 3.10 or later.

## First time

```
python3 scripts/setup_godot.py
scripts/godot.sh --editor
```

The first command installs Godot 4.8 in `~/.local/share/montrealrpg/`, beside any other version you have.
Install Git LFS before adding or downloading art: `git lfs install`.

## Every day

| Purpose | Command |
| --- | --- |
| Play the game | `scripts/godot.sh` |
| Open the editor | `scripts/godot.sh --editor` |
| Test the game | `scripts/test_game.sh` |
| Check documents, skills, data and asset licences | `python3 scripts/check_project.py` |
| Take a picture | `scripts/screenshot.sh out.png desktop` or `browser` |

## Builds

| Purpose | Command |
| --- | --- |
| Install the build files once | `python3 scripts/setup_godot.py --templates` |
| Build for Linux, Windows and the browser | `scripts/build_game.sh` |
| Build one of them | `scripts/build_game.sh web` |
| Play the browser build at <http://localhost:8000> | `python3 -m http.server -d build/web` |
| Check that the browser build starts | `node scripts/check_web_build.cjs` |
| Test the project checker itself | `python3 -m unittest discover -s scripts` |

The browser check needs Node.js and Playwright. GitHub runs every check on each pull request and keeps the
three builds for 14 days.
