"""Lay the animated lines over the filmed water and encode the top banner: top-<name>.avif for every phase.

python scripts/banner_bake.py WATER_DIR LINES_DIR OUT_DIR [name ...]     (names: day, phone-day ...)
WATER_DIR comes from banner_film.py (90 frames, 6 s), LINES_DIR from banner_lines.mjs (180 frames, 12 s).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from river_loops import encode

STILL = 156  # the moment every story is told: used for the reduced-motion picture


def frames(water, lines):
    for i, line in enumerate(sorted(lines.glob("*.png"))):
        base = Image.open(water / f"{i % 90:03}.jpg").convert("RGBA")
        yield np.asarray(Image.alpha_composite(base, Image.open(line).convert("RGBA")).convert("RGB"))


if __name__ == "__main__":
    water, lines, out = map(Path, sys.argv[1:4])
    for name in sys.argv[4:] or sorted(p.name for p in lines.iterdir()):
        assert len(list((lines / name).glob("*.png"))) == 180 and len(list((water / name).glob("*.jpg"))) == 90, name
        encode(frames(water / name, lines / name), out / f"top-{name}.avif", 35)
        if not name.startswith("phone-"):
            for i, f in enumerate(frames(water / name, lines / name)):
                if i == STILL:
                    Image.fromarray(f).save(out / f"top-{name}.jpg", quality=84, optimize=True, progressive=True)
                    break
