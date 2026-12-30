"""Film the top banner's backgrounds: one seamless 90-frame water loop per phase, wide and phone, as JPEG frames.

python scripts/banner_film.py OUT_DIR [phase ...]     (dev server on port 5199; about 2 minutes a phase)
"""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

from river_loops import loop

# phase: studio hour ("w" = rain), what the person does
FILM = {"predawn": ("4.9", "asleep"), "dawn": ("5.65", "tea"), "sunrise": ("6.4", "awake"), "morning": ("7.6", "awake"), "day": ("10", "awake"),
        "noon": ("12.3", "awake"), "golden": ("16.6", "awake"), "sunset": ("17.55", "awake"), "dusk": ("18.3", "awake"),
        "nightfall": ("18.9", "awake"), "evening": ("20", "awake"), "night": ("22", "asleep"),
        "rainday": ("14w", "awake&roof"), "raindusk": ("17.9w", "awake&roof"), "rainnight": ("20w", "awake&roof"), "rainsleep": ("22w", "asleep&roof")}

if __name__ == "__main__":
    out = Path(sys.argv[1])
    for name in sys.argv[2:] or FILM:
        hour, person = FILM[name]
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(["node", str(Path(__file__).with_name("render_river.mjs")), tmp, f"{name}={hour},90,0,112"], check=True,
                           env={**os.environ, "VIEW": f"?tall&person={person}", "PHONE": "1"})
            for kind in (name, f"phone-{name}"):
                (out / kind).mkdir(parents=True, exist_ok=True)
                for i, frame in enumerate(loop(sorted(Path(tmp).glob(f"{kind}-[0-9][0-9][0-9].png")))):
                    Image.fromarray(frame).save(out / kind / f"{i:03}.jpg", quality=97, subsampling=0)
