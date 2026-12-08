"""Capas del héroe para componerlo en tiempo real como D2 (0.75).

Por clase: para cada (modo, clase de arma) guarda el orden de dibujo del COF y,
por componente (HD, TR, LG, RA, LA, RH, LH, SH, S1, S2), un atlas con TODAS sus
variantes (cascos, armaduras ligera/media/pesada, armas, escudos).

Salida: <repo>/assets/d2/heroes/<tok>/<modo>_<arma>.json
        <repo>/assets/d2/heroes/<tok>/<comp>_<modo>_<armacapa>_<n>.webp (+ .json)
Uso: python3 extract_layers.py <dir_mpq> <repo> [tok ...]
"""
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from dcc import read_dcc, read_cof  # noqa: E402
from compose import load_palette, load_animdata, ORDER16, ORDER8  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
WCLASSES = {
    'am': ['hth', 'bow', 'xbw', '1ht', '2ht', '1hs'],
    'so': ['hth', 'stf', '1hs', '1ht'],
    'ne': ['hth', '1hs', '1ht', 'stf'],
    'pa': ['hth', '1hs', '1ht', '2hs', '2ht', 'stf'],
    'ba': ['hth', '1hs', '1ht', '2hs', '2ht', 'stf', '1ss', '1js'],
    'dz': ['hth', '1hs', 'stf', '2ht'],
    'ai': ['hth', 'ht1', 'ht2', '1hs'],
}
MODES = ['nu', 'rn', 'a1', 'sc', 'gh']


def listfile():
    out = {}
    for l in open(os.path.join(HERE, 'listfile.txt'), errors='ignore'):
        l = l.strip().lower()
        if l.startswith('data\\global\\chars\\') and l.endswith('.dcc'):
            p = l.split('\\')
            tok, comp, f = p[3], p[4], p[5]
            # tok comp code mode wclass .dcc
            code, mode, wc = f[4:7], f[7:9], f[9:12]
            out.setdefault((tok, comp, mode, wc), []).append(code)
    return out


def job(args):
    G, repo, tok = args
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq', G + 'd2char.mpq'])
    pal = load_palette(s)
    anim = load_animdata(s)
    lf = listfile()
    od = os.path.join(repo, 'assets', 'd2', 'heroes', tok)
    os.makedirs(od, exist_ok=True)
    done_atlas = set()
    index = {}
    for wc in WCLASSES[tok]:
        for mode in MODES:
            raw = s.read('data\\global\\chars\\%s\\cof\\%s%s%s.cof' % (tok, tok, mode, wc))
            if not raw:
                continue
            cof = read_cof(raw)
            nd, fpd = cof['dirs'], cof['frames']
            order = ORDER16 if nd == 16 else ORDER8 if nd == 8 else list(range(nd))
            types = {L['type']: L for L in cof['layers']}
            prio = [[[types[t]['comp'] for t in cof['priority'][d][f] if t in types] for f in range(fpd)] for d in order]
            comps = {}
            for L in cof['layers']:
                comp, lwc = L['comp'], L['wclass']
                atlas = '%s_%s_%s' % (comp.lower(), mode, lwc)
                comps[comp] = {'atlas': atlas, 'trans': L['trans'], 'effect': L['effect']}
                if atlas in done_atlas:
                    continue
                done_atlas.add(atlas)
                codes = sorted(set(lf.get((tok, comp.lower(), mode, lwc), [])))
                frames = {}
                imgs = []
                for code in codes:
                    raw = s.read('data\\global\\chars\\%s\\%s\\%s%s%s%s%s.dcc' % (tok, comp, tok, comp, code, mode, lwc))
                    if not raw:
                        continue
                    try:
                        dirs = read_dcc(raw)
                    except Exception:
                        continue
                    fr = []
                    for d2dir in order:
                        row = []
                        if d2dir >= len(dirs):
                            fr.append(row)
                            continue
                        d = dirs[d2dir]
                        x0, y0, w, h = d.box
                        for f in d.frames[:fpd]:
                            if not (f > 0).any():
                                row.append(None)
                                continue
                            ys, xs = np.nonzero(f)
                            a, b, c, e = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
                            sub = f[b:e, a:c]
                            rgba = np.zeros(sub.shape + (4,), np.uint8)
                            rgba[..., :3] = pal[sub]
                            rgba[..., 3] = (sub > 0) * 255
                            row.append(len(imgs))
                            imgs.append((Image.fromarray(rgba), int(x0 + a), int(y0 + b)))
                        fr.append(row)
                    frames[code] = fr
                # empaquetar en hojas de hasta 2048
                sheets, place = [], []
                x = y = rowh = 0
                cur = []
                for im, ox, oy in imgs:
                    if x + im.width > 2048:
                        x, y, rowh = 0, y + rowh + 1, 0
                    if y + im.height > 2048:
                        sheets.append(cur)
                        cur, x, y, rowh = [], 0, 0, 0
                    cur.append((im, x, y))
                    place.append([len(sheets), x, y, im.width, im.height, ox, oy])
                    x += im.width + 1
                    rowh = max(rowh, im.height)
                sheets.append(cur)
                names = []
                for si, sh in enumerate(sheets):
                    if not sh:
                        continue
                    W = max(px + im.width for im, px, py in sh)
                    H = max(py + im.height for im, px, py in sh)
                    canvas = Image.new('RGBA', (W, H))
                    for im, px, py in sh:
                        canvas.paste(im, (px, py))
                    n = '%s_%d.webp' % (atlas, si)
                    canvas.save(os.path.join(od, n), 'WEBP', lossless=True, method=4)
                    names.append(n)
                meta = {'sheets': names, 'codes': {c: [[place[i] if i is not None else None for i in row] for row in fr] for c, fr in frames.items()}}
                with open(os.path.join(od, atlas + '.json'), 'w') as f:
                    json.dump(meta, f, separators=(',', ':'))
            ad = anim.get(('%s%s%s' % (tok, mode, wc)).lower())
            fps = 25.0 * (ad[1] / 256.0) if ad else 12.0
            event = next((i for i, v in enumerate(ad[2][:fpd]) if v), None) if ad else None
            with open(os.path.join(od, '%s_%s.json' % (mode, wc)), 'w') as f:
                json.dump({'dirs': nd, 'n': fpd, 'fps': round(fps, 2), 'event': event, 'prio': prio, 'comps': comps}, f, separators=(',', ':'))
            index.setdefault(wc, []).append(mode)
            print(tok, mode, wc, len(comps), flush=True)
    with open(os.path.join(od, 'index.json'), 'w') as f:
        json.dump(index, f)
    return tok


def main():
    G = sys.argv[1].rstrip('/') + '/'
    repo = sys.argv[2]
    toks = sys.argv[3:] or list(WCLASSES)
    with ProcessPoolExecutor(2) as ex:
        for t in ex.map(job, [(G, repo, t) for t in toks]):
            print('listo', t, flush=True)


if __name__ == '__main__':
    main()
