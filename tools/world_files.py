"""Writes assets/loader/files.json: every picture & sound each shelf world downloads before "התחל".
The shelf (js/prefetch.js) uses it to quietly download tonight's worlds ahead of time, so they open from the device.
Run after adding/renaming a world's files:  python3 tools/world_files.py   (needs: pip install playwright; playwright install chromium)
Records the Hebrew run; English narration is the same path with en/ before narration-N (js/prefetch.js swaps it)."""
import asyncio, json, os, re, subprocess, sys, time
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORLDS = sys.argv[1:] or ['forest', 'sea', 'snow', 'mountain', 'lake']
MEDIA = re.compile(r'\.(webp|png|jpe?g|mp3|m4a)$', re.I)
PORT = 8799

async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    out_path = os.path.join(ROOT, 'assets/loader/files.json')
    out = json.load(open(out_path)) if os.path.exists(out_path) else {}
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
            for w in WORLDS:
                ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, service_workers='block')
                pg = await ctx.new_page()
                urls = []
                base = f'http://localhost:{PORT}/'
                pg.on('requestfinished', lambda r: urls.append(r.url.split('?')[0].replace(base, '')))
                await pg.goto(f'{base}{w}.html?dev=0&lang=he')
                await pg.wait_for_function("!document.getElementById('startBtn').disabled", timeout=300000)
                files = sorted({u for u in urls if MEDIA.search(u) and os.path.isfile(os.path.join(ROOT, u))})
                out[w] = files
                print(w, len(files), 'files', round(sum(os.path.getsize(os.path.join(ROOT, f)) for f in files) / 1e6, 1), 'MB')
                await ctx.close()
            await b.close()
    finally:
        srv.terminate()
    json.dump(out, open(out_path, 'w'), ensure_ascii=False, indent=0)

asyncio.run(main())
