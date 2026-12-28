import {fabhubPriorHtml} from "./fabhub-provenance.mjs";
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
const expanded=(rect,w,h)=>{const [x,y,rw,rh]=rect,l=Math.max(0,x-2),t=Math.max(0,y-2),r=Math.min(w,x+rw+2),b=Math.min(h,y+rh+2);return [l,t,r-l,b-t];};
export function verifyAppendixSource(html,site,expected){
 const appHash=hash(fabhubPriorHtml(readFileSync(new URL('index.html',site)),'index.html'));let figures=0;
 for(const device of ['desktop','mobile']){
  const json=JSON.parse(readFileSync(new URL('sop/assets/appendix-'+device+'.json',site),'utf8'));
  assert.equal(json.syntheticOnly,true);assert.equal(json.appHash,appHash);
  const controls=[],names=new Set();
  for(const e of json.records){
   assert.ok(e.filename.startsWith('appendix-'+device+'-')&&!names.has(e.filename));names.add(e.filename);
   const bytes=readFileSync(new URL('sop/assets/'+e.filename,site));assert.equal(hash(bytes),e.sha256);
   assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[e.width,e.height]);
   const figuresMatching=[...html.matchAll(/<figure class="shot-panel"[^>]*>([\s\S]*?)<\/figure>/g)].filter(f=>f[1].includes('src="assets/'+e.filename+'"'));
   assert.equal(figuresMatching.length,1,'each true capture appears exactly once');
   const marks=e.marks??[{control:e.control,rect:e.rect}];assert.ok(marks.length&&marks.length<=6);
   for(const m of marks){controls.push(m.control);assert.ok(figuresMatching[0][1].includes('data-control="'+m.control+'" data-rect="'+expanded(m.rect,e.width,e.height).join(',')+'"'));}
   figures++;
  }
  assert.deepEqual(controls.sort(),[...expected].sort(),'exact named controls for '+device);
 }
 assert.match(html,/功能與按鈕詳解/);return figures;
}
