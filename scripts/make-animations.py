# Builds the README animations as animated WebP (full colour and sharp text; GIF's 256-colour palette
# blurred the UI and lost small brand colours):
#   assets/flow-add.webp, flow-gmail.webp, flow-sheet.webp — one frame per step of /how-it-works
#   assets/tour.webp — the app's main screens (from assets/screenshots, made with the dev-only /demo pages)
# Frames for the flows: screenshots of /how-it-works?flow=<id>&step=<n> at 1440px wide, 2x scale, saved
# as <frames>/<flow>-<n>.png. Usage: python scripts/make-animations.py [<frames-dir>]   (no dir: tour only)
import os
import sys

from PIL import Image

FRAMES = sys.argv[1] if len(sys.argv) > 1 else None
OUT_W = 1600
FLOWS = {"add": 8, "gmail": 7, "sheet": 5}
# region of a 2880px-wide frame that holds the flow tabs, the diagram and the step caption
CROP = (110, 540, 2770, 2150)


def scaled(img: Image.Image, width: int = OUT_W) -> Image.Image:
    img = img.convert("RGB")
    return img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)


def save(path: str, frames: list, durations) -> None:
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=durations, loop=0, quality=85, method=4)
    print(f"{path}: {len(frames)} frames, {os.path.getsize(path) // 1024} KB")


os.makedirs("assets", exist_ok=True)
for flow, n in (FLOWS.items() if FRAMES else []):
    frames = [scaled(Image.open(os.path.join(FRAMES, f"{flow}-{i}.png")).crop(CROP)) for i in range(1, n + 1)]
    save(f"assets/flow-{flow}.webp", frames, [2400] * (n - 1) + [3600])


# Tour: each screen fitted into the same 16:10 canvas (top part of tall pages), white background.
def fit(name: str, crop_h_ratio: float = 0.625) -> Image.Image:
    img = Image.open(f"assets/screenshots/{name}.png").convert("RGB")
    canvas = Image.new("RGB", (img.width, round(img.width * crop_h_ratio)), "white")
    canvas.paste(img.crop((0, 0, img.width, min(img.height, canvas.height))), (0, 0))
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
save("assets/tour.webp", [scaled(t) for t in tour], [3000, 3500, 3000, 3000, 3500])
