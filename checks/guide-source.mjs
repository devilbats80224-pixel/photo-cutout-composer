import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// Explicit source regression complements actual browser pseudo-element geometry.
export function verifyGuideBadgeSource(css){
 assert.match(css,/\.red-box::before\{[^}]*left:0;top:0;transform:translateX\(-50%\);[^}]*width:14px;height:14px;/,'badge must anchor at its own frame corner without projecting above it');
 // Status text intentionally starts flush inside its frame. The actual left gutter is blank.
 assert.ok(css.includes('.red-box[data-control="本機 AI 分割完成狀態"]::before{transform:translateX(-100%)}'),'status badge belongs in the adjacent empty gutter, not over text');
 assert.doesNotMatch(css,/\.red-box(?:\[[^\]]+\])?::before\{[^}]*translateY\(/,'badge must not project above a prior unrelated control');
}
const numbers=(value,n)=>{const a=value.split(',').map(Number);assert.equal(a.length,n);assert.ok(a.every(Number.isSafeInteger));return a;};
export function verifyGuideSource(html,site,expectedSteps,expectedFigures){
 const steps=[...html.matchAll(/<section class="sop-step"[^>]*data-origin-topic="(\d+)" data-guide-mode="(desktop|mobile)">([\s\S]*?)<\/section>/g)];
 for(const mode of ["desktop","mobile"])assert.equal(new Set(steps.filter(x=>x[2]===mode).map(x=>x[1])).size,expectedSteps);
 assert.ok(html.includes("guide-mode-switch")&&html.includes("guide-toc"));
 const ids=new Set();let boxes=0;
 for(const [,origin,mode,step] of steps){
  let expectedNumber=0;
  assert.equal((step.match(/<h4 class="device-label">電腦操作<\/h4>/g)||[]).length,mode==='desktop'?1:0);
  assert.equal((step.match(/<h4 class="device-label">手機操作<\/h4>/g)||[]).length,mode==='mobile'?1:0);
  const figures=[...step.matchAll(/<figure class="shot-panel" data-figure="([^"]+)" data-device="(desktop|mobile)">([\s\S]*?)<\/figure>/g)];
  assert.ok(figures.every(f=>f[2]===mode));
  const nums=[...step.matchAll(/data-topic-number="(\d+)"/g)].map(x=>Number(x[1]));const list=step.match(/<ol class="topic-actions">([\s\S]*?)<\/ol>/);assert.ok(list);assert.deepEqual(nums,Array.from({length:nums.length},(_,i)=>i+1));assert.equal((list[1].match(/<li>/g)||[]).length,nums.length);assert.ok((step.match(/<figure\b/g)||[]).length<=3);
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
 const css=readFileSync(new URL('sop/guide.css',site),'utf8');assert.ok(css.includes('outline:4px solid #f00020'));verifyGuideBadgeSource(css);
 for(const id of ids)assert.ok(css.includes('[data-figure="'+id+'"] .capture{'));
 return {figures:ids.size,boxes};
}

// The main guide follows the actual complete operation, not a list of controls.
export function verifyGuideWorkflow(html){
 const sections=[...html.matchAll(/<section class="sop-step"[^>]*data-origin-topic="(\d+)" data-guide-mode="(desktop|mobile)">([\s\S]*?)<\/section>/g)];
 const steps=Array.from({length:5},(_,i)=>[null,sections.filter(x=>Number(x[1])===i+1).map(x=>x[3]).join('')]);
 const plan=[
  ['載入背景與前景照片',['背景照片選擇','前景照片選擇']],
  ['前景去背與修邊',['點背景去背','擦除','還原']],
  ['調整主體位置與比例',['合成預覽畫布']],
  ['讓主體自然融入背景',['邊緣羽化','色溫','陰影濃度']],
  ['核對合成預覽並匯出',['回到全圖','匯出 PNG','匯出 JPG']]
 ];
 assert.equal(steps.length,plan.length,'main flow requires five complete operations, not optional control catalogues');
 for(const [i,[title,controls]] of plan.entries()){
  const step=steps[i][1];for(const mode of ['desktop','mobile'])assert.ok(sections.filter(x=>Number(x[1])===i+1&&x[2]===mode).some(x=>x[3].includes('<h3>'+title)));
  for(const device of ['desktop','mobile']){
   const figures=[...step.matchAll(/<figure class="shot-panel" data-figure="[^"]+" data-device="(desktop|mobile)">([\s\S]*?)<\/figure>/g)].filter(f=>f[1]===device);
   for(const name of controls)assert.ok(figures.some(f=>f[2].includes('data-control="'+name+'"')),'actual '+name+' in step '+(i+1)+' '+device);
  }
 }
 const appendix=sections.filter(x=>Number(x[1])>5).map(x=>x[3]).join('');assert.equal((appendix.match(/<h3>步驟 /g)||[]).length,0,'optional controls are not mandatory numbered steps');
 assert.ok(appendix.includes('AI 主體點選')&&appendix.includes('AI 塗抹/畫線'),'alternate AI method remains documented');
 const notes=[...appendix.matchAll(/<h3>([^<]+)<\/h3><div class="workflow-note"><p>([\s\S]*?)<\/p>/g)];
 const paragraph=title=>notes.filter(m=>m[1].startsWith(title)).map(m=>m[2]);
 const optics=paragraph('陰影方向、光包覆與顆粒'),view=paragraph('即時融入微調與還原');
 for(const [label,meaning] of [['主體模糊','景深'],['對比','明暗差'],['飽和度','色彩濃淡']])assert.ok(optics.length===2&&optics.every(x=>x.includes(label)&&x.includes(meaning)),'explain actual '+label+' in workflow paragraph, not only figure caption');
 assert.ok(view.length===2&&view.every(x=>x.includes('縮小')&&x.includes('只改變預覽視角')&&x.includes('定位主體')&&x.includes('控制點')),'explain actual preview controls without implying output resize');
 assert.ok(html.includes('使用現行氣體偵測器型錄的 GX-2012 及 SP-220 原始照片'),'screenshot source disclosed once');
 return true;
}
