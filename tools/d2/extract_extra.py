"""Extrae proyectiles (missiles), overlays (auras), invocaciones e interfaz de D2.

Uso: python3 extract_extra.py <carpeta_mpq> <stage>
Proyectiles/overlays -> stage/missiles/<nombre>/<dir>_<frame>.png + meta.json
Interfaz (DC6) -> stage/ui/<nombre>_<i>.png
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from dcc import read_dcc, read_dc6  # noqa: E402
from compose import load_palette, ORDER16, ORDER8  # noqa: E402
import extract_all  # noqa: E402

ORDER32 = []
for a, b in zip(ORDER16, range(16, 32)):
    ORDER32 += [a, b]
ORDER64 = list(range(64))

# nombre -> (ruta, modo de mezcla) ; 'add' = aditivo (fuego, luz)
MISSILES = {
    'arrow': ('missiles\\arrow', 'normal'),
    'firebolt': ('missiles\\firebolt', 'add'),
    'teeth': ('missiles\\teethmissile', 'add'),
    'teethexplode': ('missiles\\teethexplode', 'add'),
    'firetrap': ('missiles\\expansion\\firetraumamissile', 'add'),
    'fireexplode': ('missiles\\expansion\\firetraumaxplosion', 'add'),
    'firehit': ('missiles\\firearrowexplode2', 'add'),
    'spark': ('missiles\\explosionsparksmall', 'add'),
    'mightback': ('overlays\\auramightback', 'add'),
    'mightfront': ('overlays\\auramightfront', 'add'),
}

UI = {
    'ctrlpnl': 'ui\\panel\\800ctrlpnl7',
    'globe': 'ui\\panel\\hlthmana',
    'overlap': 'ui\\panel\\overlap',
    'minipanel': 'ui\\panel\\minipanel',
    'minipanelbtn': 'ui\\panel\\minipanelbtn',
    'levelbtn': 'ui\\panel\\level',
    'popbelt': 'ui\\panel\\ctrlpnl_popbelt',
    'menubutton': 'ui\\panel\\menubutton',
    'hp1': 'items\\invhp1', 'hp2': 'items\\invhp2', 'hp3': 'items\\invhp3', 'hp4': 'items\\invhp4',
    'hp5': 'items\\invhp5', 'mp1': 'items\\invmp1', 'mp2': 'items\\invmp2', 'mp3': 'items\\invmp3',
    'mp4': 'items\\invmp4', 'mp5': 'items\\invmp5', 'rps': 'items\\invrps', 'rpl': 'items\\invrpl',
}


def to_rgba(img, pal, mode):
    rgb = pal[img]
    if mode == 'add':
        # aditivo: el brillo se convierte en opacidad (sin cajas negras)
        a = rgb.max(axis=2)
        a[img == 0] = 0
    else:
        a = (img > 0).astype(np.uint8) * 255
    out = np.zeros(img.shape + (4,), np.uint8)
    out[..., :3] = rgb
    out[..., 3] = a
    return out


def main():
    G = sys.argv[1].rstrip('/') + '/'
    stage = sys.argv[2]
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq', G + 'd2char.mpq'])
    pal = load_palette(s)
    # proyectiles
    for name, (path, mode) in MISSILES.items():
        dirs = read_dcc(s.read('data\\global\\%s.dcc' % path))
        nd = len(dirs)
        order = {32: ORDER32, 16: ORDER16, 8: ORDER8}.get(nd, list(range(nd)))
        minx = min(d.box[0] for d in dirs)
        miny = min(d.box[1] for d in dirs)
        maxx = max(d.box[0] + d.box[2] for d in dirs)
        maxy = max(d.box[1] + d.box[3] for d in dirs)
        W, H = maxx - minx, maxy - miny
        od = os.path.join(stage, 'missiles', name, 'all')
        os.makedirs(od, exist_ok=True)
        n = len(dirs[0].frames)
        for di, src in enumerate(order):
            d = dirs[src]
            for fi, fr in enumerate(d.frames):
                canvas = np.zeros((H, W, 4), np.uint8)
                x, y, w, h = d.box
                canvas[y - miny:y - miny + h, x - minx:x - minx + w] = to_rgba(fr, pal, mode)
                Image.fromarray(canvas).save(os.path.join(od, '%02d_%02d.png' % (di, fi)))
        meta = {'id': name, 'name': name, 'blend': mode,
                'anims': {'all': {'w': W, 'h': H, 'ax': -minx, 'ay': -miny, 'fps': 25.0,
                                  'event': None, 'dirs': nd, 'n': n}}}
        with open(os.path.join(stage, 'missiles', name, 'meta.json'), 'w') as f:
            json.dump(meta, f)
        print('proyectil', name, nd, n)
    # invocación del druida (lobo espiritual)
    extract_all.job((sys.argv[1], stage, 'monsters', 'wf', 'Lobo Espiritual', 'hth',
                     dict(extract_all.LIT), extract_all.MON_MODES))
    # interfaz
    ud = os.path.join(stage, 'ui')
    os.makedirs(ud, exist_ok=True)
    meta = {}
    for name, path in UI.items():
        dirs = read_dc6(s.read('data\\global\\%s.dc6' % path))
        frames = [f for d in dirs for f in d]
        meta[name] = []
        for i, (img, ox, oy) in enumerate(frames):
            Image.fromarray(to_rgba(img, pal, 'normal')).save(os.path.join(ud, '%s_%d.png' % (name, i)))
            meta[name].append([img.shape[1], img.shape[0]])
    with open(os.path.join(ud, 'ui.json'), 'w') as f:
        json.dump(meta, f)
    print('interfaz', len(meta))


if __name__ == '__main__':
    main()
