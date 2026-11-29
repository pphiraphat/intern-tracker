# Builds the README GIFs (they play like short clips on GitHub, with its pause button):
#   assets/flow-add.gif, assets/flow-gmail.gif, assets/flow-sheet.gif — one frame per step of /how-it-works
#   assets/tour.gif — the app's main screens (from assets/screenshots, made with the dev-only /demo pages)
# Frames for the flows: screenshots of /how-it-works?flow=<id>&step=<n> at 1440px wide, 2x scale, saved
# as <frames>/<flow>-<n>.png. Usage: python scripts/make-gifs.py <frames-dir>
import os
import shutil
import subprocess
import sys
import tempfile

from PIL import Image

FRAMES = sys.argv[1] if len(sys.argv) > 1 else None
OUT_W = 1100
FLOWS = {"add": 7, "gmail": 7, "sheet": 5}
# region of a 2880px-wide frame that holds the flow tabs, the diagram and the step caption
CROP = (110, 540, 2770, 2150)


def to_gif_frame(img: Image.Image, width: int = OUT_W, dither: bool = False) -> Image.Image:
    """FASTOCTREE keeps small brand colours (logos, badges); dithering smooths the tour's soft background glow."""
    img = img.convert("RGB")
    h = round(img.height * width / img.width)
    return img.resize((width, h), Image.LANCZOS).quantize(
        colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG if dither else Image.Dither.NONE
    )


def save(path: str, frames: list, durations) -> None:
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=durations, loop=0, optimize=True, disposal=1)
    print(f"{path}: {len(frames)} frames, {os.path.getsize(path) // 1024} KB")


os.makedirs("assets", exist_ok=True)
for flow, n in (FLOWS.items() if FRAMES else []):
    frames = [to_gif_frame(Image.open(os.path.join(FRAMES, f"{flow}-{i}.png")).crop(CROP)) for i in range(1, n + 1)]
    save(f"assets/flow-{flow}.gif", frames, [2400] * (n - 1) + [3600])


# Tour: each screen fitted into the same 16:10 canvas (top part of tall pages), white background.
def fit(name: str, crop_h_ratio: float = 0.625) -> Image.Image:
    img = Image.open(f"assets/screenshots/{name}.png").convert("RGB")
    canvas = Image.new("RGB", (img.width, round(img.width * crop_h_ratio)), "white")
    top = img.crop((0, 0, img.width, min(img.height, canvas.height)))
    canvas.paste(top, (0, 0))
    return canvas


def phone(name: str) -> Image.Image:
    """A phone screenshot centred on a wide canvas, so all tour frames share one size."""
    img = Image.open(f"assets/screenshots/{name}.png").convert("RGB")
    canvas = Image.new("RGB", (2880, 1800), "#f8fafd")
    h = 1700
    shot = img.crop((0, 0, img.width, min(img.height, round(h * img.width / 800))))
    shot = shot.resize((round(shot.width * h / shot.height), h), Image.LANCZOS)
    canvas.paste(shot, ((canvas.width - shot.width) // 2, 50))
    return canvas


tour = [fit("dashboard"), fit("add"), fit("edit"), phone("mobile-dashboard"), fit("how-it-works")]
durations = [3.0, 3.5, 3.0, 3.0, 3.5]
ffmpeg = shutil.which("ffmpeg")
if ffmpeg:
    # ffmpeg makes a palette per frame and dithers, so the soft background glow and the small coloured
    # badges both survive (Pillow's quantizer loses one or the other on these full-page screenshots)
    with tempfile.TemporaryDirectory() as tmp:
        lines = []
        for i, img in enumerate(tour):
            f = os.path.join(tmp, f"{i}.png")
            img.save(f)
            lines += [f"file '{f.replace(os.sep, '/')}'", f"duration {durations[i]}"]
        lines.append(f"file '{os.path.join(tmp, f'{len(tour) - 1}.png').replace(os.sep, '/')}'")
        listing = os.path.join(tmp, "list.txt")
        with open(listing, "w", encoding="utf-8") as fh:
            fh.write("\n".join(lines) + "\n")
        subprocess.run(
            [ffmpeg, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listing,
             "-vf", f"scale={OUT_W}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=single[p];[b][p]paletteuse=new=1:dither=sierra2_4a",
             "-loop", "0", "assets/tour.gif"],
            check=True,
        )
    print(f"assets/tour.gif: {len(tour)} frames (ffmpeg), {os.path.getsize('assets/tour.gif') // 1024} KB")
else:
    save("assets/tour.gif", [to_gif_frame(t, dither=True) for t in tour], [round(d * 1000) for d in durations])
