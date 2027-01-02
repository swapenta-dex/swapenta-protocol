"""Cuts the faces of the logo out of brand/logo-original.png, so the 3D mark wears the original artwork.
Left 384 px: the artwork, spread outwards past its edge so no dark background shows on the rims. Right 128 px: a soft shadow."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

here = Path(__file__).parent
art = Image.open(here.parent / "logo-original.png").convert("RGB")

def outline(path):
    out, at = [], None
    for kind, *pts in path:
        pts = [np.array(p, float) for p in pts]
        if kind == "C":
            a, b, c = pts
            out += [tuple((1 - t) ** 3 * at + 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3 * c) for t in np.linspace(0, 1, 40)[1:]]
        else:
            out.append(tuple(pts[0]))
        at = pts[-1]
    return out

def box(a, r):
    sums = np.cumsum(np.pad(a, ((r + 1, r), (0, 0))), 0)
    return (sums[2 * r + 1:] - sums[:-2 * r - 1]) / (2 * r + 1)

mask = Image.new("L", art.size)
draw = ImageDraw.Draw(mask)
for path in json.loads((here / "logo-paths.json").read_text()).values():
    draw.polygon(outline(path), fill=255)
inner = mask.filter(ImageFilter.MinFilter(9))
color = np.asarray(art, float) * (np.asarray(inner)[..., None] > 0)
weight = (np.asarray(inner) > 0).astype(float)
out, have = color.copy(), weight.copy()
for r in (4, 10, 24, 60, 160):
    blur = lambda a: box(box(a, r).T, r).T
    w = blur(weight)
    fill = np.stack([blur(color[..., i]) for i in range(3)], -1) / np.maximum(w, 1e-4)[..., None]
    new = (have == 0) & (w > 1e-3)
    out[new] = fill[new]
    have[new] = 1
atlas = Image.new("RGB", (512, 384))
atlas.paste(Image.fromarray(out.clip(0, 255).astype("u1")).resize((384, 384), Image.LANCZOS), (0, 0))
atlas.paste(mask.filter(ImageFilter.GaussianBlur(34)).resize((128, 128), Image.LANCZOS).convert("RGB"), (384, 0))
atlas.save(sys.argv[1], quality=86, method=6)
