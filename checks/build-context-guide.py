"""Rebuild marker geometry without regrouping or rewriting the actual SOP."""
from pathlib import Path
import re, json, html, hashlib, struct

root=Path(__file__).resolve().parents[1]
site=root/'site'; assets=site/'sop/assets'; guide=site/'sop/index.html'; css=site/'sop/guide.css'
source=guide.read_text()
meta={}
for device in ('desktop','mobile'):
    m=json.loads((assets/f'context-{device}.json').read_text())
    assert m['syntheticOnly'] and m['appHash']==hashlib.sha256((site/'index.html').read_bytes()).hexdigest()
    for e in m['records']:
        assert e['filename'] not in meta
        assert hashlib.sha256((assets/e['filename']).read_bytes()).hexdigest()==e['sha256']
        meta[e['filename']]=e

figures={}; seen=set()
for f in re.finditer(r'<figure class="shot-panel" data-figure="([^"]+)" data-device="(desktop|mobile)">(.*?)</figure>',source,re.S):
    id,device,body=f.groups()
    assert id.startswith(device+'-') and id not in figures
    name=re.search(r'<img src="assets/([^"]+)"',body)[1]
    crop,original=re.search(r'class="capture" data-crop="([^"]+)" data-source="([^"]+)"',body).groups()
    w,h=map(int,original.split(','))
    assert crop==f'0,0,{w},{h}'
    image=(assets/name).read_bytes()
    assert image[:8]==b'\x89PNG\r\n\x1a\n' and struct.unpack('>II',image[16:24])==(w,h)
    marks=[]
    for label,rect,num in re.findall(r'data-control="([^"]+)" data-rect="([^"]+)" data-number="([^"]+)"',body):
        x,y,rw,rh=map(int,rect.split(','))
        assert int(num)==len(marks)+1 and min(x,y)>=0 and min(rw,rh)>0 and x+rw<=w and y+rh<=h
        marks.append(dict(control=html.unescape(label),rect=[x,y,rw,rh]))
    assert marks and len({m['control'] for m in marks})==len(marks)
    if name in meta:
        assert name not in seen and meta[name]['marks']==marks;seen.add(name)
    figures[id]=(w,h,marks)
assert seen==set(meta) and len(figures)==42
style=css.read_text().split('[data-figure=',1)[0]
rules=[]
# Stable original screenshot IDs, rather than revised teaching order, keep CSS
# byte-identical when the same verified images move to another guide section.
def stable_id(id):
    device,step,frame=id.split('-')
    return int(step),device,int(frame)
for id in sorted(figures,key=stable_id):
    w,h,marks=figures[id]
    rules.append(f'[data-figure="{id}"] .capture{{--crop-width:{w}px;--crop-ratio:{w}/{h}}}\n[data-figure="{id}"] .capture img{{width:100%;left:0%;top:0%}}')
    for k,m in enumerate(marks,1):
        x,y,rw,rh=m['rect']
        rules.append(f'[data-figure="{id}"] .red-box:nth-of-type({k}){{left:{x/w*100:.6f}%;top:{y/h*100:.6f}%;width:{rw/w*100:.6f}%;height:{rh/h*100:.6f}%}}')
result=style+'\n'.join(rules)+'\n'
if result!=css.read_text():
    css.write_text(result)
print('verified native screenshot annotation geometry',len(figures))
