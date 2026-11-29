# Turns the README's animated WebP files (assets/*.webp) into GIFs, so GitHub shows its play/pause button.
# Each frame gets its own 256-colour palette (ffmpeg palettegen per frame) with no dithering, which keeps
# UI text far sharper than one shared palette. Frame timings are kept.
# Usage: python scripts/webp-to-gif.py [name ...]   (default: every assets/*.webp)
import glob
import os
import subprocess
import sys
import tempfile

from PIL import Image

WIDTH = {"demo-mobile": 520}  # everything else: 1200px wide
names = sys.argv[1:] or [os.path.basename(p)[:-5] for p in sorted(glob.glob("assets/*.webp"))]

for name in names:
    src = f"assets/{name}.webp"
    out = f"assets/{name}.gif"
    im = Image.open(src)
    with tempfile.TemporaryDirectory() as tmp:
        lines = []
        for i in range(im.n_frames):
            im.seek(i)
            f = os.path.join(tmp, f"{i:05d}.png").replace(os.sep, "/")
            im.convert("RGB").save(f)
            lines += [f"file '{f}'", f"duration {(im.info.get('duration') or 100) / 1000:.3f}"]
        lines.append(lines[-2])  # concat demuxer: repeat the last file so its duration is honoured
        listing = os.path.join(tmp, "list.txt")
        with open(listing, "w", encoding="utf-8") as fh:
            fh.write("\n".join(lines) + "\n")
        w = WIDTH.get(name, 1200)
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listing,
             "-vf", f"scale={w}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=single:max_colors=256[p];[b][p]paletteuse=new=1:dither=none",
             "-loop", "0", out],
            check=True,
        )
    print(f"{out}: {im.n_frames} frames, {os.path.getsize(out) // 1024} KB")
