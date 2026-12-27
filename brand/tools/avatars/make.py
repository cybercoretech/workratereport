"""Models and renders the member avatars (also the forum's room pictures) in Blender.

    python brand/tools/avatars/make.py [name ...]

Needs Blender 5, numpy and Pillow. No names = all of them. A few minutes.
"""
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'public/avatars'
ALL = 'bell belt boots chair emblem ladder mask mic ref ropes stars turnbuckle'.split()
CHARACTERS = 'luchador announcer manager fan the-ref the-manager the-legend-killer darkstar'.split()
FRONT_ROW = 'rocker cowboy ghoul queen punk beast'.split()
BIG = {'the-manager': 640, 'the-ref': 640}  # shown large on the help and join pages


def save(png, name):
    Image.open(png).convert('RGB').resize((BIG.get(name, 320),) * 2, Image.LANCZOS).save(OUT / f'{name}.webp', quality=88, method=6)


if __name__ == '__main__':
    names = sys.argv[1:] or ALL + CHARACTERS + FRONT_ROW
    # Two folders: some pictures share a name with the model they're wrapped on.
    with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryDirectory() as out:
        subprocess.run([sys.executable, HERE / 'textures.py', tmp], check=True)
        for script, group in (('render.py', ALL), ('characters.py', CHARACTERS), ('front_row.py', FRONT_ROW)):
            if wanted := [n for n in names if n in group]:
                subprocess.run(['blender', '-b', '-P', HERE / script, '--', tmp, out, '640', '40', *wanted], check=True)
        for n in names:
            save(f'{out}/{n}.png', n)
