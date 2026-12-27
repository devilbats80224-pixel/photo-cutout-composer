import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const numbers=(value,n)=>{const a=value.split(',').map(Number);assert.equal(a.length,n);assert.ok(a.every(Number.isSafeInteger));return a;};
export function verifyGuideSource(html,site,expectedSteps,expectedFigures){
 const steps=[...html.matchAll(/<section class="sop-step">([\s\S]*?)<\/section>/g)];
 assert.equal(steps.length,expectedSteps);
 const ids=new Set();let boxes=0;
 for(const [,step] of steps){
  assert.equal((step.match(/<h4 class="device-label">電腦操作<\/h4>/g)||[]).length,1);
  assert.equal((step.match(/<h4 class="device-label">手機操作<\/h4>/g)||[]).length,1);
  const figures=[...step.matchAll(/<figure class="shot-panel" data-figure="([^"]+)" data-device="(desktop|mobile)">([\s\S]*?)<\/figure>/g)];
  for(const d of ['desktop','mobile'])assert.ok(figures.some(f=>f[2]===d));
  for(const [,id,device,figure] of figures){
   assert.ok(!ids.has(id)&&id.startsWith(device+'-'));ids.add(id);
   const c=figure.match(/class="capture" data-crop="([^"]+)" data-source="([^"]+)"/);
   assert.ok(c, 'exact crop metadata for '+id);
   const [x,y,w,h]=numbers(c[1],4),[sw,sh]=numbers(c[2],2);
   assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=sw&&y+h<=sh);
   assert.deepEqual([x,y,w,h],[0,0,sw,sh],'full actual operation state '+id);
   const src=figure.match(/<img src="assets\/([a-z0-9-]+\.png)"/);
   assert.ok(src);const p=readFileSync(new URL('sop/assets/'+src[1],site));
   assert.equal(p.readUInt32BE(16),sw);assert.equal(p.readUInt32BE(20),sh);
   const marks=[...figure.matchAll(/class="red-box" data-control="([^"]+)" data-rect="([^"]+)"/g)];
   assert.equal(marks.length,(figure.match(/class="red-box"/g)||[]).length,'every rectangle must name exact control '+id);
   assert.ok(marks.length>=1&&marks.length<=12,'one rectangle per named control '+id);
   const labels=new Set();
   for(const [,label,rect] of marks){
    assert.ok(label.trim()&&!labels.has(label));labels.add(label);
    const [rx,ry,rw,rh]=numbers(rect,4);
    assert.ok(rx>=x&&ry>=y&&rw>0&&rh>0&&rx+rw<=x+w&&ry+rh<=y+h,'rectangle contained by crop '+id);
    assert.ok(rw*rh<w*h,'whole-crop outline is not a control '+id);boxes++;
   }
  }
 }
 assert.equal(ids.size,expectedFigures);
 assert.ok(!/查看完整原始截圖|class="full-original"/.test(html));
 assert.ok(html.includes('<link rel="stylesheet" href="guide.css">'));assert.ok(!/\bstyle=|<style/i.test(html),'guide must work with inline CSS blocked');
 const css=readFileSync(new URL('sop/guide.css',site),'utf8');assert.ok(css.includes('outline:4px solid #f00020'));
 for(const id of ids)assert.ok(css.includes('[data-figure="'+id+'"] .capture{'));
 return {figures:ids.size,boxes};
}
