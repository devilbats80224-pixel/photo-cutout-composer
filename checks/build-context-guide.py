"""Bind the approved real-photo captures to the concise actual workflow."""
from pathlib import Path
import re,json,html,hashlib,struct
root=Path(__file__).resolve().parents[1]
site=root/'site'; assets=site/'sop/assets'; guide=site/'sop/index.html'; css=site/'sop/guide.css'
source=guide.read_text()
# The teaching order doesn't depend on the exact number of screenshots needed
# to show a related control group on the current desktop/phone viewport.
states=[['import'],['cutout'],['position'],['edge-colour','auto-blend'],['preview','export'],
 ['ai'],['mask-tune'],['precise-position'],['advanced-effect'],['quick-adjust'],['reset']]
meta={d:json.loads((assets/f'context-{d}.json').read_text()) for d in ('desktop','mobile')}
for d,m in meta.items():
 assert 'syntheticOnly' not in m and m['realSource']==meta['desktop']['realSource'] and m['appHash']==hashlib.sha256((site/'index.html').read_bytes()).hexdigest()
 for e in m['records']:
  b=(assets/e['filename']).read_bytes();assert hashlib.sha256(b).hexdigest()==e['sha256'] and struct.unpack('>II',b[16:24])==(e['width'],e['height'])
style=css.read_text().split('[data-figure=',1)[0]
rules=[];seen=set()
def figure(id,e,d):
 w,h=e['width'],e['height'];labels=[m['control'] for m in e['marks']];assert labels and len(labels)==len(set(labels))
 assert e['filename'] not in seen;seen.add(e['filename'])
 out=f'<figure class="shot-panel" data-figure="{id}" data-device="{d}"><div class="capture" data-crop="0,0,{w},{h}" data-source="{w},{h}"><img src="assets/{e["filename"]}" alt="{html.escape("、".join(labels))}">'
 rules.append(f'[data-figure="{id}"] .capture{{--crop-width:{w}px;--crop-ratio:{w}/{h}}}\n[data-figure="{id}"] .capture img{{width:100%;left:0%;top:0%}}')
 for k,m in enumerate(e['marks'],1):
  x,y,rw,rh=m['rect'];assert min(x,y)>=0 and min(rw,rh)>0 and x+rw<=w and y+rh<=h
  out+=f'<span class="red-box" data-control="{html.escape(m["control"])}" data-rect="{x},{y},{rw},{rh}" data-number="{k}" data-top="{str(y<24).lower()}" aria-hidden="true"></span>'
  rules.append(f'[data-figure="{id}"] .red-box:nth-of-type({k}){{left:{x/w*100:.6f}%;top:{y/h*100:.6f}%;width:{rw/w*100:.6f}%;height:{rh/h*100:.6f}%}}')
 out+='</div><figcaption class="mark-key">'+''.join(f'<span><b>{k}.</b> {html.escape(label)}</span>' for k,label in enumerate(labels,1))+'</figcaption></figure>'
 return out
counter=iter(enumerate(states,1))
def rewrite(match):
 num,group=next(counter);s=match.group(0);out=s[:s.index('<div class="step-grid">')]+ '<div class="step-grid">'
 for d,heading in [('desktop','電腦操作'),('mobile','手機操作')]:
  entries=[e for state in group for e in meta[d]['records'] if e['state']==state];assert entries
  out+=f'<div class="device-panel" data-guide-device="{d}"><h4 class="device-label">{heading}</h4>'
  out+=''.join(figure(f'{d}-{num:02}-{j:02}',e,d) for j,e in enumerate(entries,1))+'</div>'
 return out+'</div></section>'
source,n=re.subn(r'<section class="sop-step">.*?</section>',rewrite,source,flags=re.S)
assert n==len(states) and len(seen)==sum(len(m['records']) for m in meta.values())
guide.write_text(source);css.write_text(style+'\n'.join(rules)+'\n')
print('verified real photo guide frames',len(seen))
