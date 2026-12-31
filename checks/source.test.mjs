import {fabhubPriorHtml} from "./fabhub-provenance.mjs";
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {verifyContextSource} from './context-source.mjs';
import { verifyGuideSource, verifyGuideWorkflow } from './guide-source.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { classifyPhotoAiStatus } from './ai-status.mjs';
const root=new URL('../site/',import.meta.url);
const read=name=>readFileSync(new URL(name,root),'utf8');
const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
test('one self-contained HTML, exact pinned local MediaPipe model and runtime',()=>{
 const start=html.indexOf('id="localAiAssets">')+'id="localAiAssets">'.length;
 const end=html.indexOf('</script>',start);
 const assets=JSON.parse(html.slice(start,end));
 const expected={
 visionModuleBase64:[137160,'de83c48ff329717a27aeb528d5ef5f47f077c628a5302dc483aca5b513e7464b'],
 wasmLoaderBase64:[204669,'9f8fc960e363f0fb2f42f7937b97ae9cf9a5630490f71031fa90caa9bb121938'],
 wasmBinaryBase64:[10647962,'924274fcd5ac8985f6570a8573e7971b7bd2d580ba1b8f3beb0ba8f95db6347c'],
 modelBase64:[6227884,'e24338a717c1b7ad8d159666677ef400babb7f33b8ad60c4d96db4ecf694cd25']};
 assert.deepEqual(Object.keys(assets),Object.keys(expected));
 for(const [key,[n,sha]] of Object.entries(expected)){
  const b=Buffer.from(assets[key],'base64');assert.equal(b.length,n);
  assert.equal(createHash('sha256').update(b).digest('hex'),sha);
 }
 assert.ok(html.includes('Apache License')&&html.includes('MagicTouch v1'));
 assert.doesNotMatch(html,/<script\b[^>]*\bsrc=/i);
 const without=html.slice(0,start)+html.slice(end);
 assert.doesNotMatch(without,/data:image\/[^;]+;base64,/i);
 const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>!m[1].includes('application/json'));
 assert.ok(scripts.length>=1);
 for(const m of scripts)assert.doesNotThrow(()=>new vm.Script(m[2]));
 for(const id of ['bgInput','fgInput','sourceCanvas','compositeCanvas','btnExportPng','btnExportJpg'])assert.ok(html.includes('id="'+id+'"'));
});

test('published guide uses only current public catalogue original photos and actual browser receipts',()=>{
 const receipt=JSON.parse(read('sop/assets/real-photo-guide-receipt.json'));
 assert.equal(receipt.schema,'actual-public-catalogue-photo-guide-v1');
 assert.equal(receipt.source.repo,'devilbats80224-pixel/gas-detector-app');
 assert.equal(receipt.source.commit,'59bcf8b5e89b9f9f2a4c720583979c040f1be98a');
 assert.equal(receipt.source.sourceSHA,'d92c8f206a153793821f9853291bf2c2983ce2ca6bd2426c7d4ce987368a3ab6');
 assert.deepEqual(receipt.source.photos.map(p=>[p.name,p.sha256,p.bytes,p.width,p.height]),[
  ['GX-2012.png','3d2b0d285e88dc74b0b6559d4a214e17e9e4339515d5ef9f435e757e9a23e39d',79073,413,445],
  ['SP-220.webp','387b6c2a8410d5283037b0824e9ae0a3aeac5943afab130dce59b2d4899f8567',10112,1000,1000]
 ]);
 assert.deepEqual([receipt.desktop.run,receipt.desktop.head,receipt.desktop.frames],[52135364609,'c77508735ad508950cefa4a8b67ca282414a6cc7',16]);
 assert.deepEqual([receipt.mobile.run,receipt.mobile.head,receipt.mobile.frames],[52135177416,'41fbca694dd611a81c9c644cfd7f9cf2c08d1df3',19]);
 const files=[];
 for(const d of ['desktop','mobile']){
  const m=JSON.parse(read('sop/assets/context-'+d+'.json'));assert.deepEqual(m.realSource,receipt.source);assert.ok(!Object.hasOwn(m,'syntheticOnly'));assert.equal(m.records.length,receipt[d].frames);
  for(const e of m.records)files.push(e.filename);
 }
 assert.equal(new Set(files).size,35);
 assert.deepEqual(readdirSync(new URL('sop/assets/',root)).filter(n=>n.endsWith('.png')).sort(),[...files,...["actual-picker-bginput-native.png", "actual-picker-bginput-result.png", "actual-picker-fginput-native.png", "actual-picker-fginput-result.png"]].sort(),'old synthetic guide images cannot be published');
 assert.doesNotMatch(read('sop/index.html'),/synthetic|TEST|DEMO|合成圖形/i);
});

test('AI browser refusal diagnostics classify exact terminal states without leaking error details',()=>{
 assert.equal(classifyPhotoAiStatus('本機 AI 上次分割耗時約 461 ms。'),'complete');
 assert.equal(classifyPhotoAiStatus('本機 AI 初始化中。第一次需等待。'),'initializing');
 assert.equal(classifyPhotoAiStatus('本機 AI 已就緒。'),'ready');
 assert.equal(classifyPhotoAiStatus('本機 AI 資產已內嵌。'),'not-started');
 assert.equal(classifyPhotoAiStatus('本機 AI 執行失敗：WebGL unavailable private path'),'execute-failed-graphics');
 assert.equal(classifyPhotoAiStatus('本機 AI 初始化失敗：WebAssembly decoder'), 'init-failed-wasm');
 assert.equal(classifyPhotoAiStatus('本機 AI 執行失敗：blob:private path'),'execute-failed-module');
 assert.equal(classifyPhotoAiStatus('本機 AI 執行失敗：other private path'),'execute-failed-other');
 assert.equal(classifyPhotoAiStatus('unknown 本機 AI 上次分割耗時約 fake'),'unknown');
});

test('paired illustrated SOP has exact actual current mobile and desktop figures with red boxes for every step',()=>{
 const sop=read('sop/index.html');assert.equal(verifyGuideSource(sop,root,11,35).boxes,104);
});

test('original image crop and exact named control rectangles; reject old broad/no-name outline',()=>{
 const root=new URL('../site/',import.meta.url),sop=readFileSync(new URL('sop/index.html',root),'utf8');
 assert.ok(verifyGuideSource(sop,root,11,35).boxes===104);
 assert.throws(()=>verifyGuideSource(sop.replace(/data-control="[^"]+"/,'data-control=""'),root,11,35));
 assert.throws(()=>verifyGuideSource(sop.replace(/data-rect="[^"]+"/,'data-rect="0,0,99999,99999"'),root,11,35));
 assert.throws(()=>verifyGuideSource(sop.replace('電腦操作','桌面版'),root,11,35));
});

test('actual real-photo capture receipt covers all named primary and optional controls',()=>{assert.equal(verifyContextSource(read('sop/index.html'),root,["背景照片選擇", "前景照片選擇", "點背景去背", "擦除", "還原", "合成預覽畫布", "邊緣羽化", "亮度", "色溫", "陰影濃度", "自動融入背景", "放大", "回到全圖", "合成預覽畫布", "匯出 PNG", "匯出 JPG", "AI 主體點選", "AI 塗抹/畫線", "本機 AI 分割完成狀態", "智慧去背", "恢復完整遮罩", "顏色距離門檻", "邊緣柔化", "筆刷大小", "筆刷柔邊", "主體寬度", "主體高度", "水平位置", "垂直位置", "旋轉", "不透明度", "去色邊", "主體模糊", "對比", "飽和度", "光包覆", "陰影模糊", "陰影水平偏移", "陰影垂直偏移", "光包覆擴散", "全圖顆粒", "縮小", "定位主體", "更亮", "更暗", "更暖", "更冷", "融合+", "融合-", "還原融入前", "還原調整參數", "全部重設"]),35);});
test('phone visual capture identifies actual Android engine',()=>{const r=JSON.parse(read('sop/assets/context-mobile.json'));assert.equal(r.platform,'Android Chromium');assert.match(read('sop/index.html'),/手機畫面使用 390px Android 模擬/);});

test('main SOP is the actual complete photo workflow with paired operation frames',()=>{
 const sop=read('sop/index.html');assert.ok(verifyGuideWorkflow(sop));
 assert.throws(()=>verifyGuideWorkflow(sop.replace('<h3>調整主體位置與比例</h3>','<h3>按鈕說明</h3>')));
 assert.throws(()=>verifyGuideWorkflow(sop.replaceAll('data-control="回到全圖"','data-control="其他"')));
 assert.throws(()=>verifyGuideWorkflow(sop.replace('明暗差','明暗')));
 assert.throws(()=>verifyGuideWorkflow(sop.replace('只改變預覽視角','更改輸出尺寸')));
});


// FabHub: app identity and exact icon assets; preserve existing source-only guide provenance.
test("FabHub home screen icons match portal, and app payload stays byte-identical",async()=>{const F=await import("node:fs/promises"),A=await import("node:assert/strict"),C=await import("node:crypto");const sha=x=>C.createHash("sha256").update(x).digest("hex"),root="site/";const entries={"index.html":"ecf07f03291d744946bb5928d42f46beb5052109e20d8024341e64c54ef5ba72"},spec={"180":{"path":"fabhub-icon-180.png","sha":"1003b269b0f4e386f1994c45a80e55832f678c4ef2c600c9e0216aea9a1f7de2","purpose":"any"},"192":{"path":"fabhub-icon-192.png","sha":"48e533df6942a5a60a3881c7e1a6937712ffd2ad304ee464d1ab8ed6792c6db7","purpose":"any"},"512":{"path":"fabhub-icon-512.png","sha":"b7b3d5f5f8399e68d43426ad3bba57dc45dd318e3213d73de75e8cdc905ff75e","purpose":"any maskable"}},expectedIdentity={"name":"照片去背合成助手","short_name":"照片去背","start_url":"./","scope":"./","display":"browser"};const manifest=JSON.parse(await F.readFile(root+"manifest.webmanifest","utf8"));const {icons,...identity}=manifest;A.deepEqual(identity,expectedIdentity);A.deepEqual(icons,[...["192","512"].map(s=>({src:"./"+spec[s].path,sizes:s+"x"+s,type:"image/png",purpose:spec[s].purpose}))]);for(const [size,item] of Object.entries(spec)){const b=await F.readFile(root+item.path);A.equal(sha(b),item.sha);A.equal(b.readUInt32BE(16),Number(size));A.equal(b.readUInt32BE(20),Number(size));}for(const [entry,digest] of Object.entries(entries)){const html=await F.readFile(root+entry,"utf8");A.equal(sha(fabhubPriorHtml(html,entry)),digest);A.equal((html.match(/rel="apple-touch-icon" sizes="180x180" href="\.\/fabhub-icon-180\.png"/g)||[]).length,1);A.equal((html.match(/rel="icon" type="image\/png" sizes="192x192" href="\.\/fabhub-icon-192\.png"/g)||[]).length,1);A.match(html,/rel=["']manifest["']/i);}});

test('each screenshot has its own numbered red instruction at each exact control',()=>{
 const guide=read('sop/index.html'),css=read('sop/guide.css');
 const receipt=JSON.parse(readFileSync(new URL('./action-annotation-receipt.json',import.meta.url),'utf8'));
 const sources=['desktop','mobile'].flatMap(d=>JSON.parse(read('sop/assets/context-'+d+'.json')).records);
 for(const record of sources){
  const figure=[...guide.matchAll(/<figure class="shot-panel"[\s\S]*?<\/figure>/g)].map(m=>m[0]).find(f=>f.includes('assets/'+record.filename));
  assert.ok(figure,record.filename);
  const labels=[...figure.matchAll(/<span class="context-action ([^"]+)">(.*?)<\/span>/g)];
  assert.equal(labels.length,record.marks.length,record.filename+' local action count');
  assert.match(figure,/<p class="context-action-note">[^<]+<\/p>\s*<\/figure>/);
  for(const [i,mark] of record.marks.entries()){
   const z=receipt.find(r=>r.file===record.filename&&r.number===i+1);assert.ok(z,record.filename);
   assert.match(labels[i][2],/^\d+\. /);assert.match(labels[i][2],/[\u3400-\u9fff]/);
   assert.ok(css.includes('.'+labels[i][1]+'{'));
   const [x,y,w,h]=mark.rect,[a,b,c,d]=z.pixels;
   const gap=Math.max(0,x-a-c,a-x-w)+Math.max(0,y-b-d,b-y-h);
   if(gap>9){const cl=labels[i][1].replace('context-callout','context-leader');assert.ok(figure.includes(cl)&&css.includes('.'+cl+'{'),record.filename+' label not directly connected to control');}
  }
 }
});

test('real native dialog and selected-file result each have pinned screenshots and directly adjacent red labels',()=>{
 const guide=read('sop/index.html'),css=read('sop/guide.css'),receipt=JSON.parse(read('sop/assets/native-picker-receipt.json'));
 assert.equal(receipt.actualNativeChooser,true);assert.equal(receipt.productionWrites,false);assert.equal(receipt.privateFilesRead,false);
 assert.equal(receipt.publicPresentation.length,4);
 for(const q of receipt.publicPresentation){
  const bytes=readFileSync(new URL('sop/assets/'+q.name,root));assert.equal(createHash('sha256').update(bytes).digest('hex'),q.sha256);
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],q.dimensions);
  const figure=[...guide.matchAll(/<figure class="native-picker-shot">[\s\S]*?<\/figure>/g)].map(x=>x[0]).find(x=>x.includes('assets/'+q.name));assert.ok(figure,q.name);
  assert.equal((figure.match(/class="native-picker-label /g)||[]).length,q.labels.length);
  for(const [i,l] of q.labels.entries()){assert.ok(figure.includes(l.text.replace(/^\d+\. /,'')));const [x,y,w,h]=l.rect,[a,b]=l.position;assert.ok(x>=0&&y>=0&&x+w<=q.dimensions[0]+1&&y+h<=q.dimensions[1]+1);assert.ok(Math.max(0,x-a,a-x-w)+Math.max(0,y-b,b-y-h)<80,q.name+' detached label');}
  assert.match(figure,/<p class="context-action-note">[^<]+<\/p>/);
 }
});

import {buildHosted} from './hosted-shell.mjs';
test('hosted shell excludes large AI payload while complete offline source remains identical',()=>{
 const hosted=buildHosted(html);
 const from=hosted.indexOf('id="localAiAssets">')+'id="localAiAssets">'.length;
 assert.equal(Object.keys(JSON.parse(hosted.slice(from,hosted.indexOf('</script>',from)))).length,0,'hosted shell must not embed model payload');
 assert.match(hosted,/href="offline\.html" download/);
 assert.ok(hosted.includes('credentials:"omit"')&&hosted.includes('redirect:"error"'));
 assert.ok(hosted.includes('本機 AI 資產正在背景載入'));
 assert.ok(html.includes('visionModuleBase64'));
});
