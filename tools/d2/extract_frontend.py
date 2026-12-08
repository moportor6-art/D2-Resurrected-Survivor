"""0.8: gráficos del frontend de D2 (menú principal, logo en llamas, selector con hoguera, botones de piedra).

  python3 extract_frontend.py stage <carpeta_mpq> <stage>      # DC6 -> PNG por fotograma + meta.json
  python3 extract_frontend.py pack <stage> <salida> [ai_stage]  # hojas WebP + front.json
                                                                # (con ai_stage: fotogramas x2 de upscale.py)
Paletas como el juego original: Sky (título y menú), fechar (hoguera y personajes), Units (logo y botones).
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

F = 'data\\global\\ui\\FrontEnd\\'


def P(fn):
    """Ruta en el MPQ: los de CharSelect vienen como ..\\CharSelect\\x."""
    return 'data\\global\\ui\\' + fn[3:] if fn.startswith('..') else F + fn
# fondos 800x600 en 12 trozos de 256
SCREENS = {'title': ('trademarkscreenEXP.dc6', 'Sky'), 'menu': ('gameselectscreenEXP.dc6', 'Sky'),
           'create': ('charactercreationscreenEXP.dc6', 'fechar'),
           'select': ('..\\CharSelect\\characterselectscreenEXP.dc6', 'Sky')}
# animaciones: nombre -> (archivo, paleta, aditiva)
ANIMS = {'logo_fire_l': ('D2logoFireLeft.DC6', 'Units', True), 'logo_fire_r': ('D2logoFireRight.DC6', 'Units', True),
         'logo_black_l': ('D2logoBlackLeft.DC6', 'Units', False), 'logo_black_r': ('D2logoBlackRight.DC6', 'Units', False),
         'fire': ('fire.DC6', 'fechar', True)}
# botones de piedra: nombre -> (archivo, nº de trozos horizontales por estado)
BUTTONS = {'wide': ('WideButtonBlank.dc6', 2), 'medium': ('MediumButtonBlank.dc6', 1), 'cancel': ('CancelButtonBlank.dc6', 1),
           'textbox': ('textbox2.dc6', 1), 'popup': ('PopUpOKCancel2.dc6', 2),
           'tall': ('..\\CharSelect\\TallButtonBlank.dc6', 1), 'selbox': ('..\\CharSelect\\charselectbox.DC6', 2)}
CLASSES = {'amazon': 'AM', 'assassin': 'AS', 'barbarian': 'BA', 'druid': 'DZ', 'necromancer': 'NE', 'paladin': 'PA',
           'sorceress': 'SO'}
CLS_ANIMS = ['NU1', 'NU2', 'FW', 'FWs', 'NU3', 'NU3s', 'BW', 'BWs']


def find(mp, path):
    """Los nombres en los MPQ no respetan mayúsculas; prueba variantes."""
    d, n = path.rsplit('\\', 1)
    base, ext = n.rsplit('.', 1)
    for cand in [n, base + '.' + ext.upper(), base + '.' + ext.lower(), base.lower() + '.' + ext.lower(),
                 base.upper() + '.' + ext.upper(), base.lower() + '.' + ext.upper()]:
        p = d + '\\' + cand
        if mp.has(p):
            try:
                return mp.read(p)
            except Exception:
                pass
    return None


def stage(gdir, st):
    from mpq import MPQSet
    from dcc import read_dc6
    from compose import load_palette
    g = gdir.rstrip('/') + '/'
    mp = MPQSet([p for p in [g + 'Patch_D2.mpq', g + 'd2exp.mpq', g + 'd2data.mpq'] if os.path.exists(p)])
    pals = {}

    def pal(n):
        if n not in pals:
            pals[n] = load_palette(mp, n)
        return pals[n]

    def rgba(img, p):
        out = np.zeros(img.shape + (4,), np.uint8)
        out[..., :3] = p[img]
        out[..., 3] = np.where(img > 0, 255, 0)
        return Image.fromarray(out)

    meta = {'screens': {}, 'anims': {}, 'buttons': {}}
    os.makedirs(st, exist_ok=True)
    for k, (fn, pn) in SCREENS.items():
        fr = read_dc6(mp.read(P(fn)))[0]
        A = np.zeros((768, 1024, 3), np.uint8)
        for i, f in enumerate(fr):
            r, c = divmod(i, 4)
            h, w = f[0].shape
            A[r * 256:r * 256 + h, c * 256:c * 256 + w] = pal(pn)[f[0]]
        Image.fromarray(A[:600, :800]).save(os.path.join(st, 'screen_%s.png' % k))
        meta['screens'][k] = 'screen_%s.png' % k

    def dump_anim(name, data, pn, add):
        fr = read_dc6(data)[0]
        d = os.path.join(st, 'anim', name)
        os.makedirs(d, exist_ok=True)
        offs = []
        for i, (img, ox, oy) in enumerate(fr):
            rgba(img, pal(pn)).save(os.path.join(d, '%03d.png' % i))
            offs.append([int(ox), int(oy)])
        meta['anims'][name] = {'add': add, 'offs': offs}

    for name, (fn, pn, add) in ANIMS.items():
        dump_anim(name, mp.read(F + fn), pn, add)
    for cls, t in CLASSES.items():
        for a in CLS_ANIMS:
            data = find(mp, F + '%s\\%s%s.DC6' % (cls, t, a))
            if data is None:
                continue  # no todas las clases tienen capa «s»
            dump_anim('%s_%s' % (cls, a.lower()), data, 'fechar', a.endswith('s'))

    for name, (fn, parts) in BUTTONS.items():
        fr = read_dc6(mp.read(P(fn)))[0]
        states = []
        for si in range(len(fr) // parts):
            pieces = [fr[si * parts + j][0] for j in range(parts)]
            h = max(p.shape[0] for p in pieces)
            img = np.zeros((h, sum(p.shape[1] for p in pieces)), np.uint8)
            x = 0
            for p in pieces:
                img[:p.shape[0], x:x + p.shape[1]] = p
                x += p.shape[1]
            fnm = 'btn_%s_%d.png' % (name, si)
            rgba(img, pal('Units')).save(os.path.join(st, fnm))
            states.append(fnm)
        meta['buttons'][name] = states
    json.dump(meta, open(os.path.join(st, 'meta.json'), 'w'), indent=1)
    print('stage ok:', len(meta['anims']), 'animaciones')


def pack(st, out, ai=None):
    """Hojas WebP de hasta 2048 de ancho; front.json con [hoja, x, y, w, h, ox, oy] por fotograma (px del original)."""
    meta = json.load(open(os.path.join(st, 'meta.json')))
    scale = 2 if ai else 1
    os.makedirs(out, exist_ok=True)
    res = {'scale': scale, 'screens': {}, 'anims': {}, 'buttons': {}}

    def up(rel):
        """Imagen (y su recorte) a escala: del stage de IA si existe, si no bicúbica."""
        if ai:
            p = os.path.join(ai, rel)
            if os.path.exists(p):
                tr = json.load(open(os.path.join(os.path.dirname(p), 'trims.json'))) if os.path.exists(
                    os.path.join(os.path.dirname(p), 'trims.json')) else {}
                bb = tr.get(os.path.basename(p))
                return Image.open(p).convert('RGBA'), (bb[0], bb[1]) if bb else (0, 0)
        im = Image.open(os.path.join(st, rel)).convert('RGBA')
        bb = im.getbbox()
        if bb is None:
            return None, (0, 0)
        im = im.crop(bb)
        if scale > 1:
            im = im.resize((im.width * scale, im.height * scale), Image.BICUBIC)
        return im, (bb[0], bb[1])

    for k, f in meta['screens'].items():
        im = Image.open(os.path.join(ai, f) if ai and os.path.exists(os.path.join(ai, f)) else os.path.join(st, f))
        im = im.convert('RGB')
        if im.width != 800 * scale:
            im = im.resize((800 * scale, 600 * scale), Image.LANCZOS)
        im.save(os.path.join(out, k + '.webp'), quality=88)
        res['screens'][k] = k + '.webp'
    for k, states in meta['buttons'].items():
        res['buttons'][k] = []
        for f in states:
            im = Image.open(os.path.join(st, f)).convert('RGBA')
            if scale > 1:
                im = im.resize((im.width * scale, im.height * scale), Image.LANCZOS)
            im.save(os.path.join(out, f.replace('.png', '.webp')), lossless=True)
            res['buttons'][k].append(f.replace('.png', '.webp'))
    for name, a in meta['anims'].items():
        frames = []
        for i, (ox, oy) in enumerate(a['offs']):
            im, (tx, ty) = up('anim/%s/%03d.png' % (name, i))
            frames.append((im, ox + tx, oy + ty))
        # estante simple
        W = 2048
        sheets, cur, x, y, rowh, rects = [], [], 0, 0, 0, []
        for im, ox, oy in frames:
            if im is None:
                rects.append(None)
                continue
            if x + im.width > W:
                x, y, rowh = 0, y + rowh + 1, 0
            if y + im.height > W:
                sheets.append((cur, y))
                cur, x, y, rowh = [], 0, 0, 0
            cur.append((im, x, y))
            rects.append([len(sheets), x, y, im.width, im.height, ox, oy])
            x += im.width + 1
            rowh = max(rowh, im.height)
        sheets.append((cur, y + rowh))
        files = []
        for si, (items, h) in enumerate(sheets):
            w = max((px + im.width for im, px, _ in items), default=1)
            sh = Image.new('RGBA', (w, max(1, h)))
            for im, px, py in items:
                sh.paste(im, (px, py))
            fn = '%s_%d.webp' % (name, si)
            sh.save(os.path.join(out, fn), quality=90, method=6)
            files.append(fn)
        res['anims'][name] = {'add': a['add'], 'sheets': files, 'frames': rects}
    json.dump(res, open(os.path.join(out, 'front.json'), 'w'), separators=(',', ':'))
    print('pack ok, escala', scale, len(res['anims']), 'animaciones')


if __name__ == '__main__':
    if sys.argv[1] == 'stage':
        stage(sys.argv[2], sys.argv[3])
    else:
        pack(sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else None)
