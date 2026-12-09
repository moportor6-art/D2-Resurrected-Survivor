"""Lector de DS1 (mapas prefabricados de Diablo II): capas de suelo, paredes, sombras y objetos.

Formato según la documentación de Paul Siramy (ds1edit). Cada celda de capa ocupa 4 bytes:
prop1, prop2 (= sub), prop3, prop4; main = (prop3 >> 4) | ((prop4 & 3) << 4); prop4 & 0x80 = oculta.
"""
import struct

# versiones antiguas (< 7) guardan la orientación con otra numeración
DIR_LOOKUP = [0x00, 0x01, 0x02, 0x01, 0x02, 0x03, 0x03, 0x05, 0x05, 0x06, 0x06, 0x07, 0x07, 0x08, 0x09, 0x0A,
              0x0B, 0x0C, 0x0D, 0x0E, 0x0F, 0x10, 0x11, 0x12, 0x14]


def _cell(v):
    p1, p2, p3, p4 = v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, (v >> 24) & 0xFF
    return dict(prop1=p1, sub=p2, main=(p3 >> 4) | ((p4 & 3) << 4), hidden=bool(p4 & 0x80), empty=(v == 0))


def parse(data):
    o = 0

    def i32():
        nonlocal o
        v = struct.unpack_from('<i', data, o)[0]
        o += 4
        return v

    ver = i32()
    w = i32() + 1
    h = i32() + 1
    act = min(5, i32() + 1) if ver >= 8 else 1
    tag_type = i32() if ver >= 10 else 0
    files = []
    if ver >= 3:
        for _ in range(i32()):
            e = data.index(b'\0', o)
            files.append(data[o:e].decode('latin-1'))
            o = e + 1
    if 9 <= ver <= 13:
        o += 8
    if ver >= 4:
        nwall = i32()
        nfloor = i32() if ver >= 16 else 1
    else:
        nwall, nfloor = 1, 1

    def layer():
        nonlocal o
        vals = struct.unpack_from('<%dI' % (w * h), data, o)
        o += 4 * w * h
        return vals

    walls, orients, floors = [], [], []
    if ver >= 4:
        for _ in range(nwall):
            walls.append(layer())
            orients.append(layer())
        for _ in range(nfloor):
            floors.append(layer())
        shadow = layer()
        if tag_type in (1, 2):
            layer()
    else:  # formato antiguo: pared, suelo, orientación, etiqueta, sombra
        walls.append(layer())
        floors.append(layer())
        orients.append(layer())
        layer()
        shadow = layer()
    objects = []
    if ver >= 2:
        for _ in range(i32()):
            t, oid, x, y = i32(), i32(), i32(), i32()
            fl = i32() if ver > 5 else 0
            objects.append(dict(type=t, id=oid, x=x, y=y, flags=fl))

    def grid(vals):
        return [[_cell(vals[y * w + x]) for x in range(w)] for y in range(h)]

    wl = []
    for L, OL in zip(walls, orients):
        g = grid(L)
        for y in range(h):
            for x in range(w):
                ov = OL[y * w + x] & 0xFF
                g[y][x]['orient'] = DIR_LOOKUP[ov] if ver < 7 and ov < len(DIR_LOOKUP) else ov
        wl.append(g)
    return dict(ver=ver, w=w, h=h, act=act, files=files, walls=wl, floors=[grid(f) for f in floors],
                shadow=grid(shadow), objects=objects)
