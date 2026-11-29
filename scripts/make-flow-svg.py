# Generates assets/architecture.svg: a self-playing (looping) animation of how data moves through
# InternTracker, for the README (GitHub shows SVG animations in <img> but runs no scripts or buttons;
# the interactive version with play/step buttons is the /how-it-works page).
# Usage: python scripts/make-flow-svg.py
import os

W, H = 224, 64
NODES = {
    "you": (110, 70, "You", "phone / laptop"),
    "ext": (110, 200, "Chrome extension", "one click on a posting"),
    "gmail": (110, 330, "Gmail", "read-only"),
    "app": (458, 135, "InternTracker", "Next.js on Vercel"),
    "script": (458, 330, "Apps Script", "inside the Sheet"),
    "gemini": (806, 50, "Gemini", "AI extraction"),
    "sheet": (806, 190, "Google Sheet", "the database"),
    "calendar": (806, 330, "Google Calendar", "deadlines & interviews"),
}
STEPS = [
    ("you", "app", "1  You paste a link, text or screenshot"),
    ("ext", "app", "2  …or one click in the Chrome extension on any posting page"),
    ("app", "gemini", "3  Gemini extracts the fields as strict JSON — never guessing"),
    ("gemini", "app", "4  Validated with Zod · unclear fields flagged for review"),
    ("app", "sheet", "5  Saved as a row in your own Google Sheet"),
    ("app", "calendar", "6  Closing date → calendar event with reminders"),
    ("script", "gmail", "7  Every hour: Apps Script reads new HR emails (read-only)"),
    ("script", "app", "8  Matched emails are classified → status moves forward"),
]
SLOT = 2.2  # seconds per step
# icons, same as src/components/FlowExplorer.tsx: full-colour service logos from src/lib/brandIcons.json
# always in the brand colour; a person icon for "You"
import json
BRAND = json.load(open("src/lib/brandIcons.json", encoding="utf-8"))["icons"]
PERSON = ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"]
LOGO = ('<rect width="32" height="32" rx="10" fill="{bg}"/><g fill="{fg}"><rect x="7" y="13.5" width="5" height="11.5" rx="1.2"/>'
        '<path d="M7.7 7h16.6a1.2 1.2 0 0 1 1.2 1.2v2.6a1.2 1.2 0 0 1-1.2 1.2h-4.8v11.8a1.2 1.2 0 0 1-1.2 1.2h-2.6a1.2 1.2 0 0 1-1.2-1.2V12H7.7a1.2 1.2 0 0 1-1.2-1.2V8.2A1.2 1.2 0 0 1 7.7 7z"/></g>')


def icon(n, x, y, on):
    if n == "app":
        return f'<svg x="{x}" y="{y}" width="28" height="28" viewBox="0 0 32 32">' + LOGO.format(bg="#ffffff" if on else "#0b0b0c", fg="#0b0b0c" if on else "#ffffff") + "</svg>"
    if n == "you":
        paths = "".join(f'<path d="{d}"/>' for d in PERSON)
        stroke = "#ffffff" if on else "#0b0b0c"
        return f'<svg x="{x}" y="{y}" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="{stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">{paths}</svg>'
    b = BRAND[n]
    # each logo is drawn twice (idle + active box): give the second copy its own ids
    inner = b["svg"].replace(f'"{n}-', f'"{n}-on-').replace(f'#{n}-', f'#{n}-on-') if on else b["svg"]
    return f'<svg x="{x + 1}" y="{y + 1}" width="26" height="26" viewBox="{b["viewBox"]}">{inner}</svg>'

TOTAL = SLOT * len(STEPS)


def center(n):
    x, y, *_ = NODES[n]
    return x + W / 2, y + H / 2


def path(a, b):
    ax, ay = center(a)
    bx, by = center(b)
    if abs(bx - ax) > 40:
        sx = ax + (W / 2 if bx > ax else -W / 2)
        ex = bx + (-W / 2 if bx > ax else W / 2)
        mx = (sx + ex) / 2
        return f"M {sx:.0f} {ay:.0f} C {mx:.0f} {ay:.0f}, {mx:.0f} {by:.0f}, {ex:.0f} {by:.0f}"
    sy = ay + (H / 2 if by > ay else -H / 2)
    ey = by + (-H / 2 if by > ay else H / 2)
    return f"M {ax:.0f} {sy:.0f} L {bx:.0f} {ey:.0f}"


def window(i, pad=0.0):
    """keyTimes for 'on' during step i only (fractions of the loop)."""
    s = i * SLOT / TOTAL
    e = (i + 1) * SLOT / TOTAL
    return max(0.0, s + pad), min(1.0, e - pad)


out = []
add = out.append
add(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1140 470" width="1140" height="470" role="img" aria-label="InternTracker architecture: animated data flow">')
add('<style>text{font-family:-apple-system,"Segoe UI",Helvetica,Arial,sans-serif}</style>')
add('<rect width="1140" height="470" rx="28" fill="#f8fafd" stroke="#e3e5e8"/>')
for a, b, _ in STEPS:
    add(f'<path d="{path(a, b)}" fill="none" stroke="#e3e5e8" stroke-width="2"/>')
# active edge + moving dot per step
for i, (a, b, _) in enumerate(STEPS):
    s, e = window(i)
    d = path(a, b)
    on = f'values="0;0;1;1;0;0" keyTimes="0;{s:.4f};{s + 0.001:.4f};{e - 0.001:.4f};{e:.4f};1"'
    add(f'<path d="{d}" fill="none" stroke="#0b0b0c" stroke-width="3" stroke-dasharray="8 7" opacity="0">')
    add(f'  <animate attributeName="opacity" dur="{TOTAL}s" repeatCount="indefinite" {on}/></path>')
    add(f'<circle r="9" fill="#1967d2" opacity="0">')
    add(f'  <animate attributeName="opacity" dur="{TOTAL}s" repeatCount="indefinite" {on}/>')
    add(f'  <animateMotion dur="{TOTAL}s" repeatCount="indefinite" path="{d}" keyPoints="0;0;1;1" keyTimes="0;{s:.4f};{e - 0.02:.4f};1" calcMode="linear"/></circle>')
# nodes: highlighted (black) while they take part in the current step
for n, (x, y, label, sub) in NODES.items():
    active = [i for i, (a, b, _) in enumerate(STEPS) if n in (a, b)]
    vals, times = ["0"], ["0"]
    for i in active:
        s, e = window(i)
        vals += ["0", "1", "1", "0"]
        times += [f"{s:.4f}", f"{s + 0.001:.4f}", f"{e - 0.001:.4f}", f"{e:.4f}"]
    vals.append("0")
    times.append("1")
    anim = f'<animate attributeName="opacity" dur="{TOTAL}s" repeatCount="indefinite" values="{";".join(vals)}" keyTimes="{";".join(times)}"/>'
    ix, iy, tx = x + 16, y + (H - 28) // 2, x + 56
    add(f'<rect x="{x}" y="{y}" width="{W}" height="{H}" rx="18" fill="#ffffff" stroke="#e3e5e8" stroke-width="2"/>')
    add(icon(n, ix, iy, False))
    add(f'<text x="{tx}" y="{y + 28}" font-size="17" font-weight="600" fill="#0b0b0c">{label}</text>')
    add(f'<text x="{tx}" y="{y + 48}" font-size="12.5" fill="#5f6368">{sub.replace("&", "&amp;")}</text>')
    add(f'<g opacity="0">{anim}<rect x="{x}" y="{y}" width="{W}" height="{H}" rx="18" fill="#0b0b0c"/>')
    add(icon(n, ix, iy, True))
    add(f'<text x="{tx}" y="{y + 28}" font-size="17" font-weight="600" fill="#ffffff">{label}</text>')
    add(f'<text x="{tx}" y="{y + 48}" font-size="12.5" fill="#9aa0a6">{sub.replace("&", "&amp;")}</text></g>')
# caption per step
for i, (_, _, caption) in enumerate(STEPS):
    s, e = window(i)
    on = f'values="0;0;1;1;0;0" keyTimes="0;{s:.4f};{s + 0.001:.4f};{e - 0.001:.4f};{e:.4f};1"'
    add(f'<text x="570" y="440" text-anchor="middle" font-size="16" fill="#0b0b0c" opacity="0">{caption.replace("&", "&amp;")}')
    add(f'  <animate attributeName="opacity" dur="{TOTAL}s" repeatCount="indefinite" {on}/></text>')
add("</svg>")

os.makedirs("assets", exist_ok=True)
with open("assets/architecture.svg", "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(out) + "\n")
print(f"assets/architecture.svg written ({len(STEPS)} steps, {TOTAL:.1f}s loop)")
