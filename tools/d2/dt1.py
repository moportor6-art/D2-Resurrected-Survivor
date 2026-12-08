"""Decodificador de DT1 (losetas de Diablo II): suelo isométrico y paredes/objetos."""
import struct
import numpy as np

XJUMP = [14, 12, 10, 8, 6, 4, 2, 0, 2, 4, 6, 8, 10, 12, 14]
NBPIX = [4, 8, 12, 16, 20, 24, 28, 32, 28, 24, 20, 16, 12, 8, 4]


def parse(data):
    v1, v2 = struct.unpack_from('<ii', data, 0)
    n, ptr = struct.unpack_from('<ii', data, 268)
    tiles = []
    for i in range(n):
        o = ptr + i * 96
        direction, roof, snd, anim, height, width = struct.unpack_from('<ihBBii', data, o)
        orient, main, sub, rarity = struct.unpack_from('<iiii', data, o + 20)
        flags = data[o + 40:o + 65]
        bptr, blen, nblocks = struct.unpack_from('<iii', data, o + 72)
        blocks = []
        for b in range(nblocks):
            bo = bptr + b * 20
            x, y = struct.unpack_from('<hh', data, bo)
            gx, gy = data[bo + 6], data[bo + 7]
            fmt, length = struct.unpack_from('<hi', data, bo + 8)
            foff = struct.unpack_from('<i', data, bo + 16)[0]
            blocks.append((x, y, gx, gy, fmt, length, bptr + foff))
        tiles.append(dict(dir=direction, roof=roof, anim=anim, h=height, w=width, orient=orient,
                          main=main, sub=sub, rarity=rarity, flags=flags, blocks=blocks))
    return tiles


def _iso(data, off, length, img, mask, x0, y0):
    p = off
    for row in range(15):
        y = y0 + row
        xs = x0 + XJUMP[row]
        n = NBPIX[row]
        if 0 <= y < img.shape[0]:
            for k in range(n):
                x = xs + k
                if 0 <= x < img.shape[1]:
                    img[y, x] = data[p + k]
                    mask[y, x] = 1
        p += n


def _rle(data, off, length, img, mask, x0, y0):
    p = off
    end = off + length
    x, y = 0, 0
    while p < end:
        b1, b2 = data[p], data[p + 1]
        p += 2
        if b1 == 0 and b2 == 0:
            x = 0
            y += 1
            continue
        x += b1
        for k in range(b2):
            yy, xx = y0 + y, x0 + x + k
            if 0 <= yy < img.shape[0] and 0 <= xx < img.shape[1]:
                img[yy, xx] = data[p + k]
                mask[yy, xx] = 1
        p += b2
        x += b2


def render(data, t, pal):
    """Devuelve (RGBA, oy) para una loseta. oy = desplazamiento del borde superior respecto al origen."""
    if not t['blocks']:
        return None, 0
    if t['orient'] in (0, 15):  # suelo / techo: 160x80
        ys = [b[1] for b in t['blocks']]
        miny = min(ys)
        h = max(ys) - miny + 32
        w = 160
    else:
        ys = [b[1] for b in t['blocks']]
        miny = min(ys)
        h = max(ys) - miny + 32
        w = 160
    img = np.zeros((h, w), np.uint8)
    mask = np.zeros((h, w), np.uint8)
    for (x, y, gx, gy, fmt, length, off) in t['blocks']:
        if fmt == 1:
            _iso(data, off, length, img, mask, x, y - miny)
        else:
            _rle(data, off, length, img, mask, x, y - miny)
    rgb = pal[img]
    a = (mask * 255).astype(np.uint8)
    a[img == 0] = 0
    return np.dstack([rgb, a]), miny
