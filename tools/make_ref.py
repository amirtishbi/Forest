"""Builds the 1280x720 start (and end) frame for an AI video from the game sprites, on a flat key colour.
The awake sprite's box is scaled so the painting is refH px tall and centred (+refDy) — the same maths as walksheet.py.
The sleep sprite is placed exactly where the game draws it (its own box, sitting on the box bottom), so a
falling-asleep clip ends on the painting the game already shows.

usage: make_ref.py out_prefix awake.webp [sleep.webp] --box wd ht [--box2 wd2 ht2 cx2 cy2] [--refH 400] [--refDy 0] [--key green|blue]
writes out_prefix-<key>.png (+ out_prefix-sleep-<key>.png)"""
import argparse
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('out'); ap.add_argument('awake'); ap.add_argument('sleep', nargs='?')
ap.add_argument('--box', nargs=2, type=float, required=True)
ap.add_argument('--box2', nargs=4, type=float)  # wd2 ht2 cx2 cy2 relative to the awake box centre (0, 0)
ap.add_argument('--refH', type=int, default=400); ap.add_argument('--refDy', type=int, default=0)
ap.add_argument('--key', default='green')
a = ap.parse_args()
KEY = {'green': (0, 255, 0), 'blue': (0, 0, 255)}[a.key]

def place(im, cx, cy, wd, ht):  # game rect (x0, y0, dw, dh), as SPR.draw
    k = min(wd / im.width, ht / im.height); dw, dh = im.width * k, im.height * k
    return cx - dw / 2, cy + ht / 2 - dh, dw, dh

aw = Image.open(a.awake).convert('RGBA')
wd, ht = a.box
ax, ay, adw, adh = place(aw, 0, 0, wd, ht)
bx0, by0, bx1, by1 = aw.getbbox()
s = a.refH / ((by1 - by0) * adh / aw.height)  # ref px per game unit
# awake painting bbox centred in the frame
gx0 = ax + bx0 * adw / aw.width; gx1 = ax + bx1 * adw / aw.width
gy0 = ay + by0 * adh / aw.height; gy1 = ay + by1 * adh / aw.height
offx = 640 - (gx0 + gx1) / 2 * s; offy = 360 + a.refDy - (gy0 + gy1) / 2 * s

def frame(im, rect, path):
    x0, y0, dw, dh = rect
    bg = Image.new('RGBA', (1280, 720), KEY + (255,))
    r = im.resize((max(1, round(dw * s)), max(1, round(dh * s))), Image.LANCZOS)
    bg.alpha_composite(r, (round(offx + x0 * s), round(offy + y0 * s)))
    bg.convert('RGB').save(path); print(path)

frame(aw, (ax, ay, adw, adh), f'{a.out}-{a.key}.png')
if a.sleep:
    sl = Image.open(a.sleep).convert('RGBA')
    if a.box2: w2, h2, cx2, cy2 = a.box2
    else: w2, h2, cx2, cy2 = wd, ht, 0, 0
    frame(sl, place(sl, cx2, cy2, w2, h2), f'{a.out}-sleep-{a.key}.png')
