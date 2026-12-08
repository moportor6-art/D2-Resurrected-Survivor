"""Animaciones de caída ("flippy") de los objetos de D2 + su sonido de caída.

Salida: <repo>/assets/d2/flippy/<archivo>/sprite.json + all_0.webp  (escala 1, originales)
        <repo>/assets/d2/items/flippy.json = { code: {f: archivo, snd: evento} }
Uso: python3 extract_flippy.py <dir_mpq> <repo>
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from compose import load_palette  # noqa: E402
from dcc import read_dc6  # noqa: E402
from d2text import read_txt  # noqa: E402

# dropsound de D2 (sounds.txt item_*) -> evento del juego
SND = {
    'item_sword': 'drop_sword', 'item_largemetalweapon': 'drop_bigmetal', 'item_smallmetalweapon': 'drop_smallmetal',
    'item_bow': 'drop_bow', 'item_xbow': 'drop_xbow', 'item_staff': 'drop_staff', 'item_wand': 'drop_wand',
    'item_javelins': 'drop_javelin', 'item_lightarmor': 'drop_lightarmor', 'item_chainarmor': 'drop_chainarmor',
    'item_platearmor': 'drop_platearmor', 'item_helm': 'drop_helm', 'item_cap': 'drop_cap',
    'item_woodshield': 'drop_woodshield', 'item_metalshield': 'drop_metalshield', 'item_gloves': 'drop_gloves',
    'item_glovesmetal': 'drop_glovesmetal', 'item_gloveschain': 'drop_glovesmetal', 'item_boots': 'drop_boots',
    'item_bootsmetal': 'drop_bootsmetal', 'item_bootschain': 'drop_bootsmetal', 'item_belt': 'drop_belt',
    'item_ring': 'drop_ring', 'item_amulet': 'drop_amulet', 'item_potion': 'drop_potion', 'item_gem': 'drop_gem',
    'item_skull': 'drop_skull', 'item_gold': 'drop_gold', 'item_rune': 'drop_rune', 'item_charm': 'drop_charm',
    'item_jewel': 'drop_jewel', 'item_head': 'drop_head', 'item_woodweaponlarge': 'drop_staff', 'item_scroll': 'drop_potion',
}


def main():
    G = sys.argv[1].rstrip('/') + '/'
    repo = sys.argv[2]
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq', G + 'd2char.mpq'])
    pal = load_palette(s)
    mapping = {}
    files = {}
    for t in ['weapons', 'armor', 'misc']:
        for r in read_txt(s.read('data\\global\\excel\\%s.txt' % t)):
            code, fl = r.get('code'), r.get('flippyfile')
            if not code or not fl or code in mapping:
                continue
            files.setdefault(fl.lower(), None)
            mapping[code] = {'f': fl.lower(), 'snd': SND.get((r.get('dropsound') or '').lower(), 'drop_lightarmor')}
    done = 0
    for fl in sorted(files):
        try:
            dirs = read_dc6(s.read('data\\global\\items\\%s.dc6' % fl))
        except Exception:
            print('  no existe', fl)
            continue
        frames = dirs[0]
        ims = []
        for img, ox, oy in frames:
            rgba = np.zeros(img.shape + (4,), np.uint8)
            rgba[..., :3] = pal[img]
            rgba[..., 3] = (img > 0) * 255
            im = Image.fromarray(rgba)
            bb = im.getbbox()
            if not bb:
                ims.append(None)
                continue
            ims.append((im.crop(bb), ox + bb[0], oy + bb[1]))
        W = sum(i[0].width + 1 for i in ims if i)
        H = max([i[0].height for i in ims if i] or [1])
        sheet = Image.new('RGBA', (max(1, W), H))
        x = 0
        layout = []
        for it in ims:
            if not it:
                layout.append(None)
                continue
            im, ox, oy = it
            sheet.paste(im, (x, 0))
            layout.append([0, x, 0, im.width, im.height, ox, oy])
            x += im.width + 1
        od = os.path.join(repo, 'assets', 'd2', 'flippy', fl)
        os.makedirs(od, exist_ok=True)
        sheet.save(os.path.join(od, 'all_0.webp'), 'WEBP', lossless=True)
        meta = {'id': fl, 'name': fl, 'scale': 1, 'anims': {'all': {'fps': 25.0, 'event': None, 'dirs': 1, 'n': len(layout),
                                                                    'sheets': ['all_0.webp'], 'frames': [layout]}}}
        with open(os.path.join(od, 'sprite.json'), 'w') as f:
            json.dump(meta, f, separators=(',', ':'))
        done += 1
    mapping = {c: m for c, m in mapping.items() if os.path.exists(os.path.join(repo, 'assets', 'd2', 'flippy', m['f']))}
    with open(os.path.join(repo, 'assets', 'd2', 'items', 'flippy.json'), 'w') as f:
        json.dump(mapping, f, separators=(',', ':'))
    print(done, 'animaciones,', len(mapping), 'objetos')


if __name__ == '__main__':
    main()
