"""0.8: piezas de los paneles de D2 (inventario y Mercader) para vestir la interfaz.

  python3 extract_panels.py <carpeta_mpq> <salida>

Salida (PNG): inv.png y shop.png (paneles completos 320x432), casillas vacías del equipo (slot_*.png),
pestañas del Mercader (tab_*.png), una casilla de la rejilla (cell.png) y textura de piedra (stone.png).
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from dcc import read_dc6  # noqa: E402
from compose import load_palette  # noqa: E402

P = 'data\\global\\ui\\PANEL\\'


def main(gdir, out):
    g = gdir.rstrip('/') + '/'
    os.makedirs(out, exist_ok=True)
    mp = MPQSet([p for p in [g + 'Patch_D2.mpq', g + 'd2exp.mpq', g + 'd2data.mpq'] if os.path.exists(p)])
    pal = load_palette(mp, 'ACT1')

    def rgba(img):
        o = np.zeros(img.shape + (4,), np.uint8)
        o[..., :3] = pal[img]
        o[..., 3] = np.where(img > 0, 255, 0)
        return o

    def panel(fn, first):
        fr = read_dc6(mp.read(P + fn))[0][first:first + 4]
        A = np.zeros((432, 320, 4), np.uint8)
        A[0:256, 0:256] = rgba(fr[0][0])
        A[0:256, 256:320] = rgba(fr[1][0])
        A[256:432, 0:256] = rgba(fr[2][0])
        A[256:432, 256:320] = rgba(fr[3][0])
        return A

    inv = panel('invchar6.dc6', 4)
    Image.fromarray(inv).save(os.path.join(out, 'inv.png'))
    Image.fromarray(panel('buysell.DC6', 0)).save(os.path.join(out, 'shop.png'))
    for name, fn in [('armor', 'inv_armor.DC6'), ('weapon', 'inv_weapons.DC6'), ('helm', 'inv_helm_glove.DC6'),
                     ('boots', 'inv_boots.DC6'), ('belt', 'inv_belt.DC6'), ('ring', 'inv_ring_amulet.DC6')]:
        img = read_dc6(mp.read(P + fn))[0][0][0]
        Image.fromarray(rgba(img)).save(os.path.join(out, 'slot_%s.png' % name))
    for i, f in enumerate(read_dc6(mp.read(P + 'buyselltabs.DC6'))[0]):
        Image.fromarray(rgba(f[0])).save(os.path.join(out, 'tab_%d.png' % i))
    # una casilla de la rejilla de la mochila (10x4 de 29 px que empieza en 16,255 del panel)
    Image.fromarray(inv[255:255 + 29, 16:16 + 29]).save(os.path.join(out, 'cell.png'))
    Image.fromarray(inv[388:420, 120:300]).save(os.path.join(out, 'stone.png'))
    # 0.99.12: panel del Cubo Horádrico (rejilla 3x4 y botón de transmutar en su sitio) y del alijo
    cube = panel('supertransmogrifier.DC6', 0)
    Image.fromarray(cube).save(os.path.join(out, 'cube.png'))
    Image.fromarray(cube[96:304, 56:264]).save(os.path.join(out, 'cube_crop.png'))  # rejilla en (61,42), botón en (89,164)
    Image.fromarray(panel('TradeStash.DC6', 0)).save(os.path.join(out, 'stash.png'))
    print('ok')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
