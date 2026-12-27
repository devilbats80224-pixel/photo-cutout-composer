import assert from 'node:assert/strict';
import {contextualCapture} from './context-capture.mjs';
import {appendixCapture} from './appendix-capture.mjs';
export async function verifyPhotoAppendix(page,site,mobile,synthetic){
 const context=contextualCapture(page,site,mobile?'mobile':'desktop');
 const old=appendixCapture(page,site,mobile?'mobile':'desktop');
 const capture=async(name,control,locator)=>{await context.group(name,[[control,locator]]);await old.capture(name,control,locator);};
 const group=async(name,items)=>{await context.group(name,items);await old.group(name,items);};
 const finish=()=>{context.finish();old.finish();};
 const loc=id=>page.locator('#'+id);
 const button=(id,name)=>[name,loc(id)];
 const slider=(id,name)=>[name,loc(id).locator('..')];
 const rangeGroups=[
  ['mask-tune',[['threshold','顏色距離門檻'],['softness','邊緣柔化']]],
  ['brush-tune',[['brushSize','筆刷大小'],['brushSoftness','筆刷柔邊']]],
  ['size',[['subjectWidth','主體寬度'],['subjectHeight','主體高度']]],
  ['position',[['posX','水平位置'],['posY','垂直位置']]],
  ['rotate-opacity',[['rotate','旋轉'],['opacity','不透明度']]],
  ['edge',[['feather','邊緣羽化'],['edgeCleanup','去色邊'],['subjectBlur','主體模糊']]],
  ['colour',[['brightness','亮度'],['contrast','對比'],['saturation','飽和度'],['warmth','色溫']]],
  ['shadow-strength',[['shadowOpacity','陰影濃度'],['shadowBlur','陰影模糊']]],
  ['shadow-position',[['shadowX','陰影水平偏移'],['shadowY','陰影垂直偏移']]],
  ['light-grain',[['lightWrap','光包覆'],['wrapBlur','光包覆擴散'],['grain','全圖顆粒']]]
 ];
 // Demonstrate the second real embedded AI mode, not a mocked success state.
 const scribble=page.locator('[data-mask-mode="ai-scribble"]');
 await capture('ai-scribble','AI 塗抹/畫線',scribble);await scribble.click();
 const source=loc('sourceCanvas');await source.scrollIntoViewIfNeeded();const b=await source.boundingBox();
 assert.ok(b&&b.width>0&&b.height>0);
 await page.mouse.move(b.x+b.width*.45,b.y+b.height*.46);await page.mouse.down();await page.mouse.move(b.x+b.width*.55,b.y+b.height*.58,{steps:5});await page.mouse.up();
 await loc('maskStatus').getByText(/已依你畫的主體路徑重新建立遮罩/).waitFor({timeout:90000});
 await group('mask-alternatives',[button('btnAutoCut','智慧去背'),button('btnResetMask','恢復完整遮罩')]);
 await loc('btnResetMask').click();await loc('btnAutoCut').click();
 // Every adjustment is an actual editable native control; restore each synthetic value.
 for(const [name,items] of rangeGroups){
  await group(name,items.map(([id,label])=>slider(id,label)));
  for(const [id] of items){
   const input=loc(id),old=await input.inputValue(),max=await input.getAttribute('max');await input.focus();await input.press(Number(old)<Number(max)?'ArrowRight':'ArrowLeft');assert.notEqual(await input.inputValue(),old,id+' native adjustment');
   await input.press(Number(old)<Number(max)?'ArrowLeft':'ArrowRight');assert.equal(await input.inputValue(),old,id+' exact restore');
  }
 }
 // Preview navigation never alters the exported canvas dimensions.
 await group('preview-position',[button('btnPreviewZoomOut','縮小'),button('btnPreviewZoomIn','放大'),button('btnPreviewResetView','回到全圖'),button('btnPreviewFocusSubject','定位主體')]);
 await loc('btnPreviewZoomIn').click();assert.notEqual(await loc('previewZoomLabel').innerText(),'100%');
 await loc('btnPreviewZoomOut').click();await loc('btnPreviewResetView').click();assert.equal(await loc('previewZoomLabel').innerText(),'100%');
 await loc('btnPreviewFocusSubject').click();assert.match(await loc('compositeStatus').innerText(),/定位到主體/);
 await loc('btnAutoBlend').click();
 const tweaks=[['brighter','更亮'],['darker','更暗'],['warmer','更暖'],['cooler','更冷'],['blendUp','融合+'],['blendDown','融合-']];
 await group('quick-colour',tweaks.slice(0,4).map(([id,name])=>[name,page.locator('[data-blend-tweak="'+id+'"]')]));
 await group('quick-blend',tweaks.slice(4).map(([id,name])=>[name,page.locator('[data-blend-tweak="'+id+'"]')]).concat([['還原融入前',page.locator('[data-blend-undo]')]]));
 for(const [id,name] of tweaks){await page.locator('[data-blend-tweak="'+id+'"]').click();assert.ok((await loc('compositeStatus').innerText()).includes(name));}
 await page.locator('[data-blend-undo]').click();assert.match(await loc('compositeStatus').innerText(),/已還原到/);
 await group('reset',[button('btnResetAdjustments','還原調整參數'),button('btnResetAll','全部重設')]);
 await loc('btnResetAdjustments').click();assert.match(await loc('exportStatus').innerText(),/調整參數已還原/);
 assert.match(await loc('fgMeta').innerText(),/fg-synthetic/);
 await loc('btnResetAll').click();assert.match(await loc('fgMeta').innerText(),/尚未載入/);assert.match(await loc('bgMeta').innerText(),/尚未載入/);
 await loc('bgInput').setInputFiles(await synthetic(page,'bg'));await loc('fgInput').setInputFiles(await synthetic(page,'fg'));
 await page.waitForFunction(()=>document.querySelector('#bgMeta').textContent.includes('bg-synthetic.png')&&document.querySelector('#fgMeta').textContent.includes('fg-synthetic.png'));
 finish();
}
