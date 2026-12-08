"""Empaqueta los frames escalados en atlas WebP + un JSON por entidad.

Uso: python3 pack.py <stage2x> <salida_assets> [calidad=88]

JSON por entidad:
{ id, name, scale, anims: { mode: { fps, event, dirs, n, sheets: [archivo...],
   frames: [[ [sheet, x, y, w, h, ox, oy] | null, ... ] por dirección ] } } }
ox/oy = desplazamiento de la esquina superior izquierda respecto a los pies,
en píxeles del atlas.
"""
import json
import os
import sys

from PIL import Image

MAXW = 4096
MAXH = 4096


def pack_mode(src_dir, meta_anim, scale, out_dir, base, quality):
    trims = json.load(open(os.path.join(src_dir, 'trims.json')))
    nd, n = meta_anim['dirs'], meta_anim['n']
    items = []
    for di in range(nd):
        for fi in range(n):
            key = '%02d_%02d.png' % (di, fi)
            t = trims.get(key)
            if t is None:
                continue
            im = Image.open(os.path.join(src_dir, key)).convert('RGBA')
            items.append((di, fi, t, im))
    # empaquetado por estantes, ordenado por altura
    items.sort(key=lambda it: -it[3].size[1])
    sheets = []
    placed = {}
    cur = None
    x = y = shelf = 0
    for it in items:
        w, h = it[3].size
        if cur is None or x + w > MAXW:
            x = 0
            y += shelf
            shelf = 0
        if cur is None or y + h > MAXH:
            cur = []
            sheets.append(cur)
            x = y = shelf = 0
        cur.append((x, y, it))
        placed[(it[0], it[1])] = (len(sheets) - 1, x, y, w, h, it[2])
        x += w + 1
        shelf = max(shelf, h + 1)
    names = []
    for si, sh in enumerate(sheets):
        W = max(px + it[3].size[0] for px, py, it in sh)
        H = max(py + it[3].size[1] for px, py, it in sh)
        img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        for px, py, it in sh:
            img.paste(it[3], (px, py))
        name = '%s_%d.webp' % (base, si)
        img.save(os.path.join(out_dir, name), 'WEBP', quality=quality, method=6, alpha_quality=90)
        names.append(name)
    ax, ay = meta_anim['ax'], meta_anim['ay']
    frames = []
    for di in range(nd):
        row = []
        for fi in range(n):
            p = placed.get((di, fi))
            if p is None:
                row.append(None)
                continue
            si, px, py, w, h, t = p
            row.append([si, px, py, w, h, (t[0] - ax) * scale, (t[1] - ay) * scale])
        frames.append(row)
    return {'fps': meta_anim['fps'], 'event': meta_anim['event'], 'dirs': nd, 'n': n,
            'sheets': names, 'frames': frames}


def main():
    src, dst = sys.argv[1], sys.argv[2]
    quality = int(sys.argv[3]) if len(sys.argv) > 3 else 88
    index = {}
    kinds = sys.argv[4].split(',') if len(sys.argv) > 4 else ['chars', 'monsters']
    for kind in kinds:
        kd = os.path.join(src, kind)
        if not os.path.isdir(kd):
            continue
        for tok in sorted(os.listdir(kd)):
            ed = os.path.join(kd, tok)
            meta = json.load(open(os.path.join(ed, 'meta.json')))
            scale = meta.get('scale', 1)
            od = os.path.join(dst, kind, tok)
            os.makedirs(od, exist_ok=True)
            out = {'id': tok, 'name': meta['name'], 'scale': scale, 'anims': {}}
            if meta.get('blend'):
                out['blend'] = meta['blend']
            for mode, ma in meta['anims'].items():
                md = os.path.join(ed, mode)
                if not os.path.exists(os.path.join(md, 'trims.json')):
                    print('sin escalar todavía:', kind, tok, mode)
                    continue
                out['anims'][mode] = pack_mode(md, ma, scale, od, mode, quality)
            with open(os.path.join(od, 'sprite.json'), 'w') as f:
                json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
            index.setdefault(kind, []).append(tok)
            print('empaquetado', kind, tok, list(out['anims']))
    ip = os.path.join(dst, 'index.json')
    old = json.load(open(ip)) if os.path.exists(ip) else {}
    for k, v in index.items():
        old[k] = sorted(set(old.get(k, [])) | set(v))
    with open(ip, 'w') as f:
        json.dump(old, f)


if __name__ == '__main__':
    main()
