"""Base de datos de objetos de D2 para el juego (0.65): bases, prefijos/sufijos mágicos,
únicos, conjuntos, palabras rúnicas y runas, con nombres en español y sus propiedades
originales (prop, param, min, max).

Uso: python3 extract_itemdb.py <dir_mpq> <repo>
Salida: <repo>/src/d2itemdb-data.js  (export const D2DB = {...})
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from d2text import read_txt, read_tbl  # noqa: E402

CLASS_TYPES = {'orb': 'sorceress', 'head': 'necromancer', 'ashd': 'paladin', 'phlm': 'barbarian', 'pelt': 'druid',
               'h2h': 'assassin', 'h2h2': 'assassin', 'abow': 'amazon', 'aspe': 'amazon', 'ajav': 'amazon'}
SLOT = {'helm': 'helm', 'circ': 'helm', 'pelt': 'helm', 'phlm': 'helm', 'tors': 'armor', 'shie': 'shield', 'ashd': 'shield',
        'head': 'shield', 'glov': 'gloves', 'boot': 'boots', 'belt': 'belt', 'amul': 'amulet', 'ring': 'ring',
        'scha': 'charm', 'mcha': 'charm', 'lcha': 'charm', 'jewl': 'jewel'}
WTYPE = {'axe': 'axe', 'taxe': 'axe', 'swor': 'sword', 'knif': 'dagger', 'tkni': 'dagger', 'mace': 'mace', 'club': 'mace',
         'hamm': 'mace', 'scep': 'scepter', 'wand': 'wand', 'staf': 'staff', 'pole': 'polearm', 'spea': 'spear',
         'aspe': 'spear', 'jave': 'javelin', 'ajav': 'javelin', 'bow': 'bow', 'abow': 'bow', 'xbow': 'xbow', 'orb': 'orb',
         'h2h': 'claw', 'h2h2': 'claw'}
CLS3 = {'ama': 'amazon', 'sor': 'sorceress', 'nec': 'necromancer', 'pal': 'paladin', 'bar': 'barbarian',
        'dru': 'druid', 'ass': 'assassin'}


def num(v, d=0):
    try:
        return int(v)
    except (TypeError, ValueError):
        return d


def clean(t):
    return re.sub(r'\s+', ' ', (t or '').replace('\n', ' ')).strip()


def cap(t):
    return t[:1].upper() + t[1:] if t else t


def gendered(t):
    """'[fs]robusta[ms]robusto[fp]..' -> {'fs': 'robusta', 'ms': 'robusto'}; sin etiquetas -> {'': texto}"""
    if not t:
        return None
    parts = re.findall(r'\[([a-z]{2})\]([^\[]*)', t)
    if not parts:
        return clean(t)
    d = {k: clean(v) for k, v in parts}
    return {'f': d.get('fs') or d.get('ms'), 'm': d.get('ms') or d.get('fs')}


def main():
    G = sys.argv[1].rstrip('/') + '/'
    repo = sys.argv[2]
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq', G + 'd2char.mpq'])
    st = {}
    for f in ['string', 'expansionstring', 'patchstring']:
        st.update(read_tbl(s.read('data\\local\\lng\\esp\\%s.tbl' % f)))
    T = lambda n: read_txt(s.read('data\\global\\excel\\%s.txt' % n))  # noqa: E731
    icons = json.load(open(os.path.join(repo, 'assets', 'd2', 'items', 'items.json')))['items']

    # tipos: cierre de equivalencias (swor -> mele -> weap)
    types = {r['Code']: [e for e in (r.get('Equiv1'), r.get('Equiv2')) if e] for r in T('itemtypes') if r.get('Code')}

    def closure(t):
        out, todo = [], [t]
        while todo:
            x = todo.pop()
            if x and x not in out:
                out.append(x)
                todo += types.get(x, [])
        return out

    # habilidades: id -> nombre (clave del árbol)
    skills = {}
    for r in T('skills'):
        if r.get('skill'):
            skills[str(num(r.get('Id'), -1))] = [r['skill'], CLS3.get(r.get('charclass'), '')]

    def prop_list(r, keys):
        out = []
        for kp, kpar, kmin, kmax in keys:
            code = r.get(kp)
            if not code:
                continue
            par = r.get(kpar) or ''
            if par.isdigit() and code in ('skill', 'oskill', 'aura', 'hit-skill', 'gethit-skill', 'att-skill',
                                           'charged', 'death-skill', 'levelup-skill', 'kill-skill', 'skill-rand'):
                par = skills.get(par, [par])[0]
            out.append([code, par, num(r.get(kmin)), num(r.get(kmax), num(r.get(kmin)))])
        return out

    # ---- bases
    bases = {}
    for tab in ['weapons', 'armor', 'misc']:
        for r in T(tab):
            code = r.get('code')
            if not code or code not in icons or code in bases:
                continue
            t = r.get('type')
            slot = 'weapon' if tab == 'weapons' else SLOT.get(t)
            if not slot or num(r.get('spawnable'), 1) == 0 and slot != 'charm':
                continue
            if tab == 'misc' and slot not in ('amulet', 'ring', 'charm', 'jewel'):
                continue
            name = icons[code].get('n') or code  # nombre ya limpio (extract_items.py)
            gender = 'f' if (st.get(r.get('namestr')) or '').startswith('[f') else 'm'
            tier = 1 if code == r.get('normcode') or not r.get('normcode') else 2 if code == r.get('ubercode') else 3
            b = {'c': code, 'n': name[:1].upper() + name[1:] if name else code, 'g': gender, 's': slot, 't': t,
                 'ty': closure(t), 'q': num(r.get('level')), 'r': num(r.get('levelreq')), 'str': num(r.get('reqstr')),
                 'dex': num(r.get('reqdex')), 'tier': tier, 'so': num(r.get('gemsockets')),
                 'up': [r.get('normcode') or code, r.get('ubercode') or '', r.get('ultracode') or ''],
                 # aspecto en el héroe (0.75): gráfico, clase de arma y nivel de armadura por parte del cuerpo
                 'gfx': (r.get('alternategfx') or r.get('alternateGfx') or code).lower()}
            if tab == 'weapons':
                b['wc'] = r.get('wclass') or '1hs'
                b['wc2'] = r.get('2handedwclass') or b['wc']
                if r.get('1or2handed') == '1':
                    b['h12'] = 1
            if tab == 'armor' and r.get('Torso'):
                b['av'] = [num(r.get(k)) for k in ('Torso', 'Legs', 'rArm', 'lArm', 'rSPad', 'lSPad')]
            if slot == 'weapon':
                b['w'] = WTYPE.get(t, 'mace')
                if r.get('2handed') == '1':
                    b['h2'] = 1
                    b['d'] = [num(r.get('2handmindam')), num(r.get('2handmaxdam'))]
                    if not b['d'][1]:
                        b['d'] = [num(r.get('mindam')), num(r.get('maxdam'))]
                else:
                    b['d'] = [num(r.get('mindam')) or num(r.get('minmisdam')), num(r.get('maxdam')) or num(r.get('maxmisdam'))]
            else:
                b['ac'] = [num(r.get('minac')), num(r.get('maxac'))]
                if r.get('block'):
                    b['bl'] = num(r.get('block'))
            if t in CLASS_TYPES:
                b['cls'] = CLASS_TYPES[t]
            bases[code] = b

    # ---- afijos mágicos
    def affixes(name, kind):
        out = []
        for r in T(name):
            if not r.get('Name') or r.get('spawnable') != '1':
                continue
            props = prop_list(r, [('mod%dcode' % i, 'mod%dparam' % i, 'mod%dmin' % i, 'mod%dmax' % i) for i in (1, 2, 3)])
            if not props:
                continue
            out.append({'n': gendered(st.get(r['Name'], r['Name'])), 'k': kind, 'q': num(r.get('level')),
                        'mx': num(r.get('maxlevel')), 'r': num(r.get('levelreq')), 'rare': r.get('rare') == '1',
                        'fr': num(r.get('frequency'), 1), 'gr': num(r.get('group')),
                        'it': [r['itype%d' % i] for i in range(1, 8) if r.get('itype%d' % i)],
                        'et': [r['etype%d' % i] for i in range(1, 6) if r.get('etype%d' % i)],
                        'cls': CLS3.get(r.get('class') or '', None), 'p': props})
        return out

    prefixes = affixes('magicprefix', 'p')
    suffixes = affixes('magicsuffix', 's')

    # ---- únicos
    uniques = []
    for r in T('uniqueitems'):
        code = r.get('code')
        if not code or code not in bases or r.get('enabled') != '1':
            continue
        props = prop_list(r, [('prop%d' % i, 'par%d' % i, 'min%d' % i, 'max%d' % i) for i in range(1, 13)])
        uniques.append({'id': r['index'], 'n': cap(clean(st.get(r['index'], r['index']))), 'c': code, 'q': num(r.get('lvl')),
                        'r': num(r.get('lvl req')), 'rar': num(r.get('rarity'), 1), 'p': props})

    # ---- conjuntos
    sets = {}
    for r in T('sets'):
        if not r.get('index'):
            continue
        partial = {}
        for n in (2, 3, 4, 5):
            for ab in 'ab':
                pl = prop_list(r, [('PCode%d%s' % (n, ab), 'PParam%d%s' % (n, ab), 'PMin%d%s' % (n, ab), 'PMax%d%s' % (n, ab))])
                if pl:
                    partial.setdefault(str(n), []).extend(pl)
        full = prop_list(r, [('FCode%d' % i, 'FParam%d' % i, 'FMin%d' % i, 'FMax%d' % i) for i in range(1, 9)])
        sets[r['index']] = {'n': clean(st.get(r['index'], r['index'])), 'q': num(r.get('level')), 'part': partial,
                            'full': full, 'pieces': []}
    setitems = []
    for r in T('setitems'):
        code = r.get('item')
        if not code or code not in bases or r.get('set') not in sets:
            continue
        props = prop_list(r, [('prop%d' % i, 'par%d' % i, 'min%d' % i, 'max%d' % i) for i in range(1, 10)])
        bonus = {}
        for i in range(1, 6):
            pl = prop_list(r, [('aprop%d%s' % (i, ab), 'apar%d%s' % (i, ab), 'amin%d%s' % (i, ab), 'amax%d%s' % (i, ab)) for ab in 'ab'])
            if pl:
                bonus[str(i + 1)] = pl
        it = {'id': r['index'], 'n': cap(clean(st.get(r['index'], r['index']))), 'set': r['set'], 'c': code,
              'q': num(r.get('lvl')), 'r': num(r.get('lvl req')), 'p': props, 'b': bonus}
        setitems.append(it)
        sets[r['set']]['pieces'].append(r['index'])

    # ---- runas (gems.txt) y palabras rúnicas
    runes = []
    for r in T('gems'):
        code = r.get('code') or ''
        if not re.match(r'^r\d\d$', code):
            continue
        rn = re.sub(r'\[[a-z]+\]', '', st.get(code, r.get('name', code)) or code)
        rn = re.sub(r'^(la )?runa ', '', clean(rn), flags=re.I)
        runes.append({'c': code, 'n': rn,
                      'q': bases.get(code, {}).get('q') or num(next((x.get('level') for x in T('misc') if x.get('code') == code), 1)),
                      'w': prop_list(r, [('weaponMod%dCode' % i, 'weaponMod%dParam' % i, 'weaponMod%dMin' % i, 'weaponMod%dMax' % i) for i in (1, 2, 3)]),
                      'h': prop_list(r, [('helmMod%dCode' % i, 'helmMod%dParam' % i, 'helmMod%dMin' % i, 'helmMod%dMax' % i) for i in (1, 2, 3)]),
                      's': prop_list(r, [('shieldMod%dCode' % i, 'shieldMod%dParam' % i, 'shieldMod%dMin' % i, 'shieldMod%dMax' % i) for i in (1, 2, 3)])})
    # gemas y cráneos (7 tipos × 5 calidades)
    GEM_T = {'gema': 'amethyst', 'gemt': 'topaz', 'gems': 'sapphire', 'geme': 'emerald', 'gemr': 'ruby', 'gemd': 'diamond', 'gemz': 'skull'}
    gem_type = {r['code']: r.get('type') for r in T('misc') if r.get('code')}
    gem_lvl = {r['code']: num(r.get('level')) for r in T('misc') if r.get('code')}
    gems = []
    for r in T('gems'):
        code = r.get('code') or ''
        if code not in gem_type or gem_type[code] not in GEM_T:
            continue
        gems.append({'c': code, 'n': icons.get(code, {}).get('n', code), 'k': GEM_T[gem_type[code]], 'q': gem_lvl.get(code, 1),
                     'w': prop_list(r, [('weaponMod%dCode' % i, 'weaponMod%dParam' % i, 'weaponMod%dMin' % i, 'weaponMod%dMax' % i) for i in (1, 2, 3)]),
                     'h': prop_list(r, [('helmMod%dCode' % i, 'helmMod%dParam' % i, 'helmMod%dMin' % i, 'helmMod%dMax' % i) for i in (1, 2, 3)]),
                     's': prop_list(r, [('shieldMod%dCode' % i, 'shieldMod%dParam' % i, 'shieldMod%dMin' % i, 'shieldMod%dMax' % i) for i in (1, 2, 3)])})
    for k in GEM_T.values():
        grp = sorted([g for g in gems if g['k'] == k], key=lambda g: g['q'])
        for i, g in enumerate(grp):
            g['g'] = i  # 0 fragmentada … 4 perfecta
    runewords = []
    for r in T('runes'):
        if r.get('complete') != '1':
            continue
        rs = [r['Rune%d' % i] for i in range(1, 7) if r.get('Rune%d' % i)]
        runewords.append({'id': r['Name'], 'n': clean(st.get(r['Name'], r.get('Rune Name'))), 'en': r.get('Rune Name'),
                          'runes': rs, 'it': [r['itype%d' % i] for i in range(1, 7) if r.get('itype%d' % i)],
                          'et': [r['etype%d' % i] for i in range(1, 4) if r.get('etype%d' % i)],
                          'p': prop_list(r, [('T1Code%d' % i, 'T1Param%d' % i, 'T1Min%d' % i, 'T1Max%d' % i) for i in range(1, 8)])})

    # ---- recetas del Cubo Horádrico (cubemain.txt) que tienen sentido en el survivor
    SKIP = {'msf', 'vip', 'qf1', 'qhr', 'qey', 'qbr', 'leg', 'tbk', 'pk1', 'pk2', 'pk3', 'dhn', 'bey', 'mbr', 'tes', 'ceh',
            'bet', 'fed', 'aqv', 'cqv', 'opm', 'gpl', 'tsc', 'spea'}
    Praw = T('magicprefix')
    Sraw = T('magicsuffix')

    def aff(raw, i, kind):
        r = raw[i]
        return {'n': gendered(st.get(r['Name'], r['Name'])), 'k': kind,
                'p': prop_list(r, [('mod%dcode' % j, 'mod%dparam' % j, 'mod%dmin' % j, 'mod%dmax' % j) for j in (1, 2, 3)])}
    cube = []
    for r in T('cubemain'):
        if r.get('enabled') != '1':
            continue
        ins = [r['input %d' % i].strip('"') for i in range(1, 8) if r.get('input %d' % i)]
        out = (r.get('output') or '').strip('"')
        toks = [t.split(',')[0] for t in ins + [out]]
        if any(t in SKIP for t in toks) or 'Portal' in out or 'low' in ' '.join(ins):
            continue
        if 'rep' in out.split(',') and 'rch' not in out.split(','):
            continue  # reparar: sin durabilidad en el survivor
        rec = {'d': r.get('description', '').strip('"'), 'in': ins, 'out': out, 'lvl': num(r.get('lvl')),
               'ilvl': num(r.get('ilvl')), 'plvl': num(r.get('plvl')),
               'mods': [[r['mod %d' % i], r.get('mod %d param' % i) or '', num(r.get('mod %d min' % i)), num(r.get('mod %d max' % i)),
                         num(r.get('mod %d chance' % i), 100)] for i in range(1, 6) if r.get('mod %d' % i)]}
        for part in out.split(','):
            if part.startswith('pre='):
                rec['pre'] = aff(Praw, int(part[4:]), 'p')
            if part.startswith('suf='):
                rec['suf'] = aff(Sraw, int(part[4:]), 's')
        cube.append(rec)
    # el atributo «spea» (lanza+carcaj) se saltó arriba; la receta de lanza de seguridad es «spea,mag» — se recupera
    for r in T('cubemain'):
        ins = [r['input %d' % i].strip('"') for i in range(1, 8) if r.get('input %d' % i)]
        if r.get('enabled') == '1' and ins and ins[0] == 'spea,mag':
            cube.append({'d': r.get('description', ''), 'in': ins, 'out': (r.get('output') or '').strip('"'), 'lvl': num(r.get('lvl')),
                         'ilvl': num(r.get('ilvl')), 'plvl': num(r.get('plvl')),
                         'mods': [[r['mod %d' % i], r.get('mod %d param' % i) or '', num(r.get('mod %d min' % i)), num(r.get('mod %d max' % i)),
                                   num(r.get('mod %d chance' % i), 100)] for i in range(1, 6) if r.get('mod %d' % i)]})

    db = {'cube': cube, 'bases': bases, 'prefixes': prefixes, 'suffixes': suffixes, 'uniques': uniques, 'sets': sets,
          'setitems': setitems, 'runes': runes, 'runewords': runewords, 'skills': skills, 'gems': gems}
    out = os.path.join(repo, 'src', 'd2itemdb-data.js')
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        f.write('/** Objetos de D2 (generado por tools/d2/extract_itemdb.py desde los MPQ). No editar a mano. */\n')
        f.write('export const D2DB = ' + json.dumps(db, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print({k: len(v) for k, v in db.items()}, os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    main()
