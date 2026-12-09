"""Draws the ready-made profile pictures: the app's little "o with eyes" face in different colours and moods.
Original artwork, drawn entirely by this script (no third-party image). Writes public/pfps/p1.jpg ... p22.jpg.
Needs: pip install pillow"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public" / "pfps"
SIZE, UP = 256, 4
COLOURS = [("#0b0c0f", "#2ba4ee"), ("#14324a", "#7fd1ff"), ("#3a1d4d", "#d9a8ff"), ("#4a1d2a", "#ff9db1"), ("#4a2f14", "#ffc46b"),
           ("#14432f", "#6fe0a8"), ("#1d2452", "#9db0ff"), ("#454314", "#f0e36a"), ("#123f42", "#6fe3e6"), ("#4d2016", "#ff9a76"),
           ("#262a33", "#c9d1e0")]
WHITE = "#f2f3f5"


def face(n: int) -> Image.Image:
    bg, accent = COLOURS[n % len(COLOURS)]
    mood = (n // len(COLOURS) * 3 + n) % 6
    u = SIZE * UP / 64
    im = Image.new("RGB", (SIZE * UP, SIZE * UP), bg)
    d = ImageDraw.Draw(im)
    box = lambda cx, cy, rx, ry: [(cx - rx) * u, (cy - ry) * u, (cx + rx) * u, (cy + ry) * u]
    line = lambda pts, w: d.line([(x * u, y * u) for x, y in pts], fill=accent, width=int(w * u), joint="curve")
    # eyes
    if mood == 2:                                    # winking
        d.ellipse(box(23, 21, 5, 5), fill=accent)
        line([(36, 22), (41, 19), (46, 22)], 3)
    elif mood == 4:                                  # glad, eyes shut
        line([(18, 23), (23, 18), (28, 23)], 3)
        line([(36, 23), (41, 18), (46, 23)], 3)
    else:
        for x in (23, 41):
            d.ellipse(box(x, 21, 5, 5 if mood != 3 else 7), fill=accent)
    # mouth
    if mood in (0, 3):                               # "ohh"
        d.ellipse(box(32, 43, 14, 14), fill=WHITE)
        d.ellipse(box(32, 43, 7, 7), fill=bg)
    elif mood in (1, 4):                             # smile
        d.chord(box(32, 36, 17, 17), 0, 180, fill=WHITE)
    elif mood == 2:                                  # grin
        d.rounded_rectangle([17 * u, 37 * u, 47 * u, 49 * u], radius=6 * u, fill=WHITE)
    else:                                            # small round mouth
        d.ellipse(box(32, 44, 8, 8), fill=WHITE)
    return im.resize((SIZE, SIZE), Image.LANCZOS)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for i in range(22):
        face(i).save(OUT / f"p{i + 1}.jpg", quality=88)
    print("22 pictures written")
