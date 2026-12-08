"""Lectura de tablas .txt de D2 y de las tablas de texto .tbl (idioma)."""
import struct

def read_txt(raw):
    lines = raw.decode('latin-1').replace('\r', '').split('\n')
    hdr = lines[0].split('\t')
    rows = []
    for l in lines[1:]:
        if not l.strip():
            continue
        c = l.split('\t')
        rows.append({h: (c[i] if i < len(c) else '') for i, h in enumerate(hdr)})
    return rows

def read_tbl(raw):
    crc, n, hsize = struct.unpack_from('<HHI', raw, 0)
    p = 2 + 2 + 4 + 1 + 4 + 4 + 4  # 21
    p += n * 2
    out = {}
    for i in range(hsize):
        used, idx, hv, ko, so, sl = struct.unpack_from('<BHIIIH', raw, p + i * 17)
        if not used:
            continue
        k = raw[ko:raw.index(b'\0', ko)].decode('utf-8', 'replace')
        v = raw[so:so + sl].split(b'\0')[0].decode('utf-8', 'replace')
        out[k] = v
    return out
