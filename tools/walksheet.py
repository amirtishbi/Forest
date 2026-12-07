"""Turn a green-screen walk video into a horizontal sprite strip aligned with the game sprite.
usage: walksheet.py name sprite.webp video.mp4 out.webp refH refDy [m] [outW]
refH/refDy = how the sprite was placed on the 1280x720 green start frame (height, extra y offset)."""
import sys, subprocess, os, json, tempfile
import numpy as np
from PIL import Image

name, sprite, video, out, refH, refDy = sys.argv[1:7]
refH, refDy = int(refH), int(refDy)
M = float(sys.argv[7]) if len(sys.argv) > 7 else 0.25   # padding around the sprite box (fraction)
OUTW = int(sys.argv[8]) if len(sys.argv) > 8 else 300    # width of the sprite box in the strip, px

# --- how the start frame was built (same maths as the reference script) ---
sp = Image.open(sprite).convert('RGBA'); W0, H0 = sp.size
bx0, by0, bx1, by1 = sp.getbbox(); bw, bh = bx1 - bx0, by1 - by0
h = refH; w = int(bw * h / bh)
if w > 900: w = 900; h = int(bh * w / bw)
ox, oy = (1280 - w) // 2, (720 - h) // 2 + refDy
s_ref = w / bw  # ref px per sprite px

# --- frames at full resolution ---
tmp = tempfile.mkdtemp()
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', video, '-vf', 'fps=24', f'{tmp}/%03d.png'], check=True)
files = sorted(os.listdir(tmp))
f0 = Image.open(f'{tmp}/{files[0]}'); VW, VH = f0.size
kv = VW / 1280.0  # video px per ref px

def key(im):
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    green = g - np.maximum(r, b)
    if os.environ.get('KEY') == 'blue':  # blue screen, for green/pink plants (7.12.2026): the same maths with b in g's place
        green = b - np.maximum(r, g)
    alpha = 1 - np.clip((green - 18) / 50.0, 0, 1)
    alpha[(g < 40)] = np.maximum(alpha[(g < 40)], 0)  # very dark pixels are never background
    g2 = np.minimum(g, np.maximum(r, b) + 6)  # despill: no green fringe
    if os.environ.get('KEY') == 'blue':
        alpha[(b < 40)] = np.maximum(alpha[(b < 40)], 0); b = np.minimum(b, np.maximum(r, g) + 6); g2 = g
    out = np.dstack([r, g2, b, alpha * 255]).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')

# the padded sprite box, mapped into video pixels
L = ox + (-M * W0 - bx0) * s_ref; T = oy + (-M * H0 - by0) * s_ref
R = ox + ((1 + M) * W0 - bx0) * s_ref; B = oy + ((1 + M) * H0 - by0) * s_ref
box = tuple(int(round(v * kv)) for v in (L, T, R, B))
outW = int(OUTW * (1 + 2 * M)); outH = int(round(outW * (B - T) / (R - L)))

frames = []
for fn in files:
    im = Image.open(f'{tmp}/{fn}')
    pad = Image.new('RGB', (VW + 2000, VH + 2000), (0, 0, 255) if os.environ.get('KEY') == 'blue' else (0, 255, 0)); pad.paste(im, (1000, 1000))
    crop = pad.crop((box[0] + 1000, box[1] + 1000, box[2] + 1000, box[3] + 1000)).resize((outW, outH), Image.LANCZOS)
    frames.append(key(crop))

# colour match to the painted sprite (the video drifts a little in colour/brightness)
ref_sp = sp.resize((int(W0 * OUTW / W0), int(H0 * OUTW / W0)), Image.LANCZOS)
spa = np.asarray(ref_sp).astype(np.float32); m_sp = spa[..., 3] > 200
fa = np.asarray(frames[0]).astype(np.float32); m_f = fa[..., 3] > 200
gain = spa[m_sp][:, :3].mean(0) / np.maximum(fa[m_f][:, :3].mean(0), 1)
gain = np.clip(gain, 0.85, 1.18)

def small(f):
    a = np.asarray(f.resize((96, int(96 * outH / outW)), Image.BILINEAR)).astype(np.float32) / 255
    return np.concatenate([a[..., :3] * a[..., 3:4], a[..., 3:4]], -1)
S = [small(f) for f in frames]
d = lambda i, j: float(np.abs(S[i] - S[j]).mean())
n = len(frames)
best = None
POSEW = float(os.environ.get('POSEW', 1.2)); IMAX = int(os.environ.get('IMAX', n - 16))
for i in range(4, min(n - 16, IMAX)):
    for Lp in range(14, 41):
        j = i + Lp
        if j >= n: break
        close = d(i, j)
        pose = np.mean([d(k, 0) for k in range(i, j, 3)])
        motion = np.mean([d(k, k + 1) for k in range(i, j - 1, 2)])
        sc = close * 4 + pose * POSEW - motion * 1.5
        if best is None or sc < best[0]: best = (sc, i, j, close, pose, motion)
sc, i, j, close, pose, motion = best
if os.environ.get('LOOP'):  # a fixed range instead of a searched loop: LOOP=i:j (e.g. a one-shot "falls asleep" clip, or a whole idle clip that starts and ends on the sprite)
    i, j = (int(v) if v else d0 for v, d0 in zip(os.environ['LOOP'].split(':'), (0, n)))
    close, pose, motion = d(i, j - 1), 0.0, 0.0
pick = list(range(i, j, int(os.environ.get('STEP', 2))))
if os.environ.get('FRAMES'):  # stitched ranges, e.g. FRAMES=8:37,66:93 — a hop that starts and ends on the painted pose
    pick = [k for r in os.environ['FRAMES'].split(',') for k in range(*map(int, r.split(':')))][::int(os.environ.get('STEP', 2))]
strip = Image.new('RGBA', (outW * len(pick), outH))
for k, fi in enumerate(pick):
    a = np.asarray(frames[fi]).astype(np.float32)
    a[..., :3] = np.clip(a[..., :3] * gain, 0, 255)
    strip.paste(Image.fromarray(a.astype(np.uint8), 'RGBA'), (k * outW, 0))
strip.save(out, 'WEBP', quality=86, method=6)
print(json.dumps({'name': name, 'n': len(pick), 'm': M, 'fw': outW, 'fh': outH, 'loop': [i, j], 'close': round(close, 4),
                  'pose': round(pose, 4), 'motion': round(motion, 4), 'gain': [round(float(g), 3) for g in gain], 'kb': os.path.getsize(out) // 1024}))
