"""Sculpts a figure and writes it into the game. See docs/reference/sculpted-figures.md.

Usage: python scripts/figures/make.py warrior|fiend|civilian
"""
import os
import subprocess
import sys
from pathlib import Path

from paths import BODY_DATA, MOVEMENTS, OUT, RECORDED

PICTURE = {"warrior": 2048, "fiend": 1024, "civilian": 2048}  # pixels that the pictures are painted at
here = Path(__file__).parent
name = sys.argv[1] if len(sys.argv) == 2 else ""
if name not in PICTURE:
    sys.exit(__doc__)
for folder in (BODY_DATA, MOVEMENTS):
    if not os.path.isdir(folder):
        sys.exit(f"{folder} is missing. See docs/reference/sculpted-figures.md for the downloads.")


def run(script, *arguments):
    subprocess.run([sys.executable, str(here / script), *map(str, arguments)], check=True)


if not os.path.exists(f"{OUT}/body_{name}.npz"):
    run("body.py")
if not os.path.exists(RECORDED):
    run("clips.py")
run("build.py", name, PICTURE[name])
target = here.parents[1] / "game/assets/original" / name / f"{name}.glb"
target.parent.mkdir(parents=True, exist_ok=True)
run("glb.py", name, f"{name}_clips", target)
