"""Decodificador DCC / DC6 / COF de Diablo II (Python + numpy).

Basado en la especificación pública (Paul Siramy) y la implementación de
OpenDiablo2. Devuelve frames indexados (paleta de 256) con su origen.
"""
import struct
import numpy as np

CRAZY = [0, 1, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 26, 28, 30, 32]
PMASK = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4]


class BitReader:
    __slots__ = ('d', 'pos')

    def __init__(self, d, pos=0):
        self.d = d
        self.pos = pos  # en bits

    def get(self, n):
        if n == 0:
            return 0
        p = self.pos
        byte = p >> 3
        sh = p & 7
        nb = (sh + n + 7) >> 3
        chunk = int.from_bytes(self.d[byte:byte + nb], 'little')
        self.pos = p + n
        return (chunk >> sh) & ((1 << n) - 1)

    def sget(self, n):
        if n == 0:
            return 0
        v = self.get(n)
        if v & (1 << (n - 1)):
            v -= 1 << n
        return v

    def copy(self):
        return BitReader(self.d, self.pos)


class Frame:
    __slots__ = ('w', 'h', 'x', 'y', 'cells', 'hc', 'vc', 'pixels')


class Direction:
    pass


def _dcc_direction(data, offset, nframes):
    br = BitReader(data, offset * 8)
    d = Direction()
    br.get(32)  # outsize
    comp = br.get(2)
    v0b = CRAZY[br.get(4)]
    wb = CRAZY[br.get(4)]
    hb = CRAZY[br.get(4)]
    xb = CRAZY[br.get(4)]
    yb = CRAZY[br.get(4)]
    ob = CRAZY[br.get(4)]
    cb = CRAZY[br.get(4)]
    frames = []
    minx = miny = 1 << 30
    maxx = maxy = -(1 << 30)
    for _ in range(nframes):
        f = Frame()
        br.get(v0b)
        f.w = br.get(wb)
        f.h = br.get(hb)
        f.x = br.sget(xb)
        yoff = br.sget(yb)
        br.get(ob)
        br.get(cb)
        br.get(1)
        f.y = yoff - f.h + 1  # top
        frames.append(f)
        minx = min(minx, f.x)
        miny = min(miny, f.y)
        maxx = max(maxx, f.x + f.w)
        maxy = max(maxy, f.y + f.h)
    if ob:
        raise NotImplementedError('optional data')
    ecs = br.get(20) if comp & 2 else 0
    pms = br.get(20)
    ets = rps = 0
    if comp & 1:
        ets = br.get(20)
        rps = br.get(20)
    pal = []
    for i in range(256):
        if br.get(1):
            pal.append(i)
    ec = br.copy(); br.pos += ecs
    pm = br.copy(); br.pos += pms
    et = br.copy(); br.pos += ets
    rp = br.copy(); br.pos += rps
    pcd = br.copy()

    bx, by, bw, bh = minx, miny, maxx - minx, maxy - miny
    hcc = 1 + (bw - 1) // 4
    vcc = 1 + (bh - 1) // 4

    # celdas por frame
    for f in frames:
        w = 4 - ((f.x - bx) % 4)
        if f.w - w <= 1:
            f.hc = 1
        else:
            t = f.w - w - 1
            f.hc = 2 + t // 4
            if t % 4 == 0:
                f.hc -= 1
        h = 4 - ((f.y - by) % 4)
        if f.h - h <= 1:
            f.vc = 1
        else:
            t = f.h - h - 1
            f.vc = 2 + t // 4
            if t % 4 == 0:
                f.vc -= 1
        if f.hc == 1:
            cw = [f.w]
        else:
            cw = [w] + [4] * (f.hc - 2) + [f.w - w - 4 * (f.hc - 2)]
        if f.vc == 1:
            ch = [f.h]
        else:
            ch = [h] + [4] * (f.vc - 2) + [f.h - h - 4 * (f.vc - 2)]
        cells = []
        oy = f.y - by
        for yy in range(f.vc):
            ox = f.x - bx
            for xx in range(f.hc):
                cells.append((ox, oy, cw[xx], ch[yy]))
                ox += cw[xx]
            oy += ch[yy]
        f.cells = cells

    # buffer de píxeles
    pbuf = []  # [frame, cellidx, v0..v3]
    cellbuf = [None] * (hcc * vcc)
    for fi, f in enumerate(frames):
        ocx = (f.x - bx) // 4
        ocy = (f.y - by) // 4
        for cy in range(f.vc):
            for cx in range(f.hc):
                cur = ocx + cx + (cy + ocy) * hcc
                old = cellbuf[cur]
                if old is not None:
                    if ecs > 0 and ec.get(1):
                        continue
                    mask = pm.get(4)
                else:
                    mask = 0x0F
                stack = [0, 0, 0, 0]
                last = 0
                nbits = PMASK[mask]
                enc = et.get(1) if (nbits and ets > 0) else 0
                dec = 0
                for i in range(nbits):
                    if enc:
                        stack[i] = rp.get(8)
                    else:
                        stack[i] = last
                        disp = pcd.get(4)
                        stack[i] += disp
                        while disp == 15:
                            disp = pcd.get(4)
                            stack[i] += disp
                    if stack[i] == last:
                        stack[i] = 0
                        break
                    last = stack[i]
                    dec += 1
                cur_idx = dec - 1
                vals = [0, 0, 0, 0]
                for i in range(4):
                    if mask & (1 << i):
                        if cur_idx >= 0:
                            vals[i] = stack[cur_idx]
                            cur_idx -= 1
                    else:
                        vals[i] = old[2 + i]
                entry = [fi, cx + cy * f.hc] + vals
                pbuf.append(entry)
                cellbuf[cur] = entry
    for e in pbuf:
        for i in range(4):
            v = e[2 + i]
            e[2 + i] = pal[v] if v < len(pal) else 0

    # generar frames
    canvas = np.zeros((bh, bw), np.uint8)
    last_cell = [None] * (hcc * vcc)  # (w, h, x, y)
    pbi = 0
    out = []
    for fi, f in enumerate(frames):
        fpix = np.zeros((bh, bw), np.uint8)
        for ci, (ox, oy, cw, chh) in enumerate(f.cells):
            bidx = ox // 4 + (oy // 4) * hcc
            lc = last_cell[bidx]
            pbe = pbuf[pbi] if pbi < len(pbuf) else None
            if pbe is None or pbe[0] != fi or pbe[1] != ci:
                if lc is None or cw != lc[0] or chh != lc[1]:
                    canvas[oy:oy + chh, ox:ox + cw] = 0
                else:
                    canvas[oy:oy + chh, ox:ox + cw] = canvas[lc[3]:lc[3] + chh, lc[2]:lc[2] + cw].copy()
                    fpix[oy:oy + chh, ox:ox + cw] = canvas[oy:oy + chh, ox:ox + cw]
            else:
                v = pbe[2:6]
                if v[0] == v[1]:
                    canvas[oy:oy + chh, ox:ox + cw] = v[0]
                else:
                    bits = 2 if v[1] != v[2] else 1
                    blk = np.empty((chh, cw), np.uint8)
                    for yy in range(chh):
                        for xx in range(cw):
                            blk[yy, xx] = v[pcd.get(bits)]
                    canvas[oy:oy + chh, ox:ox + cw] = blk
                fpix[oy:oy + chh, ox:ox + cw] = canvas[oy:oy + chh, ox:ox + cw]
                pbi += 1
            last_cell[bidx] = (cw, chh, ox, oy)
        out.append(fpix)
    d.box = (bx, by, bw, bh)
    d.frames = out
    return d


def read_dcc(data):
    """-> lista de direcciones; cada una con .box=(x,y,w,h) y .frames=[ndarray]"""
    sig, ver, ndir, fpd = struct.unpack_from('<BBBI', data, 0)
    if sig != 0x74:
        raise ValueError('no DCC')
    offs = struct.unpack_from('<%dI' % ndir, data, 15)
    return [_dcc_direction(data, o, fpd) for o in offs]


def read_dc6(data):
    ver, flags, enc, term, ndir, fpd = struct.unpack_from('<6I', data, 0)
    n = ndir * fpd
    ptrs = struct.unpack_from('<%dI' % n, data, 24)
    dirs = []
    for di in range(ndir):
        frames = []
        for fi in range(fpd):
            p = ptrs[di * fpd + fi]
            flip, w, h, ox, oy, _, _, ln = struct.unpack_from('<IIIiiIII', data, p)
            raw = data[p + 32:p + 32 + ln]
            img = np.zeros((max(h, 1), max(w, 1)), np.uint8)
            x = 0
            y = h - 1 if not flip else 0
            dy = -1 if not flip else 1
            i = 0
            while i < len(raw) and 0 <= y < max(h, 1):
                b = raw[i]; i += 1
                if b == 0x80:
                    x = 0; y += dy
                elif b & 0x80:
                    x += b & 0x7F
                else:
                    img[y, x:x + b] = np.frombuffer(raw[i:i + b], np.uint8)[:max(0, min(b, w - x))]
                    i += b; x += b
            frames.append((img, ox, oy - h + 1))
        dirs.append(frames)
    return dirs


COMP = ['HD', 'TR', 'LG', 'RA', 'LA', 'RH', 'LH', 'SH',
        'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8']


def read_cof(data):
    nl, fpd, nd = data[0], data[1], data[2]
    speed = data[24]
    p = 28
    layers = []
    for _ in range(nl):
        t, shadow, sel, trans, eff = data[p:p + 5]
        wc = data[p + 5:p + 9].split(b'\0')[0].decode('latin-1')
        layers.append({'type': t, 'comp': COMP[t], 'shadow': shadow, 'trans': trans, 'effect': eff, 'wclass': wc})
        p += 9
    events = list(data[p:p + fpd]); p += fpd
    pri = []
    for d in range(nd):
        fr = []
        for f in range(fpd):
            fr.append(list(data[p:p + nl])); p += nl
        pri.append(fr)
    return {'layers': layers, 'frames': fpd, 'dirs': nd, 'speed': speed, 'events': events, 'priority': pri}
