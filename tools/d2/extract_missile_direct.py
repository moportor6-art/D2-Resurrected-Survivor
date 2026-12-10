"""Extrae proyectiles concretos de missiles.txt directamente al formato final
(assets/d2 a x2 Lanczos y assets/d2sd original), en una sola hoja.

Uso: python3 extract_missile_direct.py <carpeta_mpq> <repo> nombre[=clave] ...
     overlay:<Archivo de overlays>=clave  (1.0: auras e impactos de Overlay.txt, data/global/overlays/*.dcc)
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from dcc import read_dcc  # noqa: E402
from compose import load_palette, ORDER16, ORDER8  # noqa: E402
from d2text import read_txt  # noqa: E402

ORDER32 = []
for a, b in zip(ORDER16, range(16, 32)):
    ORDER32 += [a, b]


def rgba(img, pal, add, norm=False):
    rgb = pal[img]
    out = np.zeros(img.shape + (4,), np.uint8)
    out[..., :3] = rgb
    if add:
        a = rgb.max(axis=2)
        a[img == 0] = 0
        out[..., 3] = a
        if norm:
            # 1.0: con mezcla aditiva el lienzo multiplica color × alfa; normalizado, cada píxel suma lo que en D2
            m = np.maximum(a, 1).astype(np.float32)[..., None]
            out[..., :3] = np.clip(rgb.astype(np.float32) * 255.0 / m, 0, 255).astype(np.uint8)
    else:
        out[..., 3] = (img > 0) * 255
    return out


def pack(frames, scale):
    """frames[di][fi] = (img, ox, oy) | None -> (sheet, layout)"""
    items = []
    for di, row in enumerate(frames):
        for fi, f in enumerate(row):
            if f:
                items.append((di, fi, f))
    x = y = rowh = 0
    W = 2048
    pos = {}
    for di, fi, (im, ox, oy) in items:
        if x + im.width > W:
            x = 0
            y += rowh + 1
            rowh = 0
        pos[(di, fi)] = (x, y)
        x += im.width + 1
        rowh = max(rowh, im.height)
    H = y + rowh
    sheet = Image.new('RGBA', (max(1, min(W, max(p[0] + f[0].width for (k, p), (_, _, f) in zip(pos.items(), items)))), max(1, H)))
    layout = [[None] * len(r) for r in frames]
    for di, fi, (im, ox, oy) in items:
        px, py = pos[(di, fi)]
        sheet.paste(im, (px, py))
        layout[di][fi] = [0, px, py, im.width, im.height, ox, oy]
    return sheet, layout


def main():
    G = sys.argv[1].rstrip('/') + '/'
    repo = sys.argv[2]
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq', G + 'd2char.mpq'])
    pal = load_palette(s)
    ms = {r['Missile']: r for r in read_txt(s.read('data\\global\\excel\\missiles.txt'))}
    for arg in sys.argv[3:]:
        name, _, key = arg.partition('=')
        key = key or name
        norm = name.startswith('overlay:')
        if norm:
            add = True
            dirs = read_dcc(s.read('data\\global\\overlays\\%s.dcc' % name[8:]))
            key = key.lower()
        else:
            r = ms[name]
            add = r.get('Trans', '0') not in ('', '0')
            dirs = read_dcc(s.read('data\\global\\missiles\\%s.dcc' % r['CelFile']))
        nd = len(dirs)
        order = {32: ORDER32, 16: ORDER16, 8: ORDER8}.get(nd, list(range(nd)))
        nfr = len(dirs[0].frames)
        step = max(1, (nfr + 15) // 16)
        fidx = list(range(0, nfr, step))
        minx = min(d.box[0] for d in dirs)
        miny = min(d.box[1] for d in dirs)
        maxx = max(d.box[0] + d.box[2] for d in dirs)
        maxy = max(d.box[1] + d.box[3] for d in dirs)
        W, H = maxx - minx, maxy - miny
        for scale, base in ((1, 'assets/d2sd'), (2, 'assets/d2')):
            frames = []
            for src in order:
                d = dirs[src]
                row = []
                for fsrc in fidx:
                    canvas = np.zeros((H, W, 4), np.uint8)
                    x, y, w, h = d.box
                    canvas[y - miny:y - miny + h, x - minx:x - minx + w] = rgba(d.frames[fsrc], pal, add, norm)
                    im = Image.fromarray(canvas)
                    bb = im.getbbox()
                    if not bb:
                        row.append(None)
                        continue
                    im = im.crop(bb)
                    if scale != 1:
                        im = im.resize((im.width * scale, im.height * scale), Image.LANCZOS)
                    row.append((im, (bb[0] + minx) * scale, (bb[1] + miny) * scale))
                frames.append(row)
            sheet, layout = pack(frames, scale)
            od = os.path.join(repo, base, 'missiles', key)
            os.makedirs(od, exist_ok=True)
            sheet.save(os.path.join(od, 'all_0.webp'), 'WEBP', quality=92, lossless=scale == 1)
            meta = {'id': key, 'name': key, 'scale': scale, 'blend': 'add' if add else 'normal',
                    'anims': {'all': {'fps': 25.0 / step, 'event': None, 'dirs': len(order), 'n': len(fidx),
                                      'sheets': ['all_0.webp'], 'frames': layout}}}
            with open(os.path.join(od, 'sprite.json'), 'w') as f:
                json.dump(meta, f, separators=(',', ':'))
            idx_p = os.path.join(repo, base, 'index.json')
            idx = json.load(open(idx_p))
            if key not in idx['missiles']:
                idx['missiles'].append(key)
                idx['missiles'].sort()
                json.dump(idx, open(idx_p, 'w'))
        print(key, nd, 'dirs', len(fidx), 'frames', W, 'x', H, 'add' if add else '')


if __name__ == '__main__':
    main()
