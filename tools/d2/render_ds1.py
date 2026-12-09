"""Renderiza un DS1 de D2 (SD, escala 1): suelo + sombras en una imagen, paredes y objetos como piezas
ordenables en profundidad, colisión por subcelda (5×5 por celda, banderas de los DT1) y posiciones de objetos.

Coordenadas: celda (cx, cy) → pantalla ((cx − cy)·80, (cx + cy)·40); subcelda (sx, sy) → ((sx − sy)·16, (sx + sy)·8).

Uso: python3 render_ds1.py <dir_mpq> <ruta DS1 en el MPQ> <salida_dir> <nombre> [acto=1]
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
from extract_tiles import brighten  # noqa: E402
import dt1  # noqa: E402
import ds1  # noqa: E402

CHUNK = 1024
NOMIST = bool(os.environ.get('D2_NOMIST'))


def load_tiles(s, files):
    """(orient, main, sub) → [(datos, loseta)] de todos los DT1 que usa el DS1."""
    table = {}
    for f in files:
        name = f.replace('/', '\\').lstrip('\\')
        if name.lower().startswith('d2\\'):
            name = name[3:]
        name = name[:-4] + '.dt1'
        if 'warp' in name.lower():
            continue  # losetas técnicas de salida (en D2 no se ven)
        d = s.read(name)
        if d is None:
            print('  falta', name)
            continue
        for t in dt1.parse(d):
            table.setdefault((t['orient'], t['main'], t['sub']), []).append((d, t))
    return table


def pick(table, key, seed):
    opts = table.get(key)
    if not opts:
        return None
    if len(opts) == 1:
        return opts[0]
    w = [max(1, t['rarity']) for _, t in opts]
    return random.Random(seed).choices(opts, w)[0]


def merge(s, parts):
    """Une varios DS1 en un solo mapa: parts = [(ruta, celda_x, celda_y)] (las salas comparten su borde)."""
    maps = [(ds1.parse(s.read(p)), x, y) for p, x, y in parts]
    W = max(m['w'] + x for m, x, y in maps)
    H = max(m['h'] + y for m, x, y in maps)
    empty = {'empty': True, 'hidden': False, 'main': 0, 'sub': 0, 'prop1': 0, 'orient': 0}
    nw = max(len(m['walls']) for m, _, _ in maps)
    nf = max(len(m['floors']) for m, _, _ in maps)
    out = dict(w=W, h=H, files=[], walls=[[[empty] * W for _ in range(H)] for _ in range(nw)],
               floors=[[[empty] * W for _ in range(H)] for _ in range(nf)], shadow=[[empty] * W for _ in range(H)], objects=[])
    for m, ox, oy in maps:
        for f in m['files']:
            if f not in out['files']:
                out['files'].append(f)
        for li, L in enumerate(m['walls']):
            for y, row in enumerate(L):
                for x, c in enumerate(row):
                    if not c['empty']:
                        out['walls'][li][oy + y][ox + x] = c
        for li, L in enumerate(m['floors']):
            for y, row in enumerate(L):
                for x, c in enumerate(row):
                    if not c['empty']:
                        out['floors'][li][oy + y][ox + x] = c
        for y, row in enumerate(m['shadow']):
            for x, c in enumerate(row):
                if not c['empty']:
                    out['shadow'][oy + y][ox + x] = c
        for o in m['objects']:
            out['objects'].append(dict(o, x=o['x'] + ox * 5, y=o['y'] + oy * 5))
    return out


def main():
    G, path, out, name = sys.argv[1:5]
    act = int(sys.argv[5]) if len(sys.argv) > 5 else 1
    G = G.rstrip('/') + '/'
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
    render(s, [(path, 0, 0)], out, name, act)


def render(s, parts, out, name, act=1, extra=None, fill=None):
    pal = load_palette(s, 'ACT%d' % act)
    m = merge(s, parts)
    if fill:
        fill(m)  # 0.97.5: el generador de exteriores rellena de hierba los bloques sin pieza
    W, H = m['w'], m['h']
    table = load_tiles(s, m['files'])
    cache = {}

    def img(entry):
        d, t = entry
        k = id(t)
        if k not in cache:
            cache[k] = dt1.render(d, t, pal)
        return cache[k]

    # lienzo: el rombo del mapa más margen para paredes altas
    PAD_TOP = 400
    ox = H * 80  # x de pantalla de la celda (0,0)
    SW, SH = (W + H) * 80, (W + H) * 40 + PAD_TOP + 80
    ground = np.zeros((SH, SW, 4), np.uint8)
    coll = np.ones((H * 5, W * 5), np.uint8)  # sin suelo no se pisa

    def blit(dst, im, x, y, alpha=None):
        h, w = im.shape[:2]
        x0, y0 = max(0, x), max(0, y)
        x1, y1 = min(dst.shape[1], x + w), min(dst.shape[0], y + h)
        if x1 <= x0 or y1 <= y0:
            return
        sub = im[y0 - y:y1 - y, x0 - x:x1 - x]
        a = sub[:, :, 3:4] > 0
        if alpha is None:
            dst[y0:y1, x0:x1] = np.where(a, sub, dst[y0:y1, x0:x1])
        else:  # sombra: negro translúcido
            reg = dst[y0:y1, x0:x1].astype(np.float32)
            reg[:, :, :3] *= np.where(a, 1 - alpha, 1)
            dst[y0:y1, x0:x1] = reg.astype(np.uint8)

    def scr(cx, cy):
        return ox + (cx - cy) * 80 - 80, (cx + cy) * 40 + PAD_TOP

    def mark(cx, cy, t):
        fl = t['flags']
        for i in range(25):
            if fl[i] & 1:  # bloquea el paso
                coll[cy * 5 + i // 5, cx * 5 + i % 5] = 1

    # 1) suelos
    for L in m['floors']:
        for cy in range(H):
            for cx in range(W):
                c = L[cy][cx]
                if c['empty'] or c['hidden']:
                    continue
                e = pick(table, (0, c['main'], c['sub']), cx * 7919 + cy * 104729 + c['prop1'])
                if not e:
                    continue
                im, oy = img(e)
                if im is not None:
                    x, y = scr(cx, cy)
                    blit(ground, im, x, y + oy)
                coll[cy * 5:cy * 5 + 5, cx * 5:cx * 5 + 5] = 0
                mark(cx, cy, e[1])
    # 2) sombras
    for cy in range(H):
        for cx in range(W):
            c = m['shadow'][cy][cx]
            if c['empty']:
                continue
            e = pick(table, (13, c['main'], c['sub']), cx * 31 + cy * 17)
            if e:
                im, oy = img(e)
                if im is not None:
                    x, y = scr(cx, cy)
                    blit(ground, im, x, y + 80 + oy, alpha=0.5)
    # 3) paredes y objetos → piezas por celda (ancla = base de la celda)
    pieces = []
    specials = []  # losetas especiales (orientación 10/11): salidas y puntos de viaje en D2
    for L in m['walls']:
        for cy in range(H):
            for cx in range(W):
                c = L[cy][cx]
                o = c.get('orient', 0)
                if o in (10, 11) and not c['empty']:
                    x, y = scr(cx, cy)
                    specials.append(dict(cx=cx, cy=cy, o=o, main=c['main'], sub=c['sub'], x=x + 80, y=y + 40))
                if c['empty'] or c['hidden'] or o in (10, 11, 13):
                    continue
                keys = [(o, c['main'], c['sub'])] + ([(4, c['main'], c['sub'])] if o == 3 else [])
                for k in keys:
                    e = pick(table, k, cx * 7 + cy * 13 + c['prop1'])
                    if not e:
                        continue
                    mark(cx, cy, e[1])
                    im, oy = img(e)
                    if im is None:
                        continue
                    x, y = scr(cx, cy)
                    if NOMIST:
                        # 0.97.5: Acto V: las caídas al abismo (niebla blanca) sueltas en mitad de un campo no se dibujan
                        al = im[:, :, 3] > 0
                        if al.any() and (im[:, :, :3].min(axis=2)[al] > 200).mean() > 0.2:
                            continue
                    if o >= 16:  # pared baja: va en el suelo
                        blit(ground, im, x, y + oy)
                        continue
                    yy = y + 80 + oy - (e[1]['roof'] if o == 15 else 0)
                    pieces.append(dict(x=x, y=yy, im=im, base=y + 80, roof=o == 15))
    # 4) objetos y PNJ del DS1 (posición en subceldas → pantalla)
    objs = [dict(type=o['type'], id=o['id'], x=ox + (o['x'] - o['y']) * 16, y=(o['x'] + o['y']) * 8 + PAD_TOP) for o in m['objects']]
    os.makedirs(out, exist_ok=True)
    # mismo aclarado que los suelos del survivor (los originales son muy oscuros en pantallas de móvil)
    for p in pieces:
        p['im'] = brighten(p['im'], 1.2, 0.92)
    # suelo en trozos (los móviles no admiten imágenes de más de 4096 px)
    chunks = []
    for cy in range(0, SH, CHUNK):
        for cx in range(0, SW, CHUNK):
            part = ground[cy:cy + CHUNK, cx:cx + CHUNK]
            if not part[:, :, 3].any():
                continue
            part = brighten(part, 1.25, 0.9)  # por trozos: el mapa entero en coma flotante no cabe en memoria
            fn = '%s_g_%d_%d.webp' % (name, cx // CHUNK, cy // CHUNK)
            Image.fromarray(part).save(os.path.join(out, fn), 'WEBP', quality=int(os.environ.get('D2_GQ', 88)), method=6, alpha_quality=80)
            chunks.append(dict(file=fn, x=cx, y=cy, w=int(part.shape[1]), h=int(part.shape[0])))
    # piezas → atlas
    pieces.sort(key=lambda p: -p['im'].shape[0])
    x = y = rowh = 0
    sheets, cur = [], None
    meta_p = []
    for p in pieces:
        h, w = p['im'].shape[:2]
        if cur is None or x + w > 2048:
            x, y, rowh = 0, (y + rowh) if cur is not None else 0, 0
        if cur is None or y + h > 2048:
            cur = []
            sheets.append(cur)
            x = y = rowh = 0
        cur.append((x, y, p['im']))
        meta_p.append(dict(s=len(sheets) - 1, sx=x, sy=y, w=w, h=h, x=p['x'], y=p['y'], base=p['base'], roof=p['roof']))
        x += w + 1
        rowh = max(rowh, h + 1)
    sheet_files = []
    for i, sh in enumerate(sheets):
        SWs = max(px + im.shape[1] for px, py, im in sh)
        SHs = max(py + im.shape[0] for px, py, im in sh)
        a = np.zeros((SHs, SWs, 4), np.uint8)
        for px, py, im in sh:
            a[py:py + im.shape[0], px:px + im.shape[1]] = im
        fn = '%s_w%d.webp' % (name, i)
        Image.fromarray(a).save(os.path.join(out, fn), 'WEBP', quality=90, method=6, alpha_quality=90)
        sheet_files.append(fn)
    # minimapa a 1/8 (suelo por trozos + piezas), sin crear el mapa entero a tamaño real
    F = 8
    mini = Image.new('RGBA', (SW // F + 1, SH // F + 1))
    for c in chunks:
        im = Image.open(os.path.join(out, c['file']))
        mini.paste(im.resize((max(1, c['w'] // F), max(1, c['h'] // F)), Image.LANCZOS), (c['x'] // F, c['y'] // F))
    for p in sorted(pieces, key=lambda p: p['base']):
        h, w = p['im'].shape[:2]
        pi = Image.fromarray(p['im']).resize((max(1, w // F), max(1, h // F)), Image.LANCZOS)
        mini.paste(pi, (p['x'] // F, p['y'] // F), pi)
    mini.save(os.path.join(out, name + '_mini.webp'), 'WEBP', quality=80, method=6)
    prev = mini
    meta = dict(name=name, w=SW, h=SH, cells=[W, H], origin=[ox, PAD_TOP], chunks=chunks, sheets=sheet_files,
                pieces=meta_p, objects=objs, specials=specials, mini=name + '_mini.webp', **(extra or {}), coll=dict(w=W * 5, h=H * 5, rows=[''.join('1' if v else '0' for v in r) for r in coll]))
    with open(os.path.join(out, name + '.json'), 'w') as f:
        json.dump(meta, f, separators=(',', ':'))
    prev.thumbnail((2000, 2000))
    prev.save(os.environ.get('D2_PREVIEW', '/tmp') + '/' + name + '_preview.png')
    print(name, SW, SH, 'trozos', len(chunks), 'piezas', len(pieces), 'hojas', len(sheets), 'bloqueadas', int(coll.sum()))


if __name__ == '__main__':
    main()
