"""Chroma-key the flat green background, despill, crop both awake+sleep with one shared box, resize, save webp."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage


def key(path):
    a = np.asarray(Image.open(path).convert('RGB')).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    spill = g - np.maximum(r, b)              # how "green" a pixel is
    alpha = np.clip(1 - (spill - 25) / 70, 0, 1)  # >95 → bg, <25 → fully opaque
    # despill: pull green down to the max of red/blue on the soft edge
    g2 = np.where(spill > 0, np.maximum(r, b) + np.clip(spill, 0, None) * 0.0, g)
    out = np.dstack([r, np.minimum(g, g2), b, alpha * 255])
    # drop small stray islands
    lab, n = ndimage.label(alpha > 0.5)
    if n > 1:
        sizes = ndimage.sum(np.ones_like(alpha), lab, range(1, n + 1))
        keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > sizes.max() * 0.002])
        keep = ndimage.binary_dilation(keep, iterations=3)
        out[..., 3] *= keep
    # slight erosion of the edge (removes the last green fringe)
    al = out[..., 3] / 255
    al = np.minimum(al, ndimage.minimum_filter(al, size=3) * 0.5 + al * 0.5)
    out[..., 3] = al * 255
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), 'RGBA')


def pair(awake, sleep, out_a, out_s, width, aspect=None):
    A, S = key(awake), key(sleep)
    bb = [min(x, y) if i < 2 else max(x, y) for i, (x, y) in enumerate(zip(A.getbbox(), S.getbbox()))]
    pad = 6
    bb = [max(0, bb[0] - pad), max(0, bb[1] - pad), min(A.width, bb[2] + pad), min(A.height, bb[3] + pad)]
    A, S = A.crop(bb), S.crop(bb)
    if aspect:  # pad to a fixed width/height ratio (keeps the game's draw box undistorted)
        w, h = A.size
        if w / h < aspect:
            W = round(h * aspect); H = h
        else:
            W = w; H = round(w / aspect)
        def padto(im):
            c = Image.new('RGBA', (W, H)); c.paste(im, ((W - w) // 2, H - h)); return c
        A, S = padto(A), padto(S)
    h = round(A.height * width / A.width)
    for im, o in ((A, out_a), (S, out_s)):
        im.resize((width, h), Image.LANCZOS).save(o, 'WEBP', quality=90, method=6)
    print(out_a, (width, h))


if __name__ == '__main__':
    pair(*sys.argv[1:5], int(sys.argv[5]), float(sys.argv[6]) if len(sys.argv) > 6 else None)
