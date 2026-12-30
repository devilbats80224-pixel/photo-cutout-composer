import {fabhubPriorHtml} from "./fabhub-provenance.mjs";
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
export function verifyContextSource(html,site,expected){
 assert.ok(!/查看完整原始截圖|class="full-original"/.test(html),'context must appear inline, never require opening raw screenshot');
 const figures=[...html.matchAll(/<figure class="shot-panel"[^>]*>([\s\S]*?)<\/figure>/g)];let count=0;
 for(const device of ['desktop','mobile']){
  const manifest=JSON.parse(readFileSync(new URL('sop/assets/context-'+device+'.json',site),'utf8'));
  assert.ok(!Object.hasOwn(manifest,'syntheticOnly'));assert.deepEqual(manifest.realSource,JSON.parse(readFileSync(new URL('sop/assets/real-photo-guide-receipt.json',site),'utf8')).source);assert.equal(manifest.appHash,hash(fabhubPriorHtml(readFileSync(new URL('index.html',site)),'index.html')));
  const controls=[],names=new Set();
  for(const e of manifest.records){
   assert.ok(e.filename.startsWith('context-'+device+'-')&&!names.has(e.filename));names.add(e.filename);
   const bytes=readFileSync(new URL('sop/assets/'+e.filename,site));
   assert.equal(hash(bytes),e.sha256);assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[e.width,e.height]);
   assert.ok(e.width>=375&&e.height>=600,'actual context viewport rather than isolated control crop');
   const found=figures.filter(f=>f[1].includes('src="assets/'+e.filename+'"'));assert.equal(found.length,1);
   assert.ok(found[0][1].includes('data-crop="0,0,'+e.width+','+e.height+'"'));
   assert.ok(e.marks.length>0);
   for(const [i,m] of e.marks.entries()){controls.push(m.control);const current=[...found[0][1].matchAll(/data-control="([^"]+)" data-rect="([^"]+)" data-number="(\d+)"/g)][i];assert.ok(current&&current[1]===m.control&&current[2]===m.rect.join(',')&&Number(current[3])>0);}
   count++;
  }
  assert.deepEqual(controls.sort(),[...expected].sort(),'all original controls preserved for '+device);
  assert.ok(manifest.records.some(e=>e.marks.length>=3),'related controls share actual context image');
  assert.ok(manifest.records.length<expected.length,'do not fragment each isolated control into separate screenshot');
 }
 return count;
}
