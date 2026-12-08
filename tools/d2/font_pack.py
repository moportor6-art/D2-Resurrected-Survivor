"""Fuentes de D2 (DC6 + TBL) -> atlas PNG + JSON {char: [x,y,w,h,adv]}.
Uso: python3 font_pack.py <carpeta_mpq> <salida> font16 fontexocet10 ..."""
import json, os, struct, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet
from dcc import read_dc6
from compose import load_palette

def main():
    G = sys.argv[1].rstrip('/') + '/'
    out = sys.argv[2]
    os.makedirs(out, exist_ok=True)
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
    pal = load_palette(s, 'ACT1')
    for name in sys.argv[3:]:
        frames = read_dc6(s.read('data\\local\\font\\latin\\%s.dc6' % name))[0]
        tbl = s.read('data\\local\\font\\latin\\%s.tbl' % name)
        # TBL: 'Woo!' + u16 + u32 + u8 alto + u8 ancho máx; luego entradas de 14 bytes
        line_h = tbl[10]
        glyphs = {}
        p = 12
        while p + 14 <= len(tbl):
            code, _, w, h, _, _, frame = struct.unpack_from('<HBBBBHH', tbl, p)
            glyphs[code] = (frame, w, h)
            p += 14
        # atlas
        cells = []
        for code, (fi, w, h) in sorted(glyphs.items()):
            if fi >= len(frames):
                continue
            img = frames[fi][0]
            cells.append((code, fi, w, img))
        W = 1024
        x = y = rowh = 0
        place = {}
        for code, fi, adv, img in cells:
            h, w = img.shape
            if x + w + 1 > W:
                x = 0; y += rowh + 1; rowh = 0
            place[code] = (x, y, w, h, adv)
            x += w + 1; rowh = max(rowh, h)
        H = y + rowh + 1
        atlas = np.zeros((H, W, 4), np.uint8)
        for code, fi, adv, img in cells:
            px, py, w, h, _ = place[code]
            rgb = pal[img]
            # glifo en blanco-gris (el color se aplica en el juego)
            lum = rgb.max(axis=2)
            atlas[py:py + h, px:px + w, 0] = 255
            atlas[py:py + h, px:px + w, 1] = 255
            atlas[py:py + h, px:px + w, 2] = 255
            atlas[py:py + h, px:px + w, 3] = np.where(img > 0, np.clip(lum.astype(int) * 1.6, 0, 255), 0)
        Image.fromarray(atlas).save(os.path.join(out, name + '.png'))
        with open(os.path.join(out, name + '.json'), 'w') as f:
            json.dump({'lineHeight': line_h, 'glyphs': {str(k): v for k, v in place.items()}}, f)
        print(name, len(place), 'glifos, alto', line_h, 'atlas', W, H)

if __name__ == '__main__':
    main()
