"""0.85: objetos de D2 (Piedras de Cairn, Árbol de Inifuss, jaula de Caín, portales…) a sprites SD.

Modos de objeto: NU (quieto), OP (activándose), ON (ya activado). Todas las piezas en «lit».
Salida: <assets>/objects/<token>/sprite.json + hojas (escala 1).

Uso: python3 extract_objects.py <dir_mpq> <assets/d2> <acto> <token>...
"""
import json
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from compose import Composer, load_palette, load_animdata  # noqa: E402
from repack import bbox, pack  # noqa: E402

COMPS = ['HD', 'TR', 'LG', 'RA', 'LA', 'RH', 'LH', 'SH'] + ['S%d' % i for i in range(1, 9)]


def main():
    G, out, act, toks = sys.argv[1].rstrip('/') + '/', sys.argv[2], int(sys.argv[3]), sys.argv[4:]
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
    c = Composer(s, load_palette(s, 'ACT%d' % act), load_animdata(s), root='objects')
    gear = {k: 'lit' for k in COMPS}
    idx_path = os.path.join(out, 'objects', 'index.json')
    index = json.load(open(idx_path)) if os.path.exists(idx_path) else []
    for tok in toks:
        od = os.path.join(out, 'objects', tok)
        os.makedirs(od, exist_ok=True)
        res = {'id': tok, 'name': tok, 'scale': 1, 'anims': {}}
        for mode in ['nu', 'op', 'on']:
            r = c.render(tok, mode, 'hth', gear)
            if r is None:
                continue
            rows = []
            for row in r['frames']:
                rr = []
                for fr in row:
                    im = Image.fromarray(fr)
                    bb = bbox(im)
                    rr.append(None if bb is None else (im.crop(bb), bb[0] - r['ax'], bb[1] - r['ay']))
                rows.append(rr)
            info = {k: r[k] for k in ('fps', 'event', 'dirs', 'n')}
            res['anims'][mode] = pack(mode, info, rows, od, 90)
        with open(os.path.join(od, 'sprite.json'), 'w') as f:
            json.dump(res, f, ensure_ascii=False, separators=(',', ':'))
        if tok not in index:
            index.append(tok)
        print('ok', tok, list(res['anims']), {m: (a['dirs'], a['n']) for m, a in res['anims'].items()})
    with open(idx_path, 'w') as f:
        json.dump(index, f)


if __name__ == '__main__':
    main()
