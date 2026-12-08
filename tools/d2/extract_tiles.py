"""Suelo y árboles del Páramo de Sangre (Acto I) desde los DT1 originales.

- Suelo: textura periódica (se repite sin costuras) hecha con las losetas
  isométricas de hierba/tierra, escalada x2 con IA envolviendo los bordes.
- Árboles: árboles de 2 losetas y bosquecillos de 3, unidos y escalados x2.

Uso: python3 extract_tiles.py <dir_mpq> <modelo.pth> <assets/d2>
"""
import os
import sys
import json
import random

import numpy as np
from PIL import Image

from mpq import MPQSet
from compose import load_palette
import dt1
from upscale import load_model, upscale_rgba

N_A = 8   # periodo en columnas (x160 px)
N_B = 16  # periodo en filas (x40 px)


def tileset(s, name):
    d = s.read('data\\global\\tiles\\act1\\%s.dt1' % name)
    return d, dt1.parse(d)


def ground(s, pal, seed, grassy):
    d, ts = tileset(s, 'Town\\Floor')
    pool = []
    for t in ts:
        if t['orient'] != 0:
            continue
        if t['sub'] == 0 and t['main'] in (0, 5):
            pool.append((t, max(1, t['rarity']) * 6))
        elif t['main'] == 0 and 1 <= t['sub'] <= 24 and not grassy:
            pool.append((t, 1))
    imgs = []
    weights = []
    for t, w in pool:
        im, _ = dt1.render(d, t, pal)
        if im is not None and im.shape[0] >= 78:
            imgs.append(im[:80])
            weights.append(w)
    rnd = random.Random(seed)
    W, H = N_A * 160, N_B * 40
    canvas = np.zeros((H + 160, W + 320, 4), np.uint8)
    pick = {}
    # rejilla rómbica: centros en (a*80, b*40) con a+b par; periodo (W, H)
    for a in range(-2, 2 * N_A + 2):
        for b in range(-2, N_B + 4):
            if (a + b) % 2:
                continue
            key = (a % (2 * N_A), b % N_B)
            if key not in pick:
                pick[key] = rnd.choices(range(len(imgs)), weights)[0]
            im = imgs[pick[key]]
            x = a * 80 - 80 + 160
            y = b * 40 - 40 + 80
            if x + 160 <= 0 or y + 80 <= 0 or x >= canvas.shape[1] or y >= canvas.shape[0]:
                continue
            x0, y0 = max(0, x), max(0, y)
            x1, y1 = min(canvas.shape[1], x + 160), min(canvas.shape[0], y + 80)
            sub = im[y0 - y:y1 - y, x0 - x:x1 - x]
            m = sub[:, :, 3:4] > 0
            canvas[y0:y1, x0:x1] = np.where(m, sub, canvas[y0:y1, x0:x1])
    tex = canvas[80:80 + H, 160:160 + W].copy()
    tex[:, :, 3] = 255
    return tex


def wrap_upscale(model, tex, pad=48):
    """Escala x2 una textura periódica sin costuras (rellena envolviendo)."""
    H, W = tex.shape[:2]
    big = np.pad(tex, ((pad, pad), (pad, pad), (0, 0)), mode='wrap')
    out = np.zeros((H * 2, W * 2, 4), np.uint8)
    step = 256
    for y in range(0, H, step):
        for x in range(0, W, step):
            h, w = min(step, H - y), min(step, W - x)
            chunk = big[y:y + h + 2 * pad, x:x + w + 2 * pad]
            up = np.array(upscale_rgba(model, Image.fromarray(chunk), 2))
            out[y * 2:(y + h) * 2, x * 2:(x + w) * 2] = up[pad * 2:pad * 2 + h * 2, pad * 2:pad * 2 + w * 2]
            print('  trozo', x, y, flush=True)
    out[:, :, 3] = 255
    return out


def brighten(a, gain=1.25, gamma=0.9):
    rgb = a[:, :, :3].astype(np.float32) / 255.0
    rgb = np.clip((rgb ** gamma) * gain, 0, 1)
    out = a.copy()
    out[:, :, :3] = (rgb * 255).astype(np.uint8)
    return out


def trees(s, pal):
    res = []
    for name, group in (('Town\\Trees', 2), ('Outdoors\\TreeGroups', 3)):
        d, ts = tileset(s, name)
        T = {(t['main'], t['sub']): t for t in ts if t['orient'] == 14}
        mains = sorted({k[0] for k in T})
        for m in mains:
            subs = sorted(k[1] for k in T if k[0] == m)
            for first in subs:
                if first % group:
                    continue
                parts = [T.get((m, first + k)) for k in range(group)]
                if any(p is None for p in parts):
                    continue
                rendered = [dt1.render(d, p, pal) for p in parts]
                top = min(oy for _, oy in rendered)
                h = max(im.shape[0] + oy for im, oy in rendered) - top
                img = np.zeros((h, 160 * group, 4), np.uint8)
                for k, (im, oy) in enumerate(rendered):
                    y = oy - top
                    sl = img[y:y + im.shape[0], k * 160:(k + 1) * 160]
                    msk = im[:, :, 3:4] > 0
                    sl[:] = np.where(msk, im, sl)
                # ancla: base del tronco = fondo de la loseta (origen y=0 → fila -top)
                res.append(dict(name='%s_%d_%d' % (name.split('\\')[1].lower(), m, first), img=img,
                                ax=80 * group, ay=-top + 40, group=group))
    return res


def trim(img, ax, ay):
    a = img[:, :, 3] > 0
    ys, xs = np.where(a)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return img[y0:y1, x0:x1], ax - x0, ay - y0


def main():
    mpqdir, model_path, out = sys.argv[1:4]
    sd = model_path == 'sd'  # originales sin escalar (calidad Alta)
    G = mpqdir.rstrip('/') + '/'
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
    pal = load_palette(s)
    model = None if sd else load_model(model_path)
    F = 1 if sd else 2
    dst = os.path.join(out, 'tiles')
    os.makedirs(dst, exist_ok=True)
    meta = {'ground': [], 'props': []}
    for i, (seed, grassy) in enumerate([(7, False), (21, True)]):
        fn = 'act1_ground%d.webp' % i
        if os.path.exists(os.path.join(dst, fn)):
            up = np.array(Image.open(os.path.join(dst, fn)))
        else:
            tex = ground(s, pal, seed, grassy)
            up = brighten(tex if sd else wrap_upscale(model, tex))
            Image.fromarray(up).convert('RGB').save(os.path.join(dst, fn), quality=88, method=6)
        meta['ground'].append({'file': fn, 'w': int(up.shape[1]), 'h': int(up.shape[0])})
        print('suelo', fn, up.shape, flush=True)
    # árboles → atlas
    cells = []
    for t in trees(s, pal):
        img, ax, ay = trim(t['img'], t['ax'], t['ay'])
        pad = 4
        img = np.pad(img, ((pad, pad), (pad, pad), (0, 0)))
        up = img if sd else np.array(upscale_rgba(model, Image.fromarray(img), 2))
        up = brighten(up, 1.2, 0.92)
        cells.append((t['name'], up, (ax + pad) * F, (ay + pad) * F, t['group']))
        print('árbol', t['name'], up.shape, flush=True)
    # empaquetado simple por filas
    maxw = 2048
    x = y = rowh = 0
    pos = []
    for name, up, ax, ay, g in cells:
        h, w = up.shape[:2]
        if x + w > maxw:
            x, y, rowh = 0, y + rowh, 0
        pos.append((x, y))
        x += w + 2
        rowh = max(rowh, h + 2)
    atlas = np.zeros((y + rowh, maxw, 4), np.uint8)
    for (name, up, ax, ay, g), (px, py) in zip(cells, pos):
        h, w = up.shape[:2]
        atlas[py:py + h, px:px + w] = up
        meta['props'].append({'name': name, 'x': int(px), 'y': int(py), 'w': int(w), 'h': int(h), 'ax': int(ax), 'ay': int(ay), 'size': int(g)})
    Image.fromarray(atlas).save(os.path.join(dst, 'act1_trees.webp'), quality=90, method=6)
    meta['propsFile'] = 'act1_trees.webp'
    meta['scale'] = F
    with open(os.path.join(dst, 'act1.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print('listo', len(cells), atlas.shape)


if __name__ == '__main__':
    main()
