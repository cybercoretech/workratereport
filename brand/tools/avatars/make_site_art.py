"""Renders the wrenches into public/brand/, on a clear background.

    python brand/tools/avatars/make_site_art.py

Needs Blender 5, numpy and Pillow.
"""
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
if __name__ == '__main__':
    names = ['wrenches']
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([sys.executable, HERE / 'textures.py', tmp], check=True)
        subprocess.run(['blender', '-b', '-P', HERE / 'site_art.py', '--', tmp, tmp, '900', '48', *names], check=True, stdout=subprocess.DEVNULL)
        for name in names:
            im = Image.open(f'{tmp}/{name}.png').convert('RGBA'); im = im.crop(im.getbbox()); im.thumbnail((560, 560), Image.LANCZOS)
            im.save(HERE.parents[2] / f'public/brand/{name}.webp', quality=88, method=6); print(name, im.size)
