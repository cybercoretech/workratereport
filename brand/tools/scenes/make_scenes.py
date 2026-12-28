#!/usr/bin/env python3
"""Renders the pictures behind the header and the pages into public/scenes/.

    python brand/tools/scenes/make_scenes.py [towers] [towers-page] [stadium] [warehouse] [warehouse-page] [hall] [hall-page]

Needs Blender, OpenCV, numpy, Pillow and the Noto CJK fonts. Which part of the site shows which
scene is set in src/look.json.
"""
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import cv2
import numpy as np

from vhs import vhs

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'public/scenes'


def grade(png):
    """Glow around the lights, deeper shadows and a little film grain."""
    a = (cv2.imread(str(png)).astype(np.float32) / 255) ** 2.2
    bright, o = np.clip(a - .28, 0, None), a.copy()
    for size, w in ((2.5, .35), (9, .32), (30, .30), (80, .22)):
        o += w * cv2.GaussianBlur(bright, (0, 0), size)
    o = np.clip(1 - np.exp(-o * 1.55), 0, 1) ** (1 / 2.2)
    o = o * o * (3 - 2 * o) * .45 + o * .55
    o += np.random.default_rng(1).normal(0, .007, o.shape[:2])[..., None]
    return (np.clip(o, 0, 1) * 255).astype(np.uint8)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        shutil.copy(HERE.parents[1] / 'fonts/Anton-Regular.ttf', work)
        shutil.copy(HERE.parents[1] / 'wrw/wrw-mark.png', work)
        for kind in sys.argv[1:] or ['towers', 'towers-page', 'stadium', 'warehouse', 'warehouse-page', 'hall', 'hall-page']:
            scene = kind.removesuffix('-page')
            if scene == 'towers' and not (work / 'moon.png').exists():
                subprocess.run([sys.executable, '-B', str(HERE / 'textures.py'), tmp], check=True)
            if scene in ('warehouse', 'hall') and not (work / 'canvas.png').exists():
                subprocess.run([sys.executable, '-B', str(HERE / 'textures_warehouse.py')], check=True, cwd=tmp)
            subprocess.run(['blender', '-b', '--python-exit-code', '1', '-P', str(HERE / f'{scene}.py'), '--', tmp, kind], check=True, stdout=subprocess.DEVNULL)
            im = grade(work / f'{kind}.png')
            if kind in ('towers', 'warehouse', 'hall'):
                im = im[:, :2420]
            if scene == 'hall':
                im = vhs(im)
            cv2.imwrite(str(OUT / f'{kind}.webp'), im, [cv2.IMWRITE_WEBP_QUALITY, 80])
            print(kind, im.shape[1::-1], (OUT / f'{kind}.webp').stat().st_size // 1024, 'KB')
