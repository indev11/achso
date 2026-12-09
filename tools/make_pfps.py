"""Profile pictures: six clay "o" characters as SVG, so they stay sharp at any size.  python tools/make_pfps.py"""
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'public' / 'pfps'

INK = '#16213a'


def eye(x, y=118, r=11):
    return (f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r * 1.25}" fill="{INK}"/>'
            f'<circle cx="{x + 4}" cy="{y - 5}" r="{r * .34}" fill="#fff"/>')


def eyes(y=118, dx=30, r=11):
    return eye(128 - dx, y, r) + eye(128 + dx, y, r)


def line(d, w=9):
    return f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'


def cheeks(c='#ff6b81'):
    return ''.join(f'<ellipse cx="{128 + s * 55}" cy="148" rx="14" ry="9" fill="{c}" opacity=".45"/>' for s in (-1, 1))


def dots():
    """The two dots of the o-umlaut, as clay beads above the head."""
    return ''.join(f'<circle cx="{128 + s * 27}" cy="34" r="15" fill="url(#ball)"/><circle cx="{128 + s * 27 - 4}" cy="29" r="4" fill="#fff" opacity=".7"/>' for s in (-1, 1))


# name: (background top, background bottom, body light, body, body dark, face)
FACES = {
    'p1': ('#bfe6ff', '#7cc7f7', '#7fd0ff', '#2ba4ee', '#1670b4',                       # smiling
           eyes() + line('M104 150q24 24 48 0') + cheeks()),
    'p2': ('#ffd9c2', '#ffab85', '#ffb59a', '#ff7a59', '#c94a2e',                       # winking
           eye(98) + line('M147 119q11 -12 24 0') +
           line('M106 148q22 28 44 0') + cheeks('#e0364f')),
    'p3': ('#d5f5dc', '#93dfab', '#9beab4', '#3fc47c', '#1f8751',                       # glasses
           eyes(r=8) + ''.join(f'<circle cx="{128 + s * 31}" cy="118" r="26" fill="#fff" fill-opacity=".16" stroke="{INK}" stroke-width="7"/>' for s in (-1, 1)) +
           line('M123 116q5 -7 10 0', 7) + line('M112 160q16 12 32 0')),
    'p4': ('#e6dcff', '#bfa8ff', '#c6b2ff', '#8f6cf0', '#5a3db8',                       # surprised: "Ach so!"
           eyes(y=112) + f'<ellipse cx="128" cy="162" rx="17" ry="21" fill="{INK}"/><ellipse cx="128" cy="172" rx="9" ry="7" fill="#ff7a8e"/>' + cheeks('#ff6fb0')),
    'p5': ('#ffecbd', '#ffd263', '#ffe08a', '#f7b924', '#bd8300',                       # calm, eyes closed
           line('M88 118q13 13 26 0') + line('M142 118q13 13 26 0') + line('M112 152q16 14 32 0') + cheeks('#ff7a3d')),
    'p6': ('#ffd6e4', '#ff9dbd', '#ffa9c6', '#f2598c', '#b4285b',                       # cheeky, tongue out
           eyes() + f'<path d="M102 148h52q-4 26 -26 26t-26 -26z" fill="{INK}"/><path d="M116 164q12 -9 24 0q-2 18 -12 18t-12 -18z" fill="#ff8fa6"/>' + cheeks('#d12a5c')),
}


def svg(top, bottom, light, body, dark, face):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop stop-color="{top}"/><stop offset="1" stop-color="{bottom}"/></linearGradient>
<radialGradient id="ball" cx=".36" cy=".3" r=".8"><stop stop-color="{light}"/><stop offset=".55" stop-color="{body}"/><stop offset="1" stop-color="{dark}"/></radialGradient>
<radialGradient id="shine"><stop stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<radialGradient id="floor"><stop stop-color="{dark}" stop-opacity=".55"/><stop offset="1" stop-color="{dark}" stop-opacity="0"/></radialGradient>
</defs>
<rect width="256" height="256" fill="url(#bg)"/>
<ellipse cx="128" cy="226" rx="92" ry="22" fill="url(#floor)"/>
{dots()}
<path d="M128 58c56 0 90 34 90 82s-34 84-90 84-90-36-90-84 34-82 90-82z" fill="url(#ball)"/>
<ellipse cx="90" cy="92" rx="38" ry="24" transform="rotate(-32 90 92)" fill="url(#shine)"/>
{face}
</svg>
'''


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('*'):
        old.unlink()
    for name, parts in FACES.items():
        (OUT / f'{name}.svg').write_text(svg(*parts), encoding='utf-8', newline='\n')
    print(f'{len(FACES)} pictures in {OUT}')
