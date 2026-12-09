"""0.99.8: durabilidad de D2 por base (weapons.txt / armor.txt) → src/d2dur-data.js.

Uso: python3 extract_dur.py <dir_mpq> <salida.js>
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402

G, out = sys.argv[1].rstrip('/') + '/', sys.argv[2]
s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
dur = {}
for t in ('weapons', 'armor'):
    rows = s.read('data\\global\\excel\\%s.txt' % t).decode('latin1').split('\r\n')
    h = rows[0].split('\t')
    ic, idu, ind = h.index('code'), h.index('durability'), h.index('nodurability')
    for r in rows[1:]:
        c = r.split('\t')
        if len(c) <= max(ic, idu, ind) or not c[ic]:
            continue
        d = int(c[idu] or 0)
        if d > 0 and c[ind] != '1':
            dur[c[ic]] = d
with open(out, 'w') as f:
    f.write('/** Durabilidad de D2 por código de base (weapons.txt / armor.txt). Generado por tools/d2/extract_dur.py. */\n')
    f.write('export const D2DUR = ' + json.dumps(dur, separators=(',', ':')) + ';\n')
print(len(dur), list(dur.items())[:6])
