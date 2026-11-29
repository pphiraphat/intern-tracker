# Joins numbered frames into an animated WebP (used by record-demos.ts).
# Full colour and sharp text, unlike GIF's 256-colour palette; identical consecutive frames are merged
# into one longer frame, so long pauses cost nothing.
# Usage: python scripts/frames-to-webp.py <frames-dir> <out.webp> <width> <ms-per-frame> [last-frame-ms]
import os
import sys

from PIL import Image, ImageChops

src, out, width, ms = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
last_ms = int(sys.argv[5]) if len(sys.argv) > 5 else ms

frames, durations = [], []
for name in sorted(f for f in os.listdir(src) if f.lower().endswith((".png", ".jpg", ".jpeg"))):
    img = Image.open(os.path.join(src, name)).convert("RGB")
    if img.width != width:
        img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    # every frame of an animation must have one size (a stray frame can differ by a pixel or two)
    if frames and img.size != frames[0].size:
        img = img.resize(frames[0].size, Image.LANCZOS)
    if frames and ImageChops.difference(img, frames[-1]).getbbox() is None:
        durations[-1] += ms  # same picture as before: just show it longer
        continue
    frames.append(img)
    durations.append(ms)
durations[-1] = max(durations[-1], last_ms)

frames[0].save(out, save_all=True, append_images=frames[1:], duration=durations, loop=0, quality=82, method=4)
print(f"{out}: {len(frames)} frames, {sum(durations) / 1000:.1f}s, {os.path.getsize(out) // 1024} KB")
