import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {chromium,devices} from 'playwright';
import {contextualCapture} from './context-capture.mjs';
import {classifyPhotoAiStatus} from './ai-status.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const provenance=Object.freeze({
 repo:'devilbats80224-pixel/gas-detector-app',commit:'59bcf8b5e89b9f9f2a4c720583979c040f1be98a',path:'site/index.single.html',
 sourceSHA:'d92c8f206a153793821f9853291bf2c2983ce2ca6bd2426c7d4ce987368a3ab6',
 photos:[
  {catalogue:'四合一 GX-2012',name:'GX-2012.png',mimeType:'image/png',sha256:'3d2b0d285e88dc74b0b6559d4a214e17e9e4339515d5ef9f435e757e9a23e39d',bytes:79073,width:413,height:445},
  {catalogue:'小黑機 SP-220',name:'SP-220.webp',mimeType:'image/webp',sha256:'387b6c2a8410d5283037b0824e9ae0a3aeac5943afab130dce59b2d4899f8567',bytes:10112,width:1000,height:1000}
 ]});
const input=readFileSync(process.env.PHOTO_GUIDE_SOURCE);assert.equal(sha(input),provenance.sourceSHA);
const images=[...input.toString('utf8').matchAll(/data:image\/([^;,]+);base64,([A-Za-z0-9+/=]+)/g)];
assert.equal(images.length,6);
const files=provenance.photos.map((photo,i)=>{
 const m=images[4+i],buffer=Buffer.from(m[2],'base64');
 assert.equal('image/'+m[1],photo.mimeType);assert.equal(sha(buffer),photo.sha256);assert.equal(buffer.length,photo.bytes);
 return {name:photo.name,mimeType:photo.mimeType,buffer};
});
const site=fileURLToPath(new URL('../site/',import.meta.url)),app=readFileSync(resolve(site,'index.html'));
const server=createServer((req,res)=>{if(req.url==='/'||req.url==='/index.html'){res.setHeader('content-type','text/html; charset=utf-8');res.end(app);}else{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const mobile=process.env.SOP_ANDROID==='1',egress=[],errors=[];let browser;
try{
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext(mobile?{...devices['Pixel 7'],viewport:{width:390,height:844},acceptDownloads:true}:{viewport:{width:1500,height:1050},acceptDownloads:true});
 await context.route('**/*',async route=>{const u=route.request().url();if(u.startsWith(base+'/')||u.startsWith('blob:')||u.startsWith('data:'))await route.continue();else{egress.push('unexpected');await route.abort();}});
 const page=await context.newPage();page.on('pageerror',()=>errors.push('pageerror'));await page.goto(base+'/');
 const capture=contextualCapture(page,site,mobile?'mobile':'desktop',provenance);
 const loc=id=>page.locator('#'+id),button=(id,name)=>[name,loc(id)],slider=(id,name)=>[name,loc(id).locator('..')],mask=(kind,name)=>[name,page.locator('[data-mask-mode="'+kind+'"]')];
 const group=(name,items)=>capture.group(name,items);
 const source=loc('sourceCanvas'),canvas=loc('compositeCanvas');
 const snapshot=async()=>canvas.evaluate(c=>c.toDataURL('image/png'));
 const change=async(id,value)=>{
  const e=loc(id);await e.scrollIntoViewIfNeeded();const b=await e.boundingBox(),min=Number(await e.getAttribute('min')),max=Number(await e.getAttribute('max'));
  assert.ok(b&&max>min);const old=await e.inputValue(),x=12+(b.width-24)*(value-min)/(max-min);
  await e.click({position:{x:Math.round(x),y:Math.round(b.height/2)}});
  // Native track clicks can land on the already-selected thumb. A real
  // keyboard step then changes that same native input, never a DOM assignment.
  if(await e.inputValue()===old){
   await e.focus();await e.press(value>Number(old)?'ArrowRight':'ArrowLeft');
  }
  assert.notEqual(await e.inputValue(),old,id+' actual range change');
 };
 await loc('bgInput').setInputFiles(files[0]);await loc('fgInput').setInputFiles(files[1]);
 await page.waitForFunction(()=>document.getElementById('bgMeta').textContent.includes('GX-2012.png')&&document.getElementById('fgMeta').textContent.includes('SP-220.webp'));
 await group('import',[button('bgInput','背景照片選擇'),button('fgInput','前景照片選擇')]);
 const before=await snapshot();await page.locator('[data-mask-mode="sample"]').click();
 await source.scrollIntoViewIfNeeded();let b=await source.boundingBox();assert.ok(b);
 await source.click({position:{x:Math.round(b.width*.08),y:Math.round(b.height*.82)}});
 await loc('sampleText').getByText(/#ffffff/i).waitFor({timeout:10000});
 assert.notEqual(await snapshot(),before,'actual white background removal changes composite');
 await group('cutout',[mask('sample','點背景去背'),mask('erase','擦除'),mask('restore','還原')]);
 // Actual positioning: place the second device next to the original photo.
 await change('subjectWidth',80);await change('subjectHeight',83);await change('posX',79);await change('posY',51);
 await canvas.scrollIntoViewIfNeeded();await group('position',[['合成預覽畫布',canvas]]);
 await change('feather',2);await change('brightness',112);await change('warmth',10);await change('shadowOpacity',12);
 await group('edge-colour',[slider('feather','邊緣羽化'),slider('brightness','亮度'),slider('warmth','色溫'),slider('shadowOpacity','陰影濃度')]);
 await group('auto-blend',[button('btnAutoBlend','自動融入背景')]);
 await group('preview',[button('btnPreviewZoomIn','放大'),button('btnPreviewResetView','回到全圖'),['合成預覽畫布',canvas]]);
 await loc('btnPreviewZoomIn').click();assert.notEqual(await loc('previewZoomLabel').innerText(),'100%');await loc('btnPreviewResetView').click();assert.equal(await loc('previewZoomLabel').innerText(),'100%');
 await group('export',[button('btnExportPng','匯出 PNG'),button('btnExportJpg','匯出 JPG')]);
 const readDownload=async download=>{const stream=await download.createReadStream(),chunks=[];for await(const b of stream)chunks.push(b);return Buffer.concat(chunks)};
 let download=page.waitForEvent('download');await loc('btnExportPng').click();let file=await readDownload(await download);
 assert.equal(file.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(file.readUInt32BE(16),413);assert.equal(file.readUInt32BE(20),445);
 download=page.waitForEvent('download');await loc('btnExportJpg').click();file=await readDownload(await download);assert.equal(file.subarray(0,2).toString('hex'),'ffd8');
 // Optional operations use the SAME real foreground/background. Only the
 // actually completed local AI state is captured, never simulated success.
 await page.locator('[data-mask-mode="ai"]').click();await source.scrollIntoViewIfNeeded();b=await source.boundingBox();
 await source.click({position:{x:Math.round(b.width*.5),y:Math.round(b.height*.59)}});
 await page.waitForFunction(()=>/本機 AI (?:上次分割耗時約 |初始化失敗：|執行失敗：)/.test(document.getElementById('aiStatus').textContent),null,{timeout:90000});
 assert.equal(classifyPhotoAiStatus(await loc('aiStatus').textContent()),'complete','real foreground local AI completion');
 await group('ai',[mask('ai','AI 主體點選'),mask('ai-scribble','AI 塗抹/畫線'),button('aiStatus','本機 AI 分割完成狀態')]);
 await group('mask-tune',[button('btnAutoCut','智慧去背'),button('btnResetMask','恢復完整遮罩'),slider('threshold','顏色距離門檻'),slider('softness','邊緣柔化'),slider('brushSize','筆刷大小'),slider('brushSoftness','筆刷柔邊')]);
 await group('precise-position',[slider('subjectWidth','主體寬度'),slider('subjectHeight','主體高度'),slider('posX','水平位置'),slider('posY','垂直位置'),slider('rotate','旋轉'),slider('opacity','不透明度')]);
 await group('advanced-effect',[slider('edgeCleanup','去色邊'),slider('subjectBlur','主體模糊'),slider('contrast','對比'),slider('saturation','飽和度'),slider('shadowBlur','陰影模糊'),slider('shadowX','陰影水平偏移'),slider('shadowY','陰影垂直偏移'),slider('lightWrap','光包覆'),slider('wrapBlur','光包覆擴散'),slider('grain','全圖顆粒')]);
 await group('quick-adjust',[button('btnPreviewZoomOut','縮小'),button('btnPreviewFocusSubject','定位主體'),...([['brighter','更亮'],['darker','更暗'],['warmer','更暖'],['cooler','更冷'],['blendUp','融合+'],['blendDown','融合-']].map(([id,name])=>[name,page.locator('[data-blend-tweak="'+id+'"]')])),['還原融入前',page.locator('[data-blend-undo]')]]);
 await group('reset',[button('btnResetAdjustments','還原調整參數'),button('btnResetAll','全部重設')]);
 capture.finish();assert.deepEqual(egress,[]);assert.deepEqual(errors,[]);await context.close();
 console.log('Actual current public catalogue photo composition and export verified; no external app traffic');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
