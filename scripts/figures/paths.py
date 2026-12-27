"""Where the sculpting tools keep their downloads and results. Nothing here is committed except the finished figures."""
import os
WORK = os.environ.get("FIGURE_WORK", "/tmp/figures")
BODY_DATA = f"{WORK}/anny/anny/data/mpfb2/"  # MakeHuman base body, from the anny package
MOVEMENTS = f"{WORK}/mesh2motion-assets/"  # a clone of Mesh2Motion/mesh2motion-assets
OUT = f"{WORK}/out"
RECORDED = f"{OUT}/movements.npz"
