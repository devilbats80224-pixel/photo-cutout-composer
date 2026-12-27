"""Rebuild illustrated guide only from unchanged original and genuine capture receipts."""
from pathlib import Path
import re, json, html, hashlib
from collections import OrderedDict
root=Path(__file__).resolve().parents[1]
site=root/'site'; assets=site/'sop/assets'; guide=site/'sop/index.html'; css=site/'sop/guide.css'
source=guide.read_text()
states={5:['ai-scribble','mask-alternatives'],6:['mask-tune','brush-tune'],7:['size','position','rotate-opacity'],8:['edge','colour'],9:['shadow-strength','shadow-position','light-grain'],10:['preview-position','quick-colour','quick-blend'],11:['reset']}
meta={d:json.loads((assets/f'context-{d}.json').read_text()) for d in ('desktop','mobile')}
for d,m in meta.items():
    assert m['syntheticOnly'] and m['appHash']==hashlib.sha256((site/'index.html').read_bytes()).hexdigest()
    for e in m['records']:
        assert hashlib.sha256((assets/e['filename']).read_bytes()).hexdigest()==e['sha256']
style=css.read_text().split('[data-figure=',1)[0]
style=re.sub(r'\.full-original\{[^}]+\}','',style)
style+='\n.step-grid{display:flex;flex-direction:column;gap:0}.device-panel{width:100%}.device-panel[data-guide-device="mobile"] .capture{margin-inline:auto}.device-panel[data-guide-device="mobile"] figcaption{max-width:390px;margin-inline:auto}.mark-key{display:flex;flex-wrap:wrap;gap:.3rem .8rem;font-size:.93rem;line-height:1.5}.mark-key b{color:#b70019}.red-box::before{content:attr(data-number);position:absolute;left:0;top:0;transform:translateX(-50%);display:grid;place-items:center;box-sizing:border-box;width:14px;height:14px;font:bold 11px/1 system-ui,sans-serif;color:white;background:#f00020;border:1px solid white;border-radius:50%;white-space:nowrap}.red-box[data-control="本機 AI 分割完成狀態"]::before{transform:translateX(-100%)}@media(max-width:780px){[data-device="desktop"] .red-box::before{width:10px;height:10px;font-size:8px}}@media(max-width:780px){.step-grid{display:flex}.device-panel[data-guide-device="mobile"]{order:-1}}\n'
rules=[]; seen=set(); count=0
def figure(num,d,j,e):
    global count
    count+=1; name=e['filename']; w,h=e['width'],e['height']; id=f'{d}-{num:02}-{j:02}'
    labels=[m['control'] for m in e['marks']]
    assert len(labels)==len(set(labels)) and labels
    title=html.escape('、'.join(labels))
    out=f'<figure class="shot-panel" data-figure="{id}" data-device="{d}"><div class="capture" data-crop="0,0,{w},{h}" data-source="{w},{h}"><img src="assets/{name}" alt="{title}">'
    rules.append(f'[data-figure="{id}"] .capture{{--crop-width:{w}px;--crop-ratio:{w}/{h}}}\n[data-figure="{id}"] .capture img{{width:100%;left:0%;top:0%}}')
    for k,m in enumerate(e['marks'],1):
        x,y,rw,rh=m['rect']
        assert x>=0 and y>=0 and x+rw<=w and y+rh<=h
        top='true' if y<24 else 'false'
        out+=f'<span class="red-box" data-control="{html.escape(m["control"])}" data-rect="{x},{y},{rw},{rh}" data-number="{k}" data-top="{top}" aria-hidden="true"></span>'
        rules.append(f'[data-figure="{id}"] .red-box:nth-of-type({k}){{left:{x/w*100:.6f}%;top:{y/h*100:.6f}%;width:{rw/w*100:.6f}%;height:{rh/h*100:.6f}%}}')
    out+='</div><figcaption class="mark-key">'+''.join(f'<span><b>{k}.</b> {html.escape(label)}</span>' for k,label in enumerate(labels,1))+'</figcaption></figure>'
    return out
def panel(num,d,panel):
    if num<=4:
        groups=OrderedDict()
        for f in re.findall(r'<figure class="shot-panel".*?</figure>',panel,re.S):
            name=re.search(r'<img src="assets/([^"]+)"',f).group(1)
            w,h=map(int,re.search(r'data-source="([^"]+)"',f).group(1).split(','))
            entry=groups.setdefault(name,dict(filename=name,width=w,height=h,marks=[]))
            for label,rect in re.findall(r'data-control="([^"]+)" data-rect="([^"]+)"',f):
                m=dict(control=html.unescape(label),rect=list(map(int,rect.split(','))))
                if not any(i['control']==m['control'] for i in entry['marks']):entry['marks'].append(m)
        entries=list(groups.values())
    else:
        entries=[v for v in meta[d]['records'] if v['state'] in states[num]]
        assert entries
        for e in entries:
            assert e['filename'] not in seen;seen.add(e['filename'])
    heading=panel[:panel.index('</h4>')+5]
    if d=='mobile':heading+='<p class="device-note">實際手機畫面（'+('iPhone WebKit' if num<=4 else 'Android Chromium')+'）</p>'
    return heading+''.join(figure(num,d,k,e) for k,e in enumerate(entries,1))+'</div>'
def rewrite(match):
    num=next(counter); s=match.group(0)
    for d in ('desktop','mobile'):
        regex=rf'<div class="device-panel" data-guide-device="{d}">.*?</figure></div>'
        s,n=re.subn(regex,lambda m:panel(num,d,m.group(0)),s,flags=re.S);assert n==1,(num,d)
    return s
counter=iter(range(1,12))
source=re.sub(r'<section class="sop-step">.*?</section>',rewrite,source,flags=re.S)
source=source.replace('紅框只標示當步驟的實際操作位置。局部畫面直接顯示於手機寬度；原始合成截圖未改動，可另開完整原圖。','同一個實際操作畫面集中標示相關控制；依紅框編號和下方說明操作。電腦與手機畫面均直接顯示，不需另開圖片。')
source=source.replace('可另開完整原圖','直接顯示完整操作畫面').replace('局部畫面直接顯示於手機寬度','實際操作畫面直接顯示')
assert '查看完整原始截圖' not in source and len(seen)==sum(len(v['records']) for v in meta.values())
guide.write_text(source);css.write_text(style+'\n'.join(rules)+'\n')
print('context figures',count)
