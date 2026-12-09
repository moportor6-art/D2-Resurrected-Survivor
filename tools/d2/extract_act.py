"""0.83: extrae los monstruos de un acto directamente a sprites SD (originales, escala 1).

Arma, piezas y variantes salen de monstats2.txt (BaseW y HDv/TRv/...), y la paleta es la del acto.
El HD con IA se hace después (fase de pulido); mientras, el juego usa estos SD también en modo HD.

Uso: python3 extract_act.py <carpeta_mpq> <assets/d2sd> <acto 1-5> <monstatsId>...
"""
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from compose import Composer, load_palette, load_animdata  # noqa: E402
from d2text import read_txt  # noqa: E402
from repack import bbox, pack  # noqa: E402

MODES = os.environ.get('D2_MODES', 'nu,wl,a1,s1,gh,dt').split(',')  # 0.96: D2_MODES=a2,sc añade modos a un sprite ya extraído
COMPS = ['HD', 'TR', 'LG', 'RA', 'LA', 'RH', 'LH', 'SH'] + ['S%d' % i for i in range(1, 9)]


def mpqs(G):
    G = G.rstrip('/') + '/'
    return MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])


def gear_of(row2):
    """Primera variante de cada pieza activa (las listas vienen como "lit,med,hvy")."""
    g = {}
    low = {k.lower(): v for k, v in row2.items()}
    for c in COMPS:
        if row2.get(c) != '1':
            continue
        v = (low.get(c.lower() + 'v') or '').strip('"').split(',')[0].strip()
        g[c] = v or 'lit'
    return g


def job(args):
    G, out, act, tok, name, wclass, gear = args
    s = mpqs(G)
    c = Composer(s, load_palette(s, 'ACT%d' % act), load_animdata(s), root='monsters')
    od = os.path.join(out, 'monsters', tok)
    os.makedirs(od, exist_ok=True)
    res = {'id': tok, 'name': name, 'scale': 1, 'anims': {}}
    pj = os.path.join(od, 'sprite.json')
    if os.environ.get('D2_MODES') and os.path.exists(pj):
        with open(pj) as f:
            res = json.load(f)
    for mode in MODES:
        r = c.render(tok, mode, wclass, gear)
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
    return tok, list(res['anims'])


def main():
    G, out, act, ids = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4:]
    s = mpqs(G)
    ms = {r['Id']: r for r in read_txt(s.read('data\\global\\excel\\monstats.txt'))}
    m2 = {r['Id']: r for r in read_txt(s.read('data\\global\\excel\\monstats2.txt'))}
    jobs, seen = [], set()
    for i in ids:
        r = ms[i]
        tok = r['Code']
        if tok in seen:
            continue
        seen.add(tok)
        x = m2[r['MonStatsEx']]
        jobs.append((G, out, act, tok, r.get('NameStr') or i, x.get('BaseW') or 'hth', gear_of(x)))
    with ProcessPoolExecutor(2) as ex:
        for tok, modes in ex.map(job, jobs):
            print('ok', tok, modes, flush=True)
    # índice del conjunto SD
    ip = os.path.join(out, 'index.json')
    idx = json.load(open(ip)) if os.path.exists(ip) else {}
    mons = idx.setdefault('monsters', [])
    for j in jobs:
        if j[3] not in mons:
            mons.append(j[3])
    with open(ip, 'w') as f:
        json.dump(idx, f)


if __name__ == '__main__':
    main()
