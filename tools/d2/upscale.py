"""Escalado con IA (Real-ESRGAN x4 anime 6B, CPU) de los frames extraídos.

El color se escala con el modelo sobre fondo neutro; la transparencia se
escala aparte (bicúbica + umbral suave) para que los bordes no se ensucien.
Se escala x4 y se reduce a x2 con Lanczos: más nítido que un x2 directo.

Uso: python3 upscale.py <modelo.pth> <stage_in> <stage_out> [factor=2]
"""
import os
import sys
import json
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image

BLEND = float(os.environ.get('D2_BLEND', '0.25'))
torch.set_num_threads(max(1, os.cpu_count() or 1))


class RDB(nn.Module):
    def __init__(self, nf=64, gc=32):
        super().__init__()
        self.conv1 = nn.Conv2d(nf, gc, 3, 1, 1)
        self.conv2 = nn.Conv2d(nf + gc, gc, 3, 1, 1)
        self.conv3 = nn.Conv2d(nf + 2 * gc, gc, 3, 1, 1)
        self.conv4 = nn.Conv2d(nf + 3 * gc, gc, 3, 1, 1)
        self.conv5 = nn.Conv2d(nf + 4 * gc, nf, 3, 1, 1)
        self.lrelu = nn.LeakyReLU(0.2, True)

    def forward(self, x):
        x1 = self.lrelu(self.conv1(x))
        x2 = self.lrelu(self.conv2(torch.cat((x, x1), 1)))
        x3 = self.lrelu(self.conv3(torch.cat((x, x1, x2), 1)))
        x4 = self.lrelu(self.conv4(torch.cat((x, x1, x2, x3), 1)))
        x5 = self.conv5(torch.cat((x, x1, x2, x3, x4), 1))
        return x5 * 0.2 + x


class RRDB(nn.Module):
    def __init__(self, nf, gc=32):
        super().__init__()
        self.rdb1 = RDB(nf, gc)
        self.rdb2 = RDB(nf, gc)
        self.rdb3 = RDB(nf, gc)

    def forward(self, x):
        return self.rdb3(self.rdb2(self.rdb1(x))) * 0.2 + x


class RRDBNet(nn.Module):
    def __init__(self, nb=6, nf=64, scale=4):
        super().__init__()
        self.scale = scale
        self.conv_first = nn.Conv2d(3 * (4 if scale == 2 else 1), nf, 3, 1, 1)
        self.body = nn.Sequential(*[RRDB(nf) for _ in range(nb)])
        self.conv_body = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_up1 = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_up2 = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_hr = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_last = nn.Conv2d(nf, 3, 3, 1, 1)
        self.lrelu = nn.LeakyReLU(0.2, True)

    def forward(self, x):
        if self.scale == 2:
            x = F.pixel_unshuffle(x, 2)
        feat = self.conv_first(x)
        feat = feat + self.conv_body(self.body(feat))
        feat = self.lrelu(self.conv_up1(F.interpolate(feat, scale_factor=2, mode='nearest')))
        feat = self.lrelu(self.conv_up2(F.interpolate(feat, scale_factor=2, mode='nearest')))
        return self.conv_last(self.lrelu(self.conv_hr(feat)))


def load_model(path):
    sd = torch.load(path, map_location='cpu', weights_only=True)
    sd = sd.get('params_ema', sd.get('params', sd))
    nb = len({k.split('.')[1] for k in sd if k.startswith('body.')})
    scale = 2 if sd['conv_first.weight'].shape[1] == 12 else 4
    m = RRDBNet(nb=nb, scale=scale)
    m.native = scale
    m.load_state_dict(sd, strict=True)
    m.eval()
    return m


def trim(im):
    a = np.asarray(im)[..., 3]
    ys, xs = np.nonzero(a)
    if len(xs) == 0:
        return None
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


@torch.no_grad()
def upscale_rgba(model, im, factor):
    """im: PIL RGBA ya recortada. Devuelve PIL RGBA x factor."""
    pad = 4
    arr = np.asarray(im).astype(np.float32) / 255.0
    rgb, a = arr[..., :3], arr[..., 3:]
    # 'sangrado' de color: rellenar transparentes con el color de vecinos
    filled = rgb * a + (1 - a) * (rgb * a).sum((0, 1)) / max(a.sum(), 1)
    eh, ew = filled.shape[0] % 2, filled.shape[1] % 2
    filled = np.pad(filled, ((pad, pad + eh), (pad, pad + ew), (0, 0)), mode='edge')
    t = torch.from_numpy(filled).permute(2, 0, 1)[None]
    out = model(t).clamp(0, 1)[0].permute(1, 2, 0).numpy()
    ns = model.native
    out = out[pad * ns:pad * ns + im.size[1] * ns, pad * ns:pad * ns + im.size[0] * ns]
    h, w = im.size[1] * factor, im.size[0] * factor
    big = Image.fromarray((out * 255 + 0.5).astype(np.uint8))
    if factor != ns:
        big = big.resize((w, h), Image.LANCZOS)
    if BLEND > 0:
        # mezcla con Lanczos para conservar la textura original de D2
        lz = im.convert('RGB').resize((w, h), Image.LANCZOS)
        big = Image.blend(big, lz, BLEND)
    al = im.getchannel('A').resize((w, h), Image.BICUBIC)
    al = np.asarray(al).astype(np.float32)
    al = np.clip((al - 40) * (255.0 / 175.0), 0, 255).astype(np.uint8)
    res = big.convert('RGBA')
    res.putalpha(Image.fromarray(al))
    return res


def main():
    model_path, src, dst = sys.argv[1:4]
    factor = int(sys.argv[4]) if len(sys.argv) > 4 else 2
    model = load_model(model_path)
    t0 = time.time()
    n = 0
    for root, _, files in os.walk(src):
        files = sorted(f for f in files if f.endswith('.png'))
        if not files:
            for f in os.listdir(root):
                if f.endswith('.json'):
                    rel = os.path.relpath(root, src)
                    os.makedirs(os.path.join(dst, rel), exist_ok=True)
                    with open(os.path.join(root, f)) as fi:
                        meta = json.load(fi)
                    meta['scale'] = factor
                    with open(os.path.join(dst, rel, f), 'w') as fo:
                        json.dump(meta, fo, ensure_ascii=False, indent=1)
            continue
        rel = os.path.relpath(root, src)
        od = os.path.join(dst, rel)
        os.makedirs(od, exist_ok=True)
        trims = {}
        for f in files:
            outp = os.path.join(od, f)
            im = Image.open(os.path.join(root, f)).convert('RGBA')
            bb = trim(im)
            if bb is None:
                trims[f] = None
                continue
            trims[f] = [int(v) for v in bb]
            if os.path.exists(outp):
                continue
            up = upscale_rgba(model, im.crop(bb), factor)
            up.save(outp)
            n += 1
            if n % 200 == 0:
                print('%d frames, %.1f s' % (n, time.time() - t0), flush=True)
        with open(os.path.join(od, 'trims.json'), 'w') as fo:
            json.dump(trims, fo)
    print('total', n, 'frames en %.1f s' % (time.time() - t0))


if __name__ == '__main__':
    main()
