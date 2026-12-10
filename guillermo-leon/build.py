#!/usr/bin/env python3
"""Genera guillermo-leon.html (archivo único con todo incrustado) e index.html a partir de src/template.html.
Las fuentes se esperan en FONT_DIR (paquete @fontsource-variable/nunito de npm)."""
import base64, io, os, sys
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__))
FONT_DIR=os.environ.get('FONT_DIR', os.path.join(HERE,'src','fonts'))
def b64(b): return base64.b64encode(b).decode()
def img(path, fmt, mime, **kw):
    im=Image.open(os.path.join(HERE,'assets',path)); im=im.convert('RGBA' if fmt=='WEBP' else 'RGB')
    if 'max' in kw: im.thumbnail((kw.pop('max'),)*2)
    buf=io.BytesIO(); im.save(buf,fmt,**kw); return 'data:%s;base64,%s'%(mime,b64(buf.getvalue()))
FACES=[('Nunito','nunito','200 1000')]
fonts=''
for fam,d,w in FACES:
    f=open(os.path.join(FONT_DIR,d,'files','%s-latin-wght-normal.woff2'%d),'rb').read()
    fonts+="@font-face{font-family:'%s';font-style:normal;font-weight:%s;font-display:swap;src:url(data:font/woff2;base64,%s) format('woff2')}\n"%(fam,w,b64(f))
s=open(os.path.join(HERE,'src','template.html'),encoding='utf-8').read()
for k,f in (('CSS','extras.css'),('HTML','extras.html'),('JS','extras.js')):
    s=s.replace('{{EXTRAS_%s}}'%k,open(os.path.join(HERE,'src',f),encoding='utf-8').read())
s=s.replace('{{FONTS}}',fonts).replace('{{LOGO}}',img('logo.png','WEBP','image/webp',quality=88,method=6,max=420))
s=s.replace('{{FOTO}}',img('foto.jpg','JPEG','image/jpeg',quality=82,optimize=True))
s=s.replace('{{DIPLOMA}}',img('diploma.jpg','JPEG','image/jpeg',quality=82,optimize=True))
for out in ('guillermo-leon.html','index.html'):
    open(os.path.join(HERE,out),'w',encoding='utf-8').write(s)
print(len(s)//1024,'KB')
