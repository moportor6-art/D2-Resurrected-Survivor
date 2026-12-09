"""0.99.11: precios de D2: coste de cada base (weapons/armor/misc.txt, columna cost) y «cost mult»/«cost add» de
únicos y piezas de conjunto (uniqueitems/setitems.txt) → src/d2cost-data.js.

Uso: python3 extract_cost.py <dir_mpq> <salida.js>
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from d2text import read_txt  # noqa: E402

G, out = sys.argv[1].rstrip('/') + '/', sys.argv[2]
s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
T = lambda n: read_txt(s.read('data\\global\\excel\\%s.txt' % n))
num = lambda v: int(v) if (v or '').lstrip('-').isdigit() else 0
base = {}
for t in ('weapons', 'armor', 'misc'):
    for r in T(t):
        if r.get('code') and num(r.get('cost')):
            base[r['code']] = num(r['cost'])
uniq = {r['index']: [num(r.get('cost mult')), num(r.get('cost add'))] for r in T('uniqueitems') if r.get('index') and r.get('code')}
sets = {r['index']: [num(r.get('cost mult')), num(r.get('cost add'))] for r in T('setitems') if r.get('index') and r.get('item')}
with open(out, 'w') as f:
    f.write('/** Precios de D2 (coste de base y cost mult/add de únicos y conjuntos). Generado por tools/d2/extract_cost.py. */\n')
    f.write('export const D2COST = ' + json.dumps({'base': base, 'uniq': uniq, 'set': sets}, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(base), len(uniq), len(sets), base.get('ssd'), base.get('rin'), base.get('r01'), base.get('r33'), base.get('gcv'))
