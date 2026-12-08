"""Hoja de personaje de D2 (invchar6.dc6, fotogramas 0-3) y botón + (level.dc6) -> PNG.
Uso: python3 extract_charscreen.py <carpeta_mpq> <salida>"""
import os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet
from dcc import read_dc6
from compose import load_palette

G = sys.argv[1].rstrip('/') + '/'
out = sys.argv[2]
os.makedirs(out, exist_ok=True)
s = MPQSet([p for p in [G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'] if os.path.exists(p)])
pal = load_palette(s, 'ACT1')
fr = read_dc6(s.read('data\\global\\ui\\panel\\invchar6.dc6'))[0]
A = np.zeros((432, 320, 3), np.uint8)
A[0:256, 0:256] = pal[fr[0][0]]
A[0:256, 256:320] = pal[fr[1][0]]
A[256:432, 0:256] = pal[fr[2][0]]
A[256:432, 256:320] = pal[fr[3][0]]
Image.fromarray(A).save(os.path.join(out, 'charscreen.png'))
lv = read_dc6(s.read('data\\global\\ui\\panel\\level.dc6'))[0]
row = np.zeros((30, 30 * len(lv), 4), np.uint8)
for i, f in enumerate(lv):
    img = f[0]
    h, w = img.shape
    row[:h, i * 30:i * 30 + w, :3] = pal[img]
    row[:h, i * 30:i * 30 + w, 3] = np.where(img > 0, 255, 0)
Image.fromarray(row).save(os.path.join(out, 'plusbtn.png'))
print('ok', len(lv))
