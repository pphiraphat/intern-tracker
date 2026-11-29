# Builds the README GIFs (GitHub shows its play/pause button on GIFs).
# Source: assets/video/<name>.mp4 when there is one (the 2x recording), else assets/<name>.webp.
# Sharp and small: the GIF is ~2x the size it is shown at (1800px for a 900px slot), with no dithering, and
# each frame stores only the rectangle that changed (diff_mode=rectangle), with one palette built from those
# changes — so a UI clip where little moves stays a few MB even at 1800px.
# Usage: python scripts/webp-to-gif.py [name ...]   (default: every assets/*.webp)
import glob
import os
import subprocess
import sys
import tempfile

from PIL import Image

WIDTH = {"demo-mobile": 780}  # phone: shown at 320px; other clips from video: 1800px; WebP-only: as they are
FILTER = "split[a][b];[a]palettegen=max_colors=256:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle"
names = sys.argv[1:] or [os.path.basename(p)[:-5] for p in sorted(glob.glob("assets/*.webp"))]


def ffmpeg(args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)


for name in names:
    out = f"assets/{name}.gif"
    video = f"assets/video/{name}.mp4"
    if os.path.exists(video):
        w = WIDTH.get(name, 1800)
        ffmpeg(["-i", video, "-vf", f"fps=10,scale={w}:-1:flags=lanczos,{FILTER}", "-loop", "0", out])
    else:
        im = Image.open(f"assets/{name}.webp")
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
            ffmpeg(["-f", "concat", "-safe", "0", "-i", listing, "-vf", FILTER, "-loop", "0", out])
    print(f"{out}: {os.path.getsize(out) // 1024} KB")
