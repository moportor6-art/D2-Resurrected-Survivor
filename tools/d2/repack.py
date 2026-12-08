"""Reempaqueta sprites en hojas pequeñas (máx. 2048 px) para que el móvil vaya fluido.

  sd: sprites ORIGINALES de D2 (escala 1). Usa los frames originales sin escalar
      cuando existen (stage de extracción); si no, reduce a la mitad los x2
      (que en esos casos salieron de un Lanczos del original).
  hd: los sprites mejorados con IA (escala 2), solo partidos en hojas pequeñas.

Uso: python3 repack.py <assets/d2> <salida> sd|hd [stage_original ...]
"""
import json
import os
import sys

from PIL import Image

MAXW = MAXH = 2048
KINDS = ['chars', 'monsters', 'missiles']


def bbox(im):
    return im.getchannel('A').getbbox()


def frames_from_atlas(d, sp, factor):
    """Devuelve {mode: {meta, frames[di][fi] = (img, ox, oy) | None}} desde un sprite.json."""
    out = {}
    for mode, a in sp['anims'].items():
        sheets = [Image.open(os.path.join(d, s)).convert('RGBA') for s in a['sheets']]
        rows = []
        for row in a['frames']:
            r = []
            for f in row:
                if f is None:
                    r.append(None)
                    continue
                si, x, y, w, h, ox, oy = f
                im = sheets[si].crop((x, y, x + w, y + h))
                if factor != 1:
                    nw, nh = max(1, round(w * factor)), max(1, round(h * factor))
                    im = im.resize((nw, nh), Image.LANCZOS)
                    ox, oy = round(ox * factor), round(oy * factor)
                r.append((im, ox, oy))
            rows.append(r)
        out[mode] = ({k: a[k] for k in ('fps', 'event', 'dirs', 'n')}, rows)
    return out


def frames_from_stage(ed, meta):
    out = {}
    for mode, ma in meta['anims'].items():
        md = os.path.join(ed, mode)
        if not os.path.isdir(md):
            continue
        rows = []
        for di in range(ma['dirs']):
            r = []
            for fi in range(ma['n']):
                p = os.path.join(md, '%02d_%02d.png' % (di, fi))
                if not os.path.exists(p):
                    r.append(None)
                    continue
                im = Image.open(p).convert('RGBA')
                bb = bbox(im)
                if bb is None:
                    r.append(None)
                    continue
                r.append((im.crop(bb), bb[0] - ma['ax'], bb[1] - ma['ay']))
            rows.append(r)
        out[mode] = ({'fps': ma['fps'], 'event': ma['event'], 'dirs': ma['dirs'], 'n': ma['n']}, rows)
    return out


def pack(mode, info, rows, od, quality):
    items = []
    for di, r in enumerate(rows):
        for fi, f in enumerate(r):
            if f is not None:
                items.append((di, fi, f))
    items.sort(key=lambda it: -it[2][0].size[1])
    sheets, placed = [], {}
    cur = None
    x = y = shelf = 0
    for di, fi, f in items:
        w, h = f[0].size
        if cur is None or x + w > MAXW:
            x, y, shelf = 0, y + shelf, 0
        if cur is None or y + h > MAXH:
            cur = []
            sheets.append(cur)
            x = y = shelf = 0
        cur.append((x, y, f[0]))
        placed[(di, fi)] = [len(sheets) - 1, x, y, w, h, f[1], f[2]]
        x += w + 1
        shelf = max(shelf, h + 1)
    names = []
    for si, sh in enumerate(sheets):
        W = max(px + im.size[0] for px, py, im in sh)
        H = max(py + im.size[1] for px, py, im in sh)
        img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        for px, py, im in sh:
            img.paste(im, (px, py))
        name = '%s_%d.webp' % (mode, si)
        img.save(os.path.join(od, name), 'WEBP', quality=quality, method=6, alpha_quality=90)
        names.append(name)
    frames = [[placed.get((di, fi)) for fi in range(len(r))] for di, r in enumerate(rows)]
    return dict(info, sheets=names, frames=frames)


def main():
    src, dst, kind_out = sys.argv[1], sys.argv[2], sys.argv[3]
    stages = sys.argv[4:]
    quality = 90 if kind_out == 'sd' else 88
    index = {}
    for kind in KINDS:
        kd = os.path.join(src, kind)
        if not os.path.isdir(kd):
            continue
        for tok in sorted(os.listdir(kd)):
            d = os.path.join(kd, tok)
            spf = os.path.join(d, 'sprite.json')
            if not os.path.exists(spf):
                continue
            sp = json.load(open(spf))
            od = os.path.join(dst, kind, tok)
            os.makedirs(od, exist_ok=True)
            data = None
            origin = 'atlas'
            if kind_out == 'sd':
                for st in stages:
                    ed = os.path.join(st, kind, tok)
                    if os.path.exists(os.path.join(ed, 'meta.json')):
                        data = frames_from_stage(ed, json.load(open(os.path.join(ed, 'meta.json'))))
                        origin = 'original'
                        break
                if data is None:
                    data = frames_from_atlas(d, sp, 1 / (sp.get('scale') or 2))
                scale = 1
            else:
                data = frames_from_atlas(d, sp, 1)
                scale = sp.get('scale') or 2
            out = {'id': tok, 'name': sp.get('name', tok), 'scale': scale, 'anims': {}}
            if sp.get('blend'):
                out['blend'] = sp['blend']
            for mode, (info, rows) in data.items():
                if mode not in sp['anims']:
                    continue
                out['anims'][mode] = pack(mode, info, rows, od, quality)
            with open(os.path.join(od, 'sprite.json'), 'w') as f:
                json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
            index.setdefault(kind, []).append(tok)
            print(kind_out, kind, tok, origin, flush=True)
    with open(os.path.join(dst, 'index.json'), 'w') as f:
        json.dump(index, f)


if __name__ == '__main__':
    main()
