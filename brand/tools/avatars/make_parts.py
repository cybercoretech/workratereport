"""Renders the pieces members build their Outlaw Territory wrestler from, into public/outlaw/parts/.

    python brand/tools/avatars/make_parts.py [start-of-a-name ...]

Needs Blender 5, numpy and Pillow. No names = all of them, about ten minutes. The list is src/data/otw-look.json.
"""
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'public/outlaw/parts'


def save(png):
    im = Image.open(png)
    if png.stem == 'bg': im.convert('RGB').save(OUT / 'bg.webp', quality=84, method=6)
    else: im.convert('RGBA').save(OUT / f'{png.stem}.webp', quality=84, alpha_quality=90, method=6)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tex, tempfile.TemporaryDirectory() as out:
        subprocess.run([sys.executable, HERE / 'textures.py', tex], check=True)
        subprocess.run(['blender', '-b', '-P', HERE / 'parts.py', '--', tex, out, '560', '16', *(sys.argv[1:] or ['all'])], check=True, stdout=subprocess.DEVNULL)
        for p in sorted(Path(out).glob('*.png')): save(p)
