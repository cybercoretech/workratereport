"""Renders the section pictures: page headers and the pictures shown when a link is shared.

    python brand/tools/avatars/make_sections.py [name ...]

Needs Blender 5, numpy and Pillow. No names = all of them. About three minutes.
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / 'public/sections'
SHARE = json.loads((ROOT / 'src/data/sections.json').read_text())
HEADERS = 'matches wrestlers vault champions now columns lists watch dna'.split()


def card(png, words):
    """A shared-link picture: darker on the left, with the logo and the section's name."""
    im = Image.open(png).convert('RGB'); w, h = im.size
    shade = Image.new('L', (w, 1)); shade.putdata([int(max(0, 205 * (1 - x / (w * .60)))) for x in range(w)])
    im.paste((8, 6, 11), mask=shade.resize((w, h)))
    logo = Image.open(ROOT / 'brand/wrw/wrw-logo.png').convert('RGBA'); logo = logo.crop(logo.getbbox()); logo.thumbnail((320, 240)); im.paste(logo, (60, 50), logo)
    lines = words.upper().split('|'); size = 132; draw = ImageDraw.Draw(im); font = lambda s: ImageFont.truetype(ROOT / 'brand/fonts/Anton-Regular.ttf', s)
    while max(draw.textlength(t, font(size)) for t in lines) > 560: size -= 4
    for i, t in enumerate(reversed(lines)): draw.text((60, h - 56 - i * size * 1.14), t, (246, 241, 230), font(size), anchor='ls')
    return im


if __name__ == '__main__':
    names = sys.argv[1:] or list(SHARE); (OUT / 'share').mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tex, tempfile.TemporaryDirectory() as wide, tempfile.TemporaryDirectory() as share:
        subprocess.run([sys.executable, HERE / 'textures.py', tex], check=True)
        for out, size, want in ((wide, '1600x560', [n for n in names if n in HEADERS]), (share, '1200x630', names)):
            if want: subprocess.run(['blender', '-b', '-P', HERE / 'scenes.py', '--', tex, out, size, '32', *want], check=True, stdout=subprocess.DEVNULL)
        for n in names:
            if n in HEADERS: Image.open(f'{wide}/{n}.png').convert('RGB').save(OUT / f'{n}.webp', quality=86, method=6)
            card(f'{share}/{n}.png', SHARE[n]).save(OUT / f'share/{n}.jpg', quality=84, optimize=True, progressive=True)
