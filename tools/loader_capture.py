"""Capture a world's opening close-up for the story loading screen (js/loader.js).
   python3 tools/loader_capture.py forest.html assets/loader/forest  --sprite assets/img/hedgehog.webp \
       --center 560 817 --size 130 80 --focal 560 812 [--cz 1.2]
   Needs the site served on http://localhost:8765 (python3 -m http.server 8765) and playwright.
   Writes <out>-bg.webp (without the character) and <out>-hero.webp (the character cut out of the same frame)
   and prints the window.LOADER numbers. --center/--size = where the world draws the character (world units),
   --focal = the world's close-up focus (CONFIG.closeFocus / the camOpen focus)."""
import argparse, asyncio, numpy as np, cv2
from PIL import Image
from playwright.async_api import async_playwright

ap = argparse.ArgumentParser()
ap.add_argument('page'); ap.add_argument('out')
ap.add_argument('--sprite', required=True); ap.add_argument('--hero', default='hedgehog', help='game object holding the character')
ap.add_argument('--center', nargs=2, type=float, required=True); ap.add_argument('--size', nargs=2, type=float, required=True)
ap.add_argument('--focal', nargs=2, type=float, required=True); ap.add_argument('--cz', type=float, default=1.2)
a = ap.parse_args()
DPR, VW, VH = 1.5, 1600, 900

async def shots():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': VW, 'height': VH}, device_scale_factor=DPR)
        await pg.goto(f'http://localhost:8765/{a.page}?dev=0&cz={a.cz}')
        await pg.wait_for_selector('#start.ready', timeout=60000)
        await pg.click('#startBtn'); await pg.wait_for_timeout(2500)
        await pg.evaluate('__game.paused = true')
        await pg.screenshot(path='/tmp/lc1.png')
        await pg.evaluate(f'__game.{a.hero}.draw = () => {{}}'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/lc2.png')
        await b.close()
asyncio.run(shots())

f1, f2 = cv2.imread('/tmp/lc1.png'), cv2.imread('/tmp/lc2.png')
unit = (1 + a.cz) * DPR
fx, fy = VW * DPR / 2, VH * DPR * 0.55
cx, cy = fx + (a.center[0] - a.focal[0]) * unit, fy + (a.center[1] - a.focal[1]) * unit
W, H = round(a.size[0] * unit), round(a.size[1] * unit)
sp = cv2.imread(a.sprite, cv2.IMREAD_UNCHANGED)
m = np.zeros(f1.shape[:2], np.uint8)
x0, y0 = int(round(cx - W / 2)), int(round(cy - H / 2))
m[y0:y0 + H, x0:x0 + W] = cv2.resize(sp[:, :, 3], (W, H), interpolation=cv2.INTER_AREA)
m = cv2.GaussianBlur(cv2.dilate(m, np.ones((7, 7), np.uint8)), (5, 5), 0)
x, y, w, h = cv2.boundingRect((m > 0).astype(np.uint8))
rgba = cv2.cvtColor(f1, cv2.COLOR_BGR2BGRA); rgba[:, :, 3] = m
cv2.imwrite('/tmp/lc-hero.png', rgba[y:y + h, x:x + w])
Image.open('/tmp/lc2.png').convert('RGB').save(a.out + '-bg.webp', quality=74, method=6)
Image.open('/tmp/lc-hero.png').save(a.out + '-hero.webp', quality=86, method=6)
print(f"img: [{f1.shape[1]}, {f1.shape[0]}], unit: {unit:g}, focal: [{fx:g}, {fy:g}], box: [{x}, {y}, {w}, {h}]")
print('eye: find it in the hero image (dark pixels of the eye) — [x, y, w, h] inside the box, optional')
