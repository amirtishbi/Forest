"""Capture a world's opening close-up for the story loading screen (js/loader.js).
   python3 tools/loader_capture.py <page.html> <out-prefix> <cz> <hero> [hero …]
   e.g. python3 tools/loader_capture.py sea.html assets/loader/sea 0.9 turtle
   Needs the site served on http://localhost:8765 (python3 -m http.server 8765) and playwright.
   cz = capture zoom (the screen zoom is 1 + cz); use about (1 + the world's CLOSE_ZOOM) / 1.64 - 1, so the capture
   is wider than any phone/tablet sees in the real close-up. hero = the game objects of the main character(s).
   The game is frozen (update stops), one frame is shot with the character and one without; the difference is the
   character, cut out of the first frame. Writes <out>-bg.webp and <out>-hero.webp and prints the window.LOADER line."""
import sys, asyncio, numpy as np, cv2
from PIL import Image
from playwright.async_api import async_playwright

page, out, cz, heroes = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4:]
DPR, VW, VH = 1.5, 1600, 900

async def shots():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': VW, 'height': VH}, device_scale_factor=DPR)
        await pg.goto(f'http://localhost:8765/{page}?dev=0&cz={cz}')
        await pg.wait_for_selector('#start.ready', timeout=90000)
        await pg.click('#startBtn'); await pg.wait_for_timeout(2600)
        await pg.evaluate('__game.update = () => {}; Math.random = () => 0.5')  # freeze the world
        await pg.wait_for_timeout(400)
        await pg.screenshot(path='/tmp/lc1.png')
        await pg.evaluate(';'.join(f'__game.{h}.draw = () => {{}}' for h in heroes))
        await pg.wait_for_timeout(400)
        await pg.screenshot(path='/tmp/lc2.png')
        await b.close()
asyncio.run(shots())

f1, f2 = cv2.imread('/tmp/lc1.png'), cv2.imread('/tmp/lc2.png')
d = np.abs(f1.astype(np.int16) - f2.astype(np.int16)).max(2)
m = (d > 10).astype(np.uint8) * 255
m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
n, lab, st, cen = cv2.connectedComponentsWithStats(m)
FX, FY = VW * DPR / 2, VH * DPR * 0.55
near = [i for i in range(1, n) if abs(cen[i][0] - FX) < 520 and abs(cen[i][1] - FY) < 420]  # only what's around the focus (not the sun etc.)
big = max(st[i, 4] for i in near)
m = np.isin(lab, [i for i in near if st[i, 4] > big * 0.08]).astype(np.uint8) * 255
ff = m.copy(); h, w = m.shape; cv2.floodFill(ff, np.zeros((h + 2, w + 2), np.uint8), (0, 0), 255); m |= cv2.bitwise_not(ff)
m = cv2.GaussianBlur(cv2.dilate(m, np.ones((5, 5), np.uint8)), (5, 5), 0)
x, y, bw, bh = cv2.boundingRect((m > 0).astype(np.uint8))
rgba = cv2.cvtColor(f1, cv2.COLOR_BGR2BGRA); rgba[:, :, 3] = m
cv2.imwrite('/tmp/lc-hero.png', rgba[y:y + bh, x:x + bw])
Image.open('/tmp/lc2.png').convert('RGB').save(out + '-bg.webp', quality=74, method=6)
Image.open('/tmp/lc-hero.png').save(out + '-hero.webp', quality=86, method=6)
unit = (1 + cz) * DPR
print(f"img: [{w}, {h}], unit: {unit:g}, focal: [{VW * DPR / 2:g}, {VH * DPR * 0.55:g}], box: [{x}, {y}, {bw}, {bh}]")
