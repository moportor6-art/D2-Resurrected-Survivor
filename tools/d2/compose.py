"""Compone personajes/monstruos de D2 (COF + capas DCC) en spritesheets RGBA.

Salida por animación: PNG (filas = direcciones en sentido horario desde Sur,
columnas = frames) + metadatos (tamaño de frame, ancla en los pies, fps,
frame de impacto).
"""
import struct
import numpy as np
from dcc import read_dcc, read_dc6, read_cof, COMP, Direction

# Orden de direcciones D2 -> sentido horario empezando en Sur (abajo en pantalla)
ORDER16 = [4, 8, 0, 9, 5, 10, 1, 11, 6, 12, 2, 13, 7, 14, 3, 15]
ORDER8 = [4, 0, 5, 1, 6, 2, 7, 3]
ORDER4 = [0, 1, 2, 3]


def load_palette(mpqs, act='ACT1'):
    p = np.frombuffer(mpqs.read('data\\global\\palette\\%s\\pal.dat' % act), np.uint8).reshape(256, 3)[:, ::-1].copy()
    return p


def load_animdata(mpqs):
    d = mpqs.read('data\\global\\animdata.d2')
    res = {}
    p = 0
    while p < len(d):
        n = struct.unpack_from('<I', d, p)[0]
        p += 4
        for _ in range(n):
            name = d[p:p + 8].split(b'\0')[0].decode('latin-1').lower()
            fpd, spd = struct.unpack_from('<II', d, p + 8)
            fdata = list(d[p + 16:p + 160])
            res[name] = (fpd, spd, fdata)
            p += 160
    return res


class Composer:
    def __init__(self, mpqs, palette, animdata, root='chars'):
        self.m = mpqs
        self.pal = palette
        self.anim = animdata
        self.root = root
        self._cache = {}

    def _dcc(self, tok, comp, armor, mode, wclass):
        name = 'data\\global\\%s\\%s\\%s\\%s%s%s%s%s.dcc' % (self.root, tok, comp, tok, comp, armor, mode, wclass)
        if name in self._cache:
            return self._cache[name]
        raw = self.m.read(name)
        res = read_dcc(raw) if raw else None
        if res is None:
            # 0.83: algunas piezas vienen en DC6 (Mefisto); se pasan al mismo formato que DCC
            raw = self.m.read(name[:-4] + '.dc6')
            res = _dc6_dirs(read_dc6(raw)) if raw else None
        self._cache[name] = res
        return res

    def render(self, tok, mode, wclass, gear, skip=()):
        """gear: dict comp->armor code (p.ej. {'HD':'lit','TR':'med','RH':'axe'}).
        Devuelve dict con frames RGBA [dir][frame], ancla, fps, evento."""
        cofname = '%s%s%s' % (tok, mode, wclass)
        raw = self.m.read('data\\global\\%s\\%s\\cof\\%s.cof' % (self.root, tok, cofname))
        if raw is None:
            return None
        cof = read_cof(raw)
        nd, fpd = cof['dirs'], cof['frames']
        layers = {}
        for L in cof['layers']:
            c = L['comp']
            if c in skip:
                continue
            armor = gear.get(c)
            if not armor:
                continue
            dirs = self._dcc(tok, c, armor, mode, L['wclass'])
            if dirs is None:
                continue
            layers[L['type']] = (L, dirs)
        if not layers:
            return None
        # caja común
        minx = miny = 1 << 30
        maxx = maxy = -(1 << 30)
        for L, dirs in layers.values():
            for d in dirs:
                x, y, w, h = d.box
                minx = min(minx, x); miny = min(miny, y)
                maxx = max(maxx, x + w); maxy = max(maxy, y + h)
        W, H = maxx - minx, maxy - miny
        order = ORDER16 if nd == 16 else ORDER8 if nd == 8 else list(range(nd))
        out = []
        for d2dir in order:
            row = []
            for fi in range(fpd):
                img = np.zeros((H, W, 4), np.float32)
                for t in cof['priority'][d2dir][fi]:
                    if t not in layers:
                        continue
                    L, dirs = layers[t]
                    if d2dir >= len(dirs):
                        continue
                    d = dirs[d2dir]
                    if fi >= len(d.frames):
                        continue
                    fr = d.frames[fi]
                    x, y, w, h = d.box
                    ox, oy = x - minx, y - miny
                    mask = fr > 0
                    rgb = self.pal[fr].astype(np.float32)
                    a = mask.astype(np.float32)
                    if L['trans'] and mode == 'dt' and fi >= fpd - 2:
                        continue  # el cadáver se queda sin el espíritu/brillo (en D2 ya se ha ido)
                    if L['trans']:
                        eff = L['effect']
                        # 0..2 = 25/50/75% opacidad; 3/4/5 luz/aditivo: en D2 se SUMAN al fondo, así que el
                        # negro no se ve y lo claro brilla. Aproximación sin mezcla aditiva: opacidad = brillo
                        # (antes 60 % fijo: el espíritu de las pícaras y los espectros salían como manchas oscuras)
                        if eff in (0, 1, 2):
                            a = a * {0: 0.25, 1: 0.5, 2: 0.75}[eff]
                        else:
                            lum = rgb.max(axis=2) / 255.0
                            a = a * np.clip(lum * 1.6, 0, 0.85)
                            rgb = np.clip(rgb / np.maximum(lum[..., None], 0.2) * 0.9, 0, 255)
                    sub = img[oy:oy + h, ox:ox + w]
                    aa = a[..., None]
                    sub[..., :3] = rgb * aa + sub[..., :3] * (1 - aa)
                    sub[..., 3:] = aa + sub[..., 3:] * (1 - aa)
                row.append(_to8(img))
            out.append(row)
        ad = self.anim.get(cofname.lower())
        fps = 25.0 * (ad[1] / 256.0) if ad else 12.0
        event = None
        if ad:
            for i, v in enumerate(ad[2][:fpd]):
                if v:
                    event = i
                    break
        return {'frames': out, 'w': W, 'h': H, 'ax': -minx, 'ay': -miny,
                'fps': round(fps, 2), 'event': event, 'dirs': nd, 'n': fpd}


def _dc6_dirs(dirs):
    """Direcciones DC6 [(img, x, top)] → Direction con caja común y cuadros del tamaño de la caja."""
    out = []
    for frames in dirs:
        x0 = min(x for _, x, _ in frames)
        y0 = min(t for _, _, t in frames)
        x1 = max(x + im.shape[1] for im, x, _ in frames)
        y1 = max(t + im.shape[0] for im, _, t in frames)
        d = Direction()
        d.box = (x0, y0, x1 - x0, y1 - y0)
        d.frames = []
        for im, x, t in frames:
            f = np.zeros((y1 - y0, x1 - x0), np.uint8)
            f[t - y0:t - y0 + im.shape[0], x - x0:x - x0 + im.shape[1]] = im
            d.frames.append(f)
        out.append(d)
    return out


def _to8(img):
    o = np.empty(img.shape, np.uint8)
    o[..., :3] = np.clip(img[..., :3], 0, 255)
    o[..., 3] = np.clip(img[..., 3] * 255, 0, 255)
    return o
