"""Models and renders the 12 member avatars (also the forum's room pictures) in Blender.

    python brand/tools/avatars/make.py [name ...]

Needs Blender 5, numpy and Pillow. No names = all of them. About two minutes.
"""
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'public/avatars'
ALL = 'bell belt boots chair emblem ladder mask mic ref ropes stars turnbuckle'.split()


def save(png, name):
    Image.open(png).convert('RGB').resize((320, 320), Image.LANCZOS).save(OUT / f'{name}.webp', quality=88, method=6)


if __name__ == '__main__':
    names = sys.argv[1:] or ALL
    # Two folders: some pictures share a name with the model they're wrapped on.
    with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryDirectory() as out:
        subprocess.run([sys.executable, HERE / 'textures.py', tmp], check=True)
        subprocess.run(['blender', '-b', '-P', HERE / 'render.py', '--', tmp, out, '640', '40', *names], check=True)
        for n in names:
            save(f'{out}/{n}.png', n)
