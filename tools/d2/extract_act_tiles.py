"""0.83: suelo y vegetación de los Actos II–V desde los DT1 originales (SD, escala 1).

Suelo: textura periódica con las losetas de suelo del acto (igual que el Acto I).
Vegetación: piezas «orient 14»; las que vienen partidas en losetas contiguas se unen.

Uso: python3 extract_act_tiles.py <dir_mpq> <assets/d2sd> <acto 2-5>
"""
import json
import os
import random
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from compose import load_palette  # noqa: E402
import dt1  # noqa: E402
from extract_tiles import N_A, N_B, brighten, trim  # noqa: E402

# por acto: dos suelos [(archivo, mains admitidos o None)], vegetación y brillo
SAND = (0, 1) + tuple(range(50, 57))
SNOW = (0,) + tuple(range(44, 48))
ACTS = {
    2: dict(ground=[[('Act2/Town/Ground.dt1', (0,), SAND)], [('Act2/Town/Ground.dt1', (0,), SAND)]],
            props=['Act2/Outdoors/Palm.dt1', 'Act2/Outdoors/Prickly.dt1'], gain=1.15),
    3: dict(ground=[[('Act3/Ground/DarkGrass.dt1', (1,), (0,))], [('Act3/Ground/DarkGrass.dt1', (1,), (0,))]],
            props=['Act3/Jungle/Trees.dt1'], gain=1.45),
    4: dict(ground=[[('Act4/Mesa/Floor.dt1', (10,), None)], [('Act4/Mesa/Floor.dt1', (10,), None)]], props=[], gain=1.25),
    5: dict(ground=[[('Expansion/Siege/Ground.dt1', None, None)], [('Expansion/Siege/snow.dt1', (6,), SNOW)]],
            props=['Expansion/Siege/trees.dt1', 'Expansion/Siege/pinetree.dt1'], gain=1.2),
}


def read(s, f):
    d = s.read('data\\global\\tiles\\' + f.replace('/', '\\'))
    return d, dt1.parse(d)


def ground(s, pal, files, seed):
    imgs, weights = [], []
    for f, mains, subs in files:
        d, ts = read(s, f)
        for t in ts:
            if t['orient'] != 0 or (mains and t['main'] not in mains) or (subs and t['sub'] not in subs):
                continue
            im, _ = dt1.render(d, t, pal)
            if im is not None and im.shape[0] >= 78:
                imgs.append(im[:80])
                weights.append(max(1, t['rarity']))
    rnd = random.Random(seed)
    W, H = N_A * 160, N_B * 40
    canvas = np.zeros((H + 160, W + 320, 4), np.uint8)
    pick = {}
    for a in range(-2, 2 * N_A + 2):
        for b in range(-2, N_B + 4):
            if (a + b) % 2:
                continue
            key = (a % (2 * N_A), b % N_B)
            if key not in pick:
                pick[key] = rnd.choices(range(len(imgs)), weights)[0]
            im = imgs[pick[key]]
            x, y = a * 80 - 80 + 160, b * 40 - 40 + 80
            if x + 160 <= 0 or y + 80 <= 0 or x >= canvas.shape[1] or y >= canvas.shape[0]:
                continue
            x0, y0 = max(0, x), max(0, y)
            x1, y1 = min(canvas.shape[1], x + 160), min(canvas.shape[0], y + 80)
            sub = im[y0 - y:y1 - y, x0 - x:x1 - x]
            canvas[y0:y1, x0:x1] = np.where(sub[:, :, 3:4] > 0, sub, canvas[y0:y1, x0:x1])
    tex = canvas[80:80 + H, 160:160 + W].copy()
    tex[:, :, 3] = 255
    return tex


def props(s, pal, files):
    res = []
    for f in files:
        d, ts = read(s, f)
        T = {}
        for t in ts:
            if t['orient'] == 14:
                im, oy = dt1.render(d, t, pal)
                if im is not None and (im[:, :, 3] > 0).sum() > 400:
                    T[(t['main'], t['sub'])] = (im, oy)
        for m in sorted({k[0] for k in T}):
            subs = sorted(k[1] for k in T if k[0] == m)
            runs, cur = [], []
            for sb in subs:
                # se une a la anterior si es contigua y ambas tocan el borde común
                if cur and sb == cur[-1] + 1 and T[(m, cur[-1])][0][:, -1, 3].any() and T[(m, sb)][0][:, 0, 3].any():
                    cur.append(sb)
                else:
                    if cur:
                        runs.append(cur)
                    cur = [sb]
            if cur:
                runs.append(cur)
            for run in runs:
                parts = [T[(m, sb)] for sb in run]
                top = min(oy for _, oy in parts)
                h = max(im.shape[0] + oy for im, oy in parts) - top
                img = np.zeros((h, 160 * len(run), 4), np.uint8)
                for k, (im, oy) in enumerate(parts):
                    sl = img[oy - top:oy - top + im.shape[0], k * 160:(k + 1) * 160]
                    sl[:] = np.where(im[:, :, 3:4] > 0, im, sl)
                res.append(dict(name='%s_%d_%d' % (os.path.basename(f)[:-4].lower(), m, run[0]), img=img,
                                ax=80 * len(run), ay=-top + 40, group=len(run)))
    return res


def main():
    mpqdir, out, act = sys.argv[1], sys.argv[2], int(sys.argv[3])
    cfg = ACTS[act]
    G = mpqdir.rstrip('/') + '/'
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
    pal = load_palette(s, 'ACT%d' % act)
    dst = os.path.join(out, 'tiles')
    os.makedirs(dst, exist_ok=True)
    meta = {'ground': [], 'props': [], 'scale': 1}
    for i, files in enumerate(cfg['ground'][-1:]):
        tex = brighten(ground(s, pal, files, 7 + i * 14), cfg.get('gains', [cfg['gain']] * 2)[i])
        fn = 'act%d_ground%d.webp' % (act, i)
        Image.fromarray(tex).convert('RGB').save(os.path.join(dst, fn), quality=88, method=6)
        meta['ground'].append({'file': fn, 'w': int(tex.shape[1]), 'h': int(tex.shape[0])})
    cells = []
    for t in props(s, pal, cfg['props']):
        img, ax, ay = trim(t['img'], t['ax'], t['ay'])
        img = brighten(np.pad(img, ((4, 4), (4, 4), (0, 0))), cfg['gain'], 0.92)
        cells.append((t['name'], img, ax + 4, ay + 4, t['group']))
    x = y = rowh = 0
    pos = []
    for _, im, _, _, _ in cells:
        h, w = im.shape[:2]
        if x + w > 2048:
            x, y, rowh = 0, y + rowh, 0
        pos.append((x, y))
        x += w + 2
        rowh = max(rowh, h + 2)
    if cells:
        atlas = np.zeros((y + rowh, 2048, 4), np.uint8)
        for (name, im, ax, ay, g), (px, py) in zip(cells, pos):
            h, w = im.shape[:2]
            atlas[py:py + h, px:px + w] = im
            meta['props'].append({'name': name, 'x': px, 'y': py, 'w': int(w), 'h': int(h), 'ax': int(ax), 'ay': int(ay), 'size': int(g)})
        fn = 'act%d_trees.webp' % act
        Image.fromarray(atlas).save(os.path.join(dst, fn), quality=90, method=6)
        meta['propsFile'] = fn
    with open(os.path.join(dst, 'act%d.json' % act), 'w') as f:
        json.dump(meta, f, indent=1)
    print('acto', act, 'suelos', len(meta['ground']), 'plantas', len(cells))


if __name__ == '__main__':
    main()
