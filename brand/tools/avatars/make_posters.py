"""Outlaw Territory wanted posters: the square portrait and the picture shown when a link is shared.

    python brand/tools/avatars/make_posters.py SCRIPT slug ...
    python brand/tools/avatars/make_posters.py roster_three.py blackout tartarus

Needs Blender 5, numpy and Pillow. The words come from src/data/otw-roster.json. About twelve seconds each.
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / 'public/outlaw/roster'
PEOPLE = {p['slug']: p for g in json.loads((ROOT / 'src/data/otw-roster.json').read_text()) for p in g['people']}
PAPER, INK, RED, LEFT, WIDE = (214, 195, 153), (35, 23, 9), (142, 20, 32), 52, 510


def font(size): return ImageFont.truetype(ROOT / 'brand/fonts/Anton-Regular.ttf', size)


def wrap(draw, words, f):
    lines = ['']
    for w in words.split():
        longer = f'{lines[-1]} {w}'.strip()
        if draw.textlength(longer, f) <= WIDE: lines[-1] = longer
        else: lines.append(w)
    return lines


def card(png, p):
    im = Image.new('RGB', (1200, 630), PAPER); d = ImageDraw.Draw(im)
    d.rectangle((14, 14, 1185, 615), outline=INK, width=5)
    im.paste(INK, (612, 42, 1158, 588)); im.paste(Image.open(png).convert('RGB').resize((536, 536), Image.LANCZOS), (617, 47))
    d.text((LEFT, 230), 'WANTED', INK, font(168), anchor='ls')
    lines = p['name'].upper().replace('” ', '”|').split('|'); size = 72 if len(lines) == 1 else 60  # a nickname gets its own line
    while max(d.textlength(t, font(size)) for t in lines) > WIDE: size -= 1
    y = 332
    for i, t in enumerate(lines): y = 332 - 10 * (len(lines) - 1) + i * int(size * 1.12); d.text((LEFT, y), t, RED, font(size), anchor='ls')
    for i, t in enumerate(wrap(d, f"Blackballed: {p['why']}", font(36))): d.text((LEFT, y + 71 + i * 48), t, INK, font(36), anchor='ls')
    d.text((LEFT, 580), 'OUTLAW TERRITORY WRESTLING  /  WORKRATEREPORT.COM', INK, font(24), anchor='ls')
    return im


if __name__ == '__main__':
    script, *names = sys.argv[1:]
    with tempfile.TemporaryDirectory() as tex, tempfile.TemporaryDirectory() as out:
        subprocess.run([sys.executable, HERE / 'textures.py', tex], check=True)
        subprocess.run(['blender', '-b', '-P', HERE / script, '--', tex, out, '640', '40', *names], check=True, stdout=subprocess.DEVNULL)
        for n in names:
            Image.open(f'{out}/{n}.png').convert('RGB').save(OUT / f'{n}.webp', quality=88, method=6)
            card(f'{out}/{n}.png', PEOPLE[n]).save(OUT / f'{n}-share.jpg', quality=88, optimize=True, progressive=True)
