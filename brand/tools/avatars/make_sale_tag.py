"""Renders the opening sale's tag into public/brand/sale-tag.webp, on a clear background.

    python brand/tools/avatars/make_sale_tag.py

Needs Blender 5, numpy and Pillow.
"""
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([sys.executable, HERE / 'textures.py', tmp], check=True)
        subprocess.run(['blender', '-b', '-P', HERE / 'sale_tag.py', '--', tmp, tmp, '900', '48', 'sale_tag'], check=True, stdout=subprocess.DEVNULL)
        im = Image.open(f'{tmp}/sale_tag.png').convert('RGBA'); im = im.crop(im.getbbox()); im.thumbnail((420, 420), Image.LANCZOS)
        im.save(HERE.parents[2] / 'public/brand/sale-tag.webp', quality=88, method=6)
