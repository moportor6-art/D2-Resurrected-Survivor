import json, os, struct, sys
import numpy as np
from PIL import Image
sys.path.insert(0, '/home/claude/tools/d2')
from mpq import MPQSet
from dcc import read_dc6
from compose import load_palette
G='/home/claude/game_src/'; out=sys.argv[1]; os.makedirs(out, exist_ok=True)
s = MPQSet([p for p in [G+'Patch_D2.mpq', G+'d2exp.mpq', G+'d2data.mpq'] if os.path.exists(p)])
pal = load_palette(s, 'ACT1')
# font42 en color (dorado de D2)
name='font42'
frames = read_dc6(s.read('data\\local\\font\\latin\\%s.dc6' % name))[0]
tbl = s.read('data\\local\\font\\latin\\%s.tbl' % name)
line_h = tbl[10]; glyphs={}; p=12
while p + 14 <= len(tbl):
    code, _, w, h, _, _, frame = struct.unpack_from('<HBBBBHH', tbl, p); glyphs[code]=(frame,w,h); p+=14
cells=[(c,fi,w,frames[fi][0]) for c,(fi,w,h) in sorted(glyphs.items()) if fi < len(frames)]
W=1024; x=y=rowh=0; place={}
for code,fi,adv,img in cells:
    h,w=img.shape
    if x+w+1>W: x=0; y+=rowh+1; rowh=0
    place[code]=(x,y,w,h,adv); x+=w+1; rowh=max(rowh,h)
H=y+rowh+1; atlas=np.zeros((H,W,4),np.uint8)
for code,fi,adv,img in cells:
    px,py,w,h,_=place[code]; rgb=pal[img]
    lum=rgb.max(axis=2).astype(int); atlas[py:py+h,px:px+w,:3]=rgb; atlas[py:py+h,px:px+w,3]=np.where(img>0,np.clip((lum-10)*4,0,255),0)
Image.fromarray(atlas).save(os.path.join(out,'font42.png'))
json.dump({'lineHeight':line_h,'glyphs':{str(k):v for k,v in place.items()}}, open(os.path.join(out,'font42.json'),'w'))
print('font42', len(place), line_h, W, H)
# pentspin
fr = read_dc6(s.read('data\\global\\ui\\cursor\\pentspin.dc6'))
frs = fr[0]
print('pentspin frames', len(frs), [f[0].shape for f in frs[:2]], fr[1:] if len(fr)>1 else '')
hh=max(f[0].shape[0] for f in frs); ww=max(f[0].shape[1] for f in frs)
sheet=np.zeros((hh, ww*len(frs),4),np.uint8)
for i,f in enumerate(frs):
    img=f[0]; h,w=img.shape; rgb=pal[img]
    ox=i*ww+(ww-w)//2; oy=(hh-h)//2; lum=rgb.max(axis=2).astype(int); sheet[oy:oy+h, ox:ox+w,:3]=rgb; sheet[oy:oy+h, ox:ox+w,3]=np.where(img>0,np.clip((lum-10)*4,0,255),0)
Image.fromarray(sheet).save(os.path.join(out,'pentspin.png'))
json.dump({'w':ww,'h':hh,'n':len(frs)}, open(os.path.join(out,'pentspin.json'),'w'))
