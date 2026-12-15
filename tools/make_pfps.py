"""Profile pictures: five flat Bauhaus variants of the Achso logo (an o with two dots), as SVG.  python tools/make_pfps.py
Same geometry as tools/make_icons.py, on a 64 grid scaled to 256. Colours are the Bauhaus palette; the dots are der and die."""
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'public' / 'pfps'
INK, CREAM, BLUE, RED, YELLOW = '#111111', '#f8f3e7', '#2f5bff', '#e5322d', '#f2b705'
# name: (background, ring, left dot, right dot)
VARIANTS = {
    'p1': (INK, CREAM, BLUE, RED),
    'p2': ('#1e48d6', CREAM, YELLOW, INK),
    'p3': (YELLOW, INK, BLUE, RED),
    'p4': ('#c8241f', CREAM, INK, YELLOW),
    'p5': (CREAM, INK, RED, BLUE),
}


def svg(bg, ring, a, b):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">'
            f'<rect width="256" height="256" fill="{bg}"/>'
            f'<circle cx="92" cy="60" r="20" fill="{a}"/><circle cx="164" cy="60" r="20" fill="{b}"/>'
            f'<circle cx="128" cy="156" r="54" fill="none" stroke="{ring}" stroke-width="30"/></svg>\n')


for old in OUT.glob('p*.svg'):
    old.unlink()
for name, v in VARIANTS.items():
    (OUT / f'{name}.svg').write_text(svg(*v), encoding='utf-8', newline='\n')
print(len(VARIANTS), 'pfps written')
