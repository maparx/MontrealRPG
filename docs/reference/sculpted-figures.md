# Sculpted figures

The warrior, the fiend and the civilian are sculpted with code in `scripts/figures/`. The finished files are in
`game/assets/original/`, so nobody needs these tools to play or build the game.

## Steps

`make.py` runs these one after the other. A figure takes one to two minutes.

| Script | Does |
| --- | --- |
| `body.py` | Shapes the free human body: height, muscles and proportions |
| `clips.py` | Reads the recorded movements |
| `warrior.py`, `fiend.py`, `civilian.py` | The sculpture: plates, fur, wool and skin, with their colour and metal |
| `build.py` | Makes a mesh with few triangles, and paints the fine detail into pictures |
| `glb.py` | Fits the movements to the figure and writes the glTF file |
| `warrior_clips.py`, `fiend_clips.py`, `civilian_clips.py` | Which recordings are used, changes of posture and length of step, and how bright the pictures are |

The left hand of the warrior is placed on the grip of the sword in `warrior_clips.py`.

## Changing a figure

This needs Python 3.13. Blender comes as a Python package, so no window opens.

```
python3 -m venv /tmp/figures/venv
/tmp/figures/venv/bin/pip install bpy==5.3.1 numpy scipy pillow scikit-image numba xatlas
/tmp/figures/venv/bin/pip download anny==0.6.2 --no-deps -d /tmp/figures
python3 -m zipfile -e /tmp/figures/anny-0.6.2-py3-none-any.whl /tmp/figures/anny
GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/Mesh2Motion/mesh2motion-assets /tmp/figures/mesh2motion-assets
/tmp/figures/venv/bin/python scripts/figures/make.py warrior
```

Then run `npm run dev` in `game/` and open `gallery.html#warrior`. After a new movement, `glb.py` prints the speed of
the feet and the moments for `steps` and `strike` in `game/content/models/figures.json`.

## Size

| Figure | Triangles | Pictures | Download |
| --- | --- | --- | --- |
| Warrior | 23,200 | 1536 x 1536 | 2.6 MB |
| Fiend | 8,000 | 1024 x 1024 | 0.9 MB |
| Civilian | 14,700 | 1536 x 1536 | 1.1 MB |
