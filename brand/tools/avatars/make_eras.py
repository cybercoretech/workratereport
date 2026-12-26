"""Renders the era pictures into public/eras/, each on its own colors.

    python brand/tools/avatars/make_eras.py [name ...]

Needs Blender 5, numpy and Pillow. No names = all of them. Uses 4 threads; set CORES to change that.
"""
import subprocess
import sys
import tempfile
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'public/eras'
# The background behind each scene: its left color, then its right color.
COLORS = {
    'antenna': ((.16, .06, .02), (.50, .24, .06)), 'cable': ((.22, .03, .45), (.02, .22, .46)), 'lucha': ((0, .28, .10), (.50, .02, .04)),
    'nwo': ((.20, .20, .21), (.42, .42, .44)), 'attitude': ((.62, 0, .01), (.10, .01, .015)), 'iwams': ((.42, .10, 0), (.12, .02, .01)),
    'roh': ((.40, 0, .03), (.20, .20, .22)), 'njpw': ((.05, .05, .06), (.48, .34, .08)), 'today': ((.02, .12, .34), (.46, .30, .06)),
}

if __name__ == '__main__':
    names = sys.argv[1:] or list(COLORS); OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for n in names:
            tex = Path(tmp, n); tex.mkdir(); subprocess.run([sys.executable, HERE / 'textures.py', tex], check=True)
            light = np.asarray(Image.open(tex / 'bg.png').convert('RGB')).astype(float).max(2) / 255; x = np.linspace(0, 1, light.shape[1])[None, :, None]
            left, right = map(np.array, COLORS[n]); bg = np.clip(light[..., None] * 1.55 * (left * (1 - x) + right * x), 0, 1) ** .92
            Image.fromarray((bg * 255).astype('uint8')).save(tex / 'bg.png')
        subprocess.run(['blender', '-b', '-P', HERE / 'eras.py', '--', tmp, tmp, '1400x500', '24', *names], check=True, stdout=subprocess.DEVNULL)
        for n in names: Image.open(f'{tmp}/{n}.png').convert('RGB').save(OUT / f'{n}.webp', quality=84, method=6)
