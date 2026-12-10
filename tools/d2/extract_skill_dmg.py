"""1.0: daño de D2 por nivel (1–30) de las habilidades de skills.txt, para que la Historia use los valores originales.

Daño medio = físico (MinDam/MaxDam + MinLevDam1-5) + elemental (EMin/EMax + EMinLev1-5), en 256avos con HitShift.
Veneno: total del efecto (daño por fotograma × ELen). Sin sinergias (las aplica el juego aparte).

Uso: python3 extract_skill_dmg.py <dir_mpq> <repo>
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from d2text import read_txt  # noqa: E402

BANDS = [(2, 8), (9, 16), (17, 22), (23, 28), (29, 99)]


def num(v):
    try:
        return int(v)
    except ValueError:
        return 0


def grow(base, per, L):
    """Valor de D2 al nivel L con los 5 tramos de subida por nivel."""
    v = base
    for i, (a, b) in enumerate(BANDS):
        if L < a:
            break
        v += per[i] * (min(L, b) - a + 1)
    return v


def main(G, repo):
    s = MPQSet([G + '/Patch_D2.mpq', G + '/d2exp.mpq', G + '/d2data.mpq'])
    rows = read_txt(s.read('data\\global\\excel\\skills.txt'))
    db = open(os.path.join(repo, 'src/d2skilldb.js'), encoding='utf-8').read()
    names = set(re.findall(r"^\s+'([^']+)': \{[^\n]*\bdmg: \[", db, re.M))
    out = {}
    for r in rows:
        n = r.get('skill')
        if n not in names:
            continue
        shift = num(r.get('HitShift') or '8')
        k = 2 ** shift / 256
        pmin, pmax = num(r['MinDam']), num(r['MaxDam'])
        pl = [num(r['MinLevDam%d' % i]) for i in range(1, 6)]
        ph = [num(r['MaxLevDam%d' % i]) for i in range(1, 6)]
        emin, emax = num(r['EMin']), num(r['EMax'])
        el = [num(r['EMinLev%d' % i]) for i in range(1, 6)]
        eh = [num(r['EMaxLev%d' % i]) for i in range(1, 6)]
        elen = num(r['ELen']) or 0
        pois = r.get('EType') == 'pois'
        vals = []
        for L in range(1, 31):
            phys = (grow(pmin, pl, L) + grow(pmax, ph, L)) / 2 * k
            elem = (grow(emin, el, L) + grow(emax, eh, L)) / 2 * k
            if pois and elen:
                elem = (grow(emin, el, L) + grow(emax, eh, L)) / 2 * elen / 256  # veneno: 256avos por fotograma × duración
            vals.append(round(phys + elem, 2))
        if max(vals) > 0:
            out[n] = vals
    path = os.path.join(repo, 'src/d2skilldmg-data.js')
    with open(path, 'w', encoding='utf-8') as f:
        f.write('// Generado por tools/d2/extract_skill_dmg.py: daño medio de D2 por nivel (1–30), sin sinergias.\n')
        f.write('export const D2SKILLDMG = ' + json.dumps(out, separators=(',', ':')) + ';\n')
    print(len(out), 'habilidades')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
