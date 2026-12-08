"""Extrae todo lo del árbol de habilidades:
 - datos (skills.txt + skilldesc.txt + nombres en español) -> tree.json
 - iconos por clase y fondos del panel -> PNG
 - sprites de los proyectiles (por nombre de missiles.txt) y overlays -> stage

Uso: python3 extract_skills.py <carpeta_mpq> <salida_assets> <stage> <lista_missiles.txt>
Los proyectiles se escalan x2 con Lanczos (son efectos de luz, la IA no aporta).
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from dcc import read_dcc, read_dc6  # noqa: E402
from compose import load_palette, ORDER16, ORDER8  # noqa: E402
from d2text import read_txt, read_tbl  # noqa: E402

CLASSES = {  # charclass -> (clase del juego, letra del fondo, archivo de iconos, pestañas por página)
    'ama': ('amazon', 'a', 'amskillicon', {1: 'Arco y ballesta', 2: 'Pasivas y mágicas', 3: 'Jabalina y lanza'}),
    'sor': ('sorceress', 's', 'soskillicon', {1: 'Magia de fuego', 2: 'Magia de relámpago', 3: 'Magia de frío'}),
    'nec': ('necromancer', 'n', 'neskillicon', {1: 'Maldiciones', 2: 'Veneno y hueso', 3: 'Invocación'}),
    'pal': ('paladin', 'p', 'paskillicon', {1: 'Habilidades de combate', 2: 'Auras ofensivas', 3: 'Auras defensivas'}),
    'bar': ('barbarian', 'b', 'baskillicon', {1: 'Habilidades de combate', 2: 'Dominios', 3: 'Gritos de guerra'}),
    'dru': ('druid', 'd', 'drskillicon', {1: 'Invocación', 2: 'Cambio de forma', 3: 'Elemental'}),
    'ass': ('assassin', 'i', 'asskillicon', {1: 'Trampas', 2: 'Disciplinas de sombra', 3: 'Artes marciales'}),
}

ORDER32 = []
for a, b in zip(ORDER16, range(16, 32)):
    ORDER32 += [a, b]


def rgba(img, pal, add=False):
    rgb = pal[img]
    out = np.zeros(img.shape + (4,), np.uint8)
    out[..., :3] = rgb
    if add:
        a = rgb.max(axis=2)
        a[img == 0] = 0
        out[..., 3] = a
    else:
        out[..., 3] = (img > 0) * 255
    return out


def up2(im):
    return im.resize((im.width * 2, im.height * 2), Image.LANCZOS)


def main():
    G = sys.argv[1].rstrip('/') + '/'
    out_assets = sys.argv[2]
    stage = sys.argv[3]
    mis_list = [l.strip() for l in open(sys.argv[4]) if l.strip()]
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq', G + 'd2char.mpq'])
    pal = load_palette(s)
    st = {}
    for f in ['string', 'expansionstring', 'patchstring']:
        st.update(read_tbl(s.read('data\\local\\lng\\esp\\%s.tbl' % f)))
    skills = read_txt(s.read('data\\global\\excel\\skills.txt'))
    sdesc = {r['skilldesc']: r for r in read_txt(s.read('data\\global\\excel\\skilldesc.txt'))}
    byname = {r['skill']: r for r in skills}

    sd_out = os.path.join(out_assets, 'skills')
    os.makedirs(sd_out, exist_ok=True)
    tree = {}
    for cc, (cls, letter, iconfile, tabs) in CLASSES.items():
        entries = []
        for r in skills:
            if r['charclass'] != cc:
                continue
            d = sdesc.get(r['skilldesc'])
            if not d or d['SkillPage'] in ('', '0'):
                continue
            reqs = [x for x in (r.get('reqskill1'), r.get('reqskill2'), r.get('reqskill3')) if x]
            entries.append({
                'key': r['skill'],
                'name': st.get(d['str name'], r['skill']).strip(),
                'short': st.get(d['str short'], '').replace('\n', ' ').strip(),
                'long': st.get(d['str long'], '').replace('\n', ' ').strip(),
                'page': int(d['SkillPage']), 'row': int(d['SkillRow']), 'col': int(d['SkillColumn']),
                'icon': int(d['IconCel'] or 0),
                'reqlevel': int(r['reqlevel'] or 1),
                'reqs': reqs,
                'max': int(r['maxlvl'] or 20) if r.get('maxlvl') else 20,
            })
        tree[cls] = {'tabs': [tabs[1], tabs[2], tabs[3]], 'skills': entries, 'iconRows': (len(read_dc6(s.read('data\\global\\ui\\spells\\%s.dc6' % iconfile))[0]) + 9) // 10}
        # iconos: atlas de 48x48 escalado x2 (96x96)
        icons = read_dc6(s.read('data\\global\\ui\\spells\\%s.dc6' % iconfile))[0]
        n = len(icons)
        cols = 10
        rows = (n + cols - 1) // cols
        atlas = Image.new('RGBA', (cols * 96, rows * 96), (0, 0, 0, 0))
        for i, (img, ox, oy) in enumerate(icons):
            im = up2(Image.fromarray(rgba(img, pal)))
            atlas.paste(im, ((i % cols) * 96, (i // cols) * 96))
        atlas.save(os.path.join(sd_out, '%s_icons.webp' % cls), 'WEBP', quality=90)
        # fondo del panel: set 0 (columna de pestañas) + sets 1..3 (árbol de cada pestaña)
        bg = read_dc6(s.read('data\\global\\ui\\spells\\skltree_%s_back.dc6' % letter))[0]
        for k in range(4):
            f = [Image.fromarray(rgba(x[0], pal)) for x in bg[k * 4:k * 4 + 4]]
            im = Image.new('RGBA', (320, 432), (0, 0, 0, 0))
            im.paste(f[0], (0, 0))
            im.paste(f[1], (256, 0))
            im.paste(f[2], (0, 256))
            im.paste(f[3], (256, 256))
            up2(im).save(os.path.join(sd_out, '%s_tree%d.webp' % (cls, k)), 'WEBP', quality=92)
        print('árbol', cls, len(entries), 'habilidades,', n, 'iconos')
    with open(os.path.join(sd_out, 'tree.json'), 'w') as f:
        json.dump(tree, f, ensure_ascii=False)

    # proyectiles por nombre de missiles.txt
    ms = {r['Missile']: r for r in read_txt(s.read('data\\global\\excel\\missiles.txt'))}
    done = set()
    for name in mis_list:
        if name.startswith('overlay:'):
            path = 'data\\global\\overlays\\%s.dcc' % name[8:]
            add = True
            key = name[8:]
        else:
            r = ms.get(name)
            if not r or not r.get('CelFile') or r['CelFile'] == 'null':
                print('  sin gráfico:', name)
                continue
            path = 'data\\global\\missiles\\%s.dcc' % r['CelFile']
            add = r.get('Trans', '0') not in ('', '0')
            key = name
        key = key.replace(' ', '_').lower()
        if key in done:
            continue
        raw = s.read(path)
        if raw is None:
            print('  no existe', path)
            continue
        dirs = read_dcc(raw)
        nd = len(dirs)
        order = {32: ORDER32, 16: ORDER16, 8: ORDER8}.get(nd, list(range(nd)))
        if nd == 32:  # 16 direcciones bastan para un efecto
            order = order[::2]
        if nd > 32:
            order = list(range(0, nd, nd // 16))[:16]
        nfr = len(dirs[0].frames)
        step = max(1, (nfr + 15) // 16)
        fidx = list(range(0, nfr, step))
        minx = min(d.box[0] for d in dirs)
        miny = min(d.box[1] for d in dirs)
        maxx = max(d.box[0] + d.box[2] for d in dirs)
        maxy = max(d.box[1] + d.box[3] for d in dirs)
        W, H = maxx - minx, maxy - miny
        od = os.path.join(stage, 'missiles', key, 'all')
        os.makedirs(od, exist_ok=True)
        trims = {}
        for di, src in enumerate(order):
            d = dirs[src]
            for fi, fsrc in enumerate(fidx):
                fr = d.frames[fsrc]
                canvas = np.zeros((H, W, 4), np.uint8)
                x, y, w, h = d.box
                canvas[y - miny:y - miny + h, x - minx:x - minx + w] = rgba(fr, pal, add)
                im = Image.fromarray(canvas)
                bb = im.getbbox()
                name_png = '%02d_%02d.png' % (di, fi)
                if not bb:
                    trims[name_png] = None
                    continue
                trims[name_png] = list(bb)
                up2(im.crop(bb)).save(os.path.join(od, name_png))
        with open(os.path.join(od, 'trims.json'), 'w') as f:
            json.dump(trims, f)
        meta = {'id': key, 'name': key, 'blend': 'add' if add else 'normal', 'scale': 2,
                'anims': {'all': {'w': W, 'h': H, 'ax': -minx, 'ay': -miny, 'fps': 25.0 / step,
                                  'event': None, 'dirs': len(order), 'n': len(fidx)}}}
        with open(os.path.join(stage, 'missiles', key, 'meta.json'), 'w') as f:
            json.dump(meta, f)
        done.add(key)
        print('  efecto', key, len(order), 'dir', len(fidx), 'frames')


if __name__ == '__main__':
    main()
