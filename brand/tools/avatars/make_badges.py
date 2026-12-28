"""Makes the privacy and security badges in public/badges/: struck metal, like the real thing.

    python brand/tools/avatars/make_badges.py [name ...]

Only make a badge for something the site really has (scripts/check-connection.mjs tests the live site), and never
copy a certification company's seal. Needs Blender 5, numpy, OpenCV and Pillow.
"""
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent; OUT = HERE.parents[2] / 'public/badges'
BADGES = {  # name: top words, bottom words, center, enamel
    'security': ('SECURITY', 'PRIVACY', 'WRW', 'purple'), 'https': ('HTTPS', 'ALWAYS ON', 'lock', 'green'), 'ssl': ('SSL SECURED', 'TLS 1.3', 'SSL', 'green'),
    'encrypted': ('ENCRYPTED', 'AES-256', '256', 'blue'), 'no-tracking': ('NO TRACKING', 'NO ADS', '0', 'purple'), 'no-passwords': ('NO PASSWORDS', 'GOOGLE SIGN-IN', 'key', 'purple'), 'no-cards': ('NO CARD NUMBERS', 'STRIPE CHECKOUT', 'card', 'blue')}
if __name__ == '__main__':
    names = sys.argv[1:] or list(BADGES); OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([sys.executable, HERE / 'badge_die.py', tmp, *[x for n in names for x in (n, *BADGES[n][:3])]], check=True)
        subprocess.run(['blender', '-b', '-P', HERE / 'badge.py', '--', tmp, tmp, '900', '40', *[f'{n}:{BADGES[n][3]}' for n in names]], check=True, stdout=subprocess.DEVNULL)
        for n in names:
            im = Image.open(f'{tmp}/{n}.png').convert('RGBA'); im = im.crop(im.getbbox()); im.thumbnail((640, 640) if n == 'security' else (440, 440), Image.LANCZOS); im.save(OUT / f'{n}.webp', quality=88, method=6)
            if n == 'security': im.resize((96, 130), Image.LANCZOS).save(OUT / 'security-small.webp', quality=90, method=6)  # the footer's
            print(n, im.size, (OUT / f'{n}.webp').stat().st_size // 1024, 'KB')
