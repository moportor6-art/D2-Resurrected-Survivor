"""0.98: botín fiel a D2. Extrae de los MPQ lo que decide qué suelta cada monstruo.

Salida: assets/d2/data/drops.json
  tc    = TreasureClassEx.txt: {nombre: {g, l, p, q: [único, conjunto, raro, mágico], nd, it: [[elemento, prob, mul]]}}
  auto  = clases de tesoro automáticas («weap6», «armo33»…): códigos de base por tipo y tramo de 3 niveles
  base  = por código de base: [nivel, excepcional/élite (0/1), de clase (0/1)]
  ratio = ItemRatio.txt (Lord of Destruction): normal, excepcional, de clase, de clase excepcional
  mon   = por monstruo del juego y jefe: [[TC normal, campeón, único, misión] × normal/pesadilla/infierno]

Uso: python3 extract_drops.py <dir_mpq> <repo>
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from d2text import read_txt  # noqa: E402
from extract_story_stats import MON  # noqa: E402

# jefes del juego que en D2 son superúnicos (SuperUniques.txt, columna Superunique)
SUPER = {
    'b_corpsefire': 'Corpsefire', 'b_bishibosh': 'Bishibosh', 'b_countess': 'The Countess', 'b_bloodwitch': 'Bloodwitch the Wild',
    'b_fangskin': 'Fangskin', 'b_sszark': 'Sszark the Burning', 'b_endugu': 'Witch Doctor Endugu', 'b_sarina': 'Sarina the Battlemaid',
    'b_council': 'Ismail Vilehand', 'b_vizier': 'Grand Vizier of Chaos', 'b_deseis': 'Lord De Seis', 'b_infector': 'Infector of Souls',
    'b_shenk': 'Shenk the Overseer', 'b_frozenstein': 'Frozenstein', 'b_coldworm': 'Coldworm the Burrower',
}
COLS = ['TreasureClass1', 'TreasureClass2', 'TreasureClass3', 'TreasureClass4']
SFX = ['', '(N)', '(H)']


def num(v):
    try:
        return int(v)
    except (TypeError, ValueError):
        return 0


def main():
    G, repo = sys.argv[1].rstrip('/') + '/', sys.argv[2]
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
    X = lambda n: read_txt(s.read('data\\global\\excel\\%s.txt' % n))
    tc = {}
    for r in X('TreasureClassEx'):
        name = r.get('Treasure Class')
        if not name:
            continue
        it = []
        for i in range(1, 11):
            v = (r.get('Item%d' % i) or '').strip('"')
            if not v:
                continue
            mul = 0
            if ',' in v:
                v, opt = v.split(',', 1)
                if opt.startswith('mul='):
                    mul = num(opt[4:])
            it.append([v, num(r.get('Prob%d' % i)), mul])
        tc[name] = dict(g=num(r.get('group')), l=num(r.get('level')), p=num(r.get('Picks')),
                        q=[num(r.get(k)) for k in ('Unique', 'Set', 'Rare', 'Magic')], nd=num(r.get('NoDrop')), it=it)
    # tipos de objeto: padres (Equiv1/2), si generan clases de tesoro automáticas y si son de una clase
    types = {r['Code']: r for r in X('ItemTypes') if r.get('Code')}

    def parents(t, seen=None):
        seen = seen or set()
        if not t or t in seen or t not in types:
            return seen
        seen.add(t)
        for k in ('Equiv1', 'Equiv2'):
            parents(types[t].get(k), seen)
        return seen
    auto, base = {}, {}
    for f in ('weapons', 'armor', 'misc'):
        for r in X(f):
            code, lvl = r.get('code'), num(r.get('level'))
            if not code or not lvl or r.get('spawnable') != '1':
                continue
            ps = parents(r.get('type')) | parents(r.get('type2'))
            uber = 1 if r.get('normcode') and code != r.get('normcode') else 0
            cls = 1 if any(types[t].get('Class') for t in ps if t in types) else 0
            base[code] = [lvl, uber, cls]
            for t in ps:  # todos los tipos: luego solo se guardan los que nombra alguna clase de tesoro
                auto.setdefault('%s%d' % (t, (lvl + 2) // 3 * 3), []).append(code)
    refs = {i[0] for t in tc.values() for i in t['it']}
    auto = {k: v for k, v in auto.items() if k in refs}
    ratio = {}
    for r in X('ItemRatio'):
        if r.get('Version') != '1':
            continue
        key = ('class' if r.get('Class Specific') == '1' else 'norm') + ('uber' if r.get('Uber') == '1' else '')
        ratio[key] = [num(r.get(k)) for k in ('Unique', 'UniqueDivisor', 'UniqueMin', 'Set', 'SetDivisor', 'SetMin',
                                               'Rare', 'RareDivisor', 'RareMin', 'Magic', 'MagicDivisor', 'MagicMin')]
    ms = {r['Id']: r for r in X('monstats') if r.get('Id')}
    su = {r['Superunique']: r for r in X('SuperUniques') if r.get('Superunique')}
    mon = {}
    for key, mid in MON.items():
        r = ms.get(mid)
        if r:
            mon[key] = [[r.get(c + d, '') for c in COLS] for d in SFX]
    for key, sid in SUPER.items():
        r = su.get(sid)
        if r:
            t = [r.get('TC'), r.get('TC(N)'), r.get('TC(H)')]
            mon[key] = [[t[i], t[i], t[i], (mon.get(key) or [[''] * 4] * 3)[i][3]] for i in range(3)]
    for key in mon:
        for row in mon[key]:
            for v in row:
                if v and v not in tc:
                    print('falta TC', key, v)
    out = os.path.join(repo, 'assets/d2/data/drops.json')
    with open(out, 'w') as f:
        json.dump(dict(tc=tc, auto=auto, base=base, ratio=ratio, mon=mon), f, separators=(',', ':'), ensure_ascii=False)
    print('tc', len(tc), 'auto', len(auto), 'bases', len(base), 'monstruos', len(mon), os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    main()
