"""Turn filmed frames into seamless animated AVIF loops, plus a JPEG still for reduced motion and old browsers.

python scripts/river_loops.py FRAMES_DIR OUT_DIR name [name ...]     (needs ffmpeg with libsvtav1, numpy, Pillow)
Frames past the loop length are cross-faded into its start, so the water never jumps.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

FPS, SECONDS = 15, 6
N = FPS * SECONDS


def loop(files):
    fade = len(files) - N
    assert 0 < fade < N, f"need {N + 1}..{2 * N - 1} frames, got {len(files)}"
    read = lambda i: np.asarray(Image.open(files[i]).convert("RGB"), dtype=np.float32)
    for i in range(N):
        a = read(i)
        if i < fade:
            t = (i + .5) / fade
            w = t * t * (3 - 2 * t)
            a = a * w + read(N + i) * (1 - w)
        yield np.uint8(a + .5)


def encode(frames, path, crf=33):
    frames = iter(frames)
    first = next(frames)
    h, w, _ = first.shape
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(FPS), "-i", "-",
                           "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libsvtav1", "-preset", "4", "-crf", str(crf), "-pix_fmt", "yuv420p10le",
                           "-svtav1-params", "tune=0:keyint=-1:enable-tf=0:qp-scale-compress-strength=3", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "iec61966-2-1", "-color_range", "tv",
                           "-loop", "0", str(path)], stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    ff.stdin.write(first.tobytes())
    for f in frames:
        ff.stdin.write(f.tobytes())
    ff.stdin.close()
    assert ff.wait() == 0, f"ffmpeg failed on {path}"
    print(path.name, f"{path.stat().st_size / 1e6:.2f} MB", flush=True)


if __name__ == "__main__":
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[3:]:
        frames = list(loop(sorted(src.glob(f"{name}-[0-9][0-9][0-9].png"))))
        encode(frames, out / f"river-{name}.avif")
        Image.fromarray(frames[0]).save(out / f"river-{name}.jpg", quality=86, optimize=True, progressive=True)
