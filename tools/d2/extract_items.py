"""Iconos de inventario de D2 (invgfx) con su tamaño real en casillas y su nombre en español.

Salida: <assets/d2>/items/items_N.webp (atlas) + items.json
  items.json = { cell: 28, scale: 2, items: { code: {n: nombre, w, h, s: hoja, x, y, pw, ph,
                 t: tipo, lvl, req, str, dex, hand2, cls?} } }

Uso: python3 extract_items.py <dir_mpq> <assets/d2>
"""
import json
import os
import re
import sys

import numpy as np
from PIL import Image

from mpq import MPQSet
from compose import load_palette
from dcc import read_dc6
from d2text import read_txt, read_tbl

CELL = 28  # px por casilla en D2
SCALE = 2  # se guardan a x2 (Lanczos) para verse nítidas en móvil
MAXW = 2048

# tipo de objeto -> clase que lo puede usar (objetos de clase)
CLASS_TYPES = {
    'orb': 'sorceress', 'head': 'necromancer', 'ashd': 'paladin', 'phlm': 'barbarian',
    'pelt': 'druid', 'h2h': 'assassin', 'h2h2': 'assassin', 'abow': 'amazon', 'aspe': 'amazon', 'ajav': 'amazon'
}


def main():
    G = sys.argv[1].rstrip('/') + '/'
    out = os.path.join(sys.argv[2], 'items')
    os.makedirs(out, exist_ok=True)
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq', G + 'd2char.mpq'])
    pal = load_palette(s)
    st = {}
    for f in ['string', 'expansionstring', 'patchstring']:
        try:
            st.update(read_tbl(s.read('data\\local\\lng\\esp\\%s.tbl' % f)))
        except Exception:
            pass
    rows = []
    for t in ['weapons', 'armor', 'misc']:
        for r in read_txt(s.read('data\\global\\excel\\%s.txt' % t)):
            if r.get('code') and r.get('invfile') and r.get('name') != 'Expansion':
                r['_tab'] = t
                rows.append(r)
    cells = []
    meta = {}
    seen = set()
    for r in rows:
        code = r['code']
        if code in seen:
            continue
        seen.add(code)
        try:
            dirs = read_dc6(s.read('data\\global\\items\\%s.dc6' % r['invfile']))
        except Exception:
            continue
        img = dirs[0][0][0]
        rgba = np.zeros(img.shape + (4,), np.uint8)
        rgba[..., :3] = pal[img]
        rgba[..., 3] = (img > 0) * 255
        im = Image.fromarray(rgba)
        im = im.resize((im.width * SCALE, im.height * SCALE), Image.LANCZOS)
        cells.append((code, im))

        def num(k):
            try:
                return int(r.get(k) or 0)
            except ValueError:
                return 0

        name = st.get(r.get('namestr', ''), r.get('name', code))
        name = re.sub(r'\[[a-z]+\]', '', name).strip()
        name = re.sub(r'^(el|la|los|las) ', '', name, flags=re.I).strip()
        m = {
            'n': name[:1].upper() + name[1:],
            'w': num('invwidth') or 1,
            'h': num('invheight') or 1,
            't': r.get('type', ''),
            'tab': r['_tab'],
            'lvl': num('level'),
            'req': num('levelreq'),
            'str': num('reqstr'),
            'dex': num('reqdex'),
            'ac': [num('minac'), num('maxac')],
            'dmg': [num('mindam'), num('maxdam')],
            'dmg2': [num('2handmindam'), num('2handmaxdam')],
            'hand2': r.get('2handed') == '1',
            'tier': 'elite' if code == r.get('ultracode') else 'exc' if code == r.get('ubercode') else 'norm'
        }
        if m['t'] in CLASS_TYPES:
            m['cls'] = CLASS_TYPES[m['t']]
        meta[code] = m
    # atlas por estantes
    cells.sort(key=lambda c: -c[1].height)
    sheets, cur = [], None
    x = y = shelf = 0
    for code, im in cells:
        w, h = im.size
        if cur is None or x + w > MAXW:
            x, y, shelf = 0, y + shelf, 0
        if cur is None or y + h > MAXW:
            cur = []
            sheets.append(cur)
            x = y = shelf = 0
        cur.append((x, y, im, code))
        meta[code].update(s=len(sheets) - 1, x=x, y=y, pw=w, ph=h)
        x += w + 2
        shelf = max(shelf, h + 2)
    files = []
    for i, sh in enumerate(sheets):
        W = max(px + im.width for px, py, im, c in sh)
        H = max(py + im.height for px, py, im, c in sh)
        a = Image.new('RGBA', (W, H))
        for px, py, im, c in sh:
            a.paste(im, (px, py))
        fn = 'items_%d.webp' % i
        a.save(os.path.join(out, fn), quality=92, method=6)
        files.append(fn)
    with open(os.path.join(out, 'items.json'), 'w', encoding='utf-8') as f:
        json.dump({'cell': CELL, 'scale': SCALE, 'sheets': files, 'items': meta}, f, ensure_ascii=False, separators=(',', ':'))
    print('objetos', len(meta), 'hojas', len(files))


if __name__ == '__main__':
    main()
