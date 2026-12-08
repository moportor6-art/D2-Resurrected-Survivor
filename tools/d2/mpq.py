"""Lector mínimo de MPQ (formato v1, Diablo II) en Python puro.

Soporta: tablas hash/bloque cifradas, archivos cifrados (con FIX_KEY),
sectores, PKWARE DCL implode y zlib. Suficiente para DCC/DC6/COF/DAT.
"""
import struct
import zlib

_CRYPT = [0] * 0x500


def _init_crypt():
    seed = 0x00100001
    for i in range(256):
        idx = i
        for _ in range(5):
            seed = (seed * 125 + 3) % 0x2AAAAB
            t1 = (seed & 0xFFFF) << 16
            seed = (seed * 125 + 3) % 0x2AAAAB
            t2 = seed & 0xFFFF
            _CRYPT[idx] = t1 | t2
            idx += 256


_init_crypt()
M = 0xFFFFFFFF


def mpq_hash(s, htype):
    s1, s2 = 0x7FED7FED, 0xEEEEEEEE
    for ch in s.upper().encode('latin-1'):
        s1 = (_CRYPT[(htype << 8) + ch] ^ ((s1 + s2) & M)) & M
        s2 = (ch + s1 + s2 + (s2 << 5) + 3) & M
    return s1


def decrypt(data, key):
    n = len(data) // 4
    words = list(struct.unpack('<%dI' % n, data[:n * 4]))
    seed = 0xEEEEEEEE
    for i in range(n):
        seed = (seed + _CRYPT[0x400 + (key & 0xFF)]) & M
        ch = (words[i] ^ ((key + seed) & M)) & M
        key = ((((~key) << 0x15) + 0x11111111) & M) | (key >> 0x0B)
        seed = (ch + seed + (seed << 5) + 3) & M
        words[i] = ch
    return struct.pack('<%dI' % n, *words) + data[n * 4:]


# ---------------- PKWARE DCL explode (port de blast.c de Mark Adler) -------------
_LITLEN = [11, 124, 8, 7, 28, 7, 188, 13, 76, 4, 10, 8, 12, 10, 12, 10, 8, 23, 8,
           9, 7, 6, 7, 8, 7, 6, 55, 8, 23, 24, 12, 11, 7, 9, 11, 12, 6, 7, 22, 5,
           7, 24, 6, 11, 9, 6, 7, 22, 7, 11, 38, 7, 9, 8, 25, 11, 8, 11, 9, 12,
           8, 12, 5, 38, 5, 38, 5, 11, 7, 5, 6, 21, 6, 10, 53, 8, 7, 24, 10, 27,
           44, 253, 253, 253, 252, 252, 252, 13, 12, 45, 12, 45, 12, 61, 12, 45,
           44, 173]
_LENLEN = [2, 35, 36, 53, 38, 23]
_DISTLEN = [2, 20, 53, 230, 247, 151, 248]
_BASE = [3, 2, 4, 5, 6, 7, 8, 9, 10, 12, 16, 24, 40, 72, 136, 264]
_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8]


def _construct(rep):
    lengths = []
    for b in rep:
        left = (b >> 4) + 1
        ln = b & 15
        lengths.extend([ln] * left)
    # tabla de decodificación: (len, code) -> symbol, con códigos canónicos
    count = [0] * 14
    for ln in lengths:
        count[ln] += 1
    offs = [0] * 14
    for i in range(1, 13):
        offs[i + 1] = offs[i] + count[i]
    symbols = [0] * len(lengths)
    for sym, ln in enumerate(lengths):
        if ln:
            symbols[offs[ln]] = sym
            offs[ln] += 1
    return count, symbols


_LIT = _construct(_LITLEN)
_LEN = _construct(_LENLEN)
_DIST = _construct(_DISTLEN)


class _Bits:
    __slots__ = ('d', 'p', 'buf', 'cnt')

    def __init__(self, d):
        self.d = d
        self.p = 0
        self.buf = 0
        self.cnt = 0

    def bits(self, need):
        while self.cnt < need:
            self.buf |= self.d[self.p] << self.cnt
            self.p += 1
            self.cnt += 8
        v = self.buf & ((1 << need) - 1)
        self.buf >>= need
        self.cnt -= need
        return v

    def decode(self, table):
        count, symbols = table
        code = first = index = 0
        for ln in range(1, 14):
            code |= self.bits(1) ^ 1
            c = count[ln]
            if code < first + c:
                return symbols[index + (code - first)]
            index += c
            first += c
            first <<= 1
            code <<= 1
        raise ValueError('explode: código inválido')


def explode(data):
    s = _Bits(data)
    lit = s.bits(8)
    dic = s.bits(8)
    if lit > 1 or dic < 4 or dic > 6:
        raise ValueError('explode: cabecera inválida')
    out = bytearray()
    while True:
        if s.bits(1):
            sym = s.decode(_LEN)
            ln = _BASE[sym] + s.bits(_EXTRA[sym])
            if ln == 519:
                break
            sh = 2 if ln == 2 else dic
            dist = (s.decode(_DIST) << sh) + s.bits(sh) + 1
            start = len(out) - dist
            if dist >= ln:
                out += out[start:start + ln]
            else:
                for i in range(ln):
                    out.append(out[start + i])
        else:
            out.append(s.decode(_LIT) if lit else s.bits(8))
    return bytes(out)


# ------------------------------------------------------------------------------
F_IMPLODE = 0x100
F_COMPRESS = 0x200
F_ENCRYPTED = 0x10000
F_FIX_KEY = 0x20000
F_SINGLE = 0x1000000
F_EXISTS = 0x80000000


class MPQ:
    def __init__(self, path):
        self.path = path
        self.f = open(path, 'rb')
        hdr = self.f.read(32)
        if hdr[:4] != b'MPQ\x1a':
            raise ValueError('no es MPQ: ' + path)
        (_, hsize, asize, ver, shift, hto, bto, hcount, bcount) = struct.unpack('<4sIIHHIIII', hdr)
        self.sector = 512 << shift
        self.f.seek(hto)
        ht = decrypt(self.f.read(hcount * 16), mpq_hash('(hash table)', 3))
        self.f.seek(bto)
        bt = decrypt(self.f.read(bcount * 16), mpq_hash('(block table)', 3))
        self.hashes = {}
        for i in range(hcount):
            a, b, loc, plat, blk = struct.unpack_from('<IIHHI', ht, i * 16)
            if blk < 0xFFFFFFFE:
                self.hashes.setdefault((a, b), blk)
        self.blocks = [struct.unpack_from('<IIII', bt, i * 16) for i in range(bcount)]

    def _find(self, name):
        key = (mpq_hash(name, 1), mpq_hash(name, 2))
        return self.hashes.get(key)

    def has(self, name):
        blk = self._find(name)
        return blk is not None and (self.blocks[blk][3] & F_EXISTS)

    def read(self, name):
        blk = self._find(name)
        if blk is None:
            return None
        pos, csize, fsize, flags = self.blocks[blk]
        if not flags & F_EXISTS:
            return None
        self.f.seek(pos)
        raw = self.f.read(csize)
        key = 0
        if flags & F_ENCRYPTED:
            base = name.replace('/', '\\').split('\\')[-1]
            key = mpq_hash(base, 3)
            if flags & F_FIX_KEY:
                key = ((key + pos) ^ fsize) & M
        compressed = flags & (F_IMPLODE | F_COMPRESS)
        if flags & F_SINGLE:
            if flags & F_ENCRYPTED:
                raw = decrypt(raw, key)
            if compressed and csize < fsize:
                return self._decomp(raw, flags, fsize)
            return raw[:fsize]
        nsec = (fsize + self.sector - 1) // self.sector
        if not compressed:
            out = bytearray()
            for i in range(nsec):
                chunk = raw[i * self.sector:(i + 1) * self.sector]
                if flags & F_ENCRYPTED:
                    chunk = decrypt(chunk, (key + i) & M)
                out += chunk
            return bytes(out[:fsize])
        tbl = raw[:(nsec + 1) * 4]
        if flags & F_ENCRYPTED:
            tbl = decrypt(tbl, (key - 1) & M)
        offs = struct.unpack('<%dI' % (nsec + 1), tbl)
        out = bytearray()
        for i in range(nsec):
            chunk = raw[offs[i]:offs[i + 1]]
            if flags & F_ENCRYPTED:
                chunk = decrypt(chunk, (key + i) & M)
            expect = min(self.sector, fsize - i * self.sector)
            if len(chunk) < expect:
                chunk = self._decomp(chunk, flags, expect)
            out += chunk
        return bytes(out[:fsize])

    @staticmethod
    def _decomp(chunk, flags, expect):
        if flags & F_IMPLODE:
            return explode(chunk)
        mask = chunk[0]
        data = chunk[1:]
        if mask == 0x08:
            return explode(data)
        if mask == 0x02:
            return zlib.decompress(data)
        raise NotImplementedError('compresión 0x%02x no soportada' % mask)


class MPQSet:
    """Varios MPQ con prioridad (el primero gana, como el parche)."""

    def __init__(self, paths):
        self.mpqs = [MPQ(p) for p in paths]

    def read(self, name):
        for m in self.mpqs:
            if m.has(name):
                d = m.read(name)
                if d is not None:
                    return d
        return None

    def has(self, name):
        return any(m.has(name) for m in self.mpqs)
