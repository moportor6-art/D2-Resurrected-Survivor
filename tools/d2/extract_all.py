"""Extrae personajes y monstruos a frames PNG nativos + meta.json.

Uso: python3 extract_all.py <carpeta_mpq> <salida>
"""
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from compose import Composer, load_palette, load_animdata  # noqa: E402

MED = {'TR': 'med', 'LG': 'med', 'RA': 'med', 'LA': 'med', 'S1': 'med', 'S2': 'med'}

CLASSES = {
    'ba': ('Bárbaro', '1hs', dict(MED, HD='ba3', RH='axe')),
    'am': ('Amazona', 'bow', dict(MED, HD='lit', LH='lbw')),
    'so': ('Hechicera', 'stf', dict(MED, HD='lit', RH='bst')),
    'ne': ('Nigromante', '1hs', dict(MED, HD='lit', RH='wnd')),
    'pa': ('Paladín', '1hs', dict(MED, HD='hlm', RH='lsd', SH='pa3')),
    'dz': ('Druida', '1hs', dict(MED, HD='dr3', RH='clb')),
    'ai': ('Asesina', 'ht1', dict(MED, HD='lit', RH='ktr')),
}
CLASS_MODES = ['nu', 'rn', 'a1', 'sc', 'gh', 'dt']

LIT = {c: 'lit' for c in ['HD', 'TR', 'LG', 'RA', 'LA', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8']}
MONSTERS = {
    'fa': ('Caído', 'hth', dict(LIT, RH='clb', SH='buc')),
    'fs': ('Chamán caído', 'hth', dict(LIT)),
    'zm': ('Zombi', 'hth', dict(LIT, S3='shr', S4='hol')),
    'sk': ('Esqueleto', '1hs', dict(LIT, RH='scm', SH='buc')),
    'si': ('Rata espinosa', 'hth', dict(LIT)),
    'cr': ('Pícara corrupta', '1hs', dict(LIT, RH='scm')),
    'bh': ('Bestia gargantúa', 'hth', dict(LIT)),
    'an': ('Andariel', 'hth', dict(LIT)),
}
MON_MODES = ['nu', 'wl', 'a1', 'gh', 'dt']


def job(args):
    mpqdir, out, kind, tok, name, wclass, gear, modes = args
    G = mpqdir.rstrip('/') + '/'
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq', G + 'd2char.mpq'])
    c = Composer(s, load_palette(s), load_animdata(s), root='chars' if kind == 'chars' else 'monsters')
    meta = {'id': tok, 'name': name, 'anims': {}}
    for mode in modes:
        r = c.render(tok, mode, wclass, gear)
        if r is None and wclass != 'hth':
            # la muerte de los personajes sólo existe sin arma (hth)
            r = c.render(tok, mode, 'hth', {'TR': 'lit'} if kind == 'chars' else gear)
        if r is None:
            print('  falta', tok, mode, flush=True)
            continue
        d = os.path.join(out, kind, tok, mode)
        os.makedirs(d, exist_ok=True)
        for di, row in enumerate(r['frames']):
            for fi, fr in enumerate(row):
                Image.fromarray(fr).save(os.path.join(d, '%02d_%02d.png' % (di, fi)))
        meta['anims'][mode] = {k: r[k] for k in ('w', 'h', 'ax', 'ay', 'fps', 'event', 'dirs', 'n')}
        print('  ok', tok, mode, r['dirs'], r['n'], r['w'], r['h'], flush=True)
    with open(os.path.join(out, kind, tok, 'meta.json'), 'w') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    return tok


def main():
    mpqdir, out = sys.argv[1], sys.argv[2]
    jobs = [(mpqdir, out, 'chars', k, v[0], v[1], v[2], CLASS_MODES) for k, v in CLASSES.items()]
    jobs += [(mpqdir, out, 'monsters', k, v[0], v[1], v[2], MON_MODES) for k, v in MONSTERS.items()]
    with ProcessPoolExecutor(2) as ex:
        for t in ex.map(job, jobs):
            print('listo', t, flush=True)


if __name__ == '__main__':
    main()
