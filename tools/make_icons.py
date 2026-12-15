"""Draws the app icon: an o with two dots on black, a surprised little face for the moment a sentence clicks.
Original artwork, drawn entirely by this script (no third-party image).
Writes public/ (svg, 192, 512, maskable, apple-touch), landing/icon.svg and tools/art/icon-1024.png and icon-ios-1024.png.
Desktop icons come from that last file:  npx tauri icon tools/art/icon-1024.png
Needs: pip install pillow"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BG, LETTER = "#111111", "#f8f3e7"
DOT_COLORS = ["#2f5bff", "#e5322d"]                      # der blue, die red: the two dots are the umlaut
DOTS, DOT_R = [(23, 15), (41, 15)], 5                    # on a 64 x 64 grid
RING, RING_R, STROKE = (32, 39), 13.5, 7.5


def tile(size: int, rounded: bool = True, scale: float = 1.0) -> Image.Image:
    S = size * 4
    u = S / 64
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(4 * u) if rounded else 0, fill=BG)

    def box(cx, cy, r):
        x, y = 32 + (cx - 32) * scale, 32 + (cy - 32) * scale
        return [(x - r * scale) * u, (y - r * scale) * u, (x + r * scale) * u, (y + r * scale) * u]

    for (cx, cy), col in zip(DOTS, DOT_COLORS):
        d.ellipse(box(cx, cy, DOT_R), fill=col)
    d.ellipse(box(*RING, RING_R + STROKE / 2), fill=LETTER)
    d.ellipse(box(*RING, RING_R - STROKE / 2), fill=BG)
    return im.resize((size, size), Image.LANCZOS)


svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
       f'<rect width="64" height="64" rx="4" fill="{BG}"/>'
       + "".join(f'<circle cx="{x}" cy="{y}" r="{DOT_R}" fill="{c}"/>' for (x, y), c in zip(DOTS, DOT_COLORS))
       + f'<circle cx="{RING[0]}" cy="{RING[1]}" r="{RING_R}" fill="none" stroke="{LETTER}" stroke-width="{STROKE}"/></svg>\n')
for f in (ROOT / "public" / "icon.svg", ROOT / "landing" / "icon.svg"):
    f.write_text(svg, encoding="utf-8", newline="\n")
tile(192).save(ROOT / "public" / "icon-192.png")
tile(512).save(ROOT / "public" / "icon-512.png")
tile(512, rounded=False, scale=0.8).save(ROOT / "public" / "icon-maskable-512.png")   # inside the mask's safe circle
tile(180, rounded=False).save(ROOT / "public" / "apple-touch-icon.png")               # iOS rounds it itself
tile(1024).save(ROOT / "tools" / "art" / "icon-1024.png")
tile(1024, rounded=False).convert("RGB").save(ROOT / "tools" / "art" / "icon-ios-1024.png")    # the App Store icon may not have transparency
print("icons written")
