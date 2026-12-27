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

test('illustrated SOP holds exact actual synthetic browser figures',()=>{
 const base=new URL('../site/',import.meta.url);
 const names=Object.entries({"01-import.png": "371a9d2344cad35346219bb3e87a8ca7507897e329c7c02187690c883522fe16", "02-cutout.png": "05759ec047fc963eee3112e3e5cb933d5682fadb5494d881b9d24c8875cb4e4c", "03-local-ai.png": "236a22f7fc00088cc6b3c5917db0c611a0e077b4d7962fec8f08420b41a260b6", "04-export.png": "e771bdc56d0773fd620c4c3c27ad12f057966322e2f268ed462499ff05ed29ae"});
 assert.equal(names.length,4);
 for(const [name,sha] of names){
  const bytes=readFileSync(new URL('sop/assets/'+name,base));
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16),1500);assert.equal(bytes.readUInt32BE(20),1050);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
  assert.ok(readFileSync(new URL('sop/index.html',base),'utf8').includes('src="assets/'+name+'"'));
 }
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

test('paired illustrated SOP has exact actual mobile and desktop figures with red boxes for every step',()=>{
 const root=new URL('../site/',import.meta.url),sop=readFileSync(new URL('sop/index.html',root),'utf8');
 const names={"mobile-01-import.png": "c17b8d8a3b93fd681f48b4c77a5d2aa6277d333843addd96ace725a5fa605afd", "mobile-02-cutout.png": "2eecad171e66f3e11dde8c38bca9992fe60d03cdfef275fa7a8b8a254e4af858", "mobile-02a-mask.png": "4ebbd8e625a90b5525879ca078ac5aea0f894d2dc1d2e4233aaa3d33633adff8", "mobile-03-local-ai.png": "0e018286a8d7a24d5447c6bb1d43f8007c0b6a9fe082a5444a3b5e805982d493", "mobile-04-export.png": "48128863047c0d8c0dada08f29b5f0cb3b20c6f4b6a4cad4fdc1843c9e8eab98"};
 const steps=[...sop.matchAll(/<section class="sop-step">([\s\S]*?)<\/section>/g)];
 assert.equal(steps.length,11);
 for(const [,step] of steps){
  assert.match(step,/電腦操作/);assert.match(step,/手機操作/);
  for(const [,figure] of step.matchAll(/<figure class="shot-panel"[^>]*>([\s\S]*?)<\/figure>/g))assert.match(figure,/class="red-box"/);
 }
 for(const [name,sha] of Object.entries(names)){
  const bytes=readFileSync(new URL('sop/assets/'+name,root));
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16),390);assert.equal(bytes.readUInt32BE(20),664);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
  assert.ok(sop.includes('src="assets/'+name+'"'));
 }
 assert.equal(readdirSync(new URL('sop/assets/',root)).filter(n=>n.endsWith('.png')).length,41);
});

test('original image crop and exact named control rectangles; reject old broad/no-name outline',()=>{
 const root=new URL('../site/',import.meta.url),sop=readFileSync(new URL('sop/index.html',root),'utf8');
 assert.ok(verifyGuideSource(sop,root,11,42).boxes>=44);
 assert.throws(()=>verifyGuideSource(sop.replace(/data-control="[^"]+"/,'data-control=""'),root,11,42));
 assert.throws(()=>verifyGuideSource(sop.replace(/data-rect="[^"]+"/,'data-rect="0,0,99999,99999"'),root,11,42));
 assert.throws(()=>verifyGuideSource(sop.replace('電腦操作','桌面版'),root,11,42));
});

test('exact paired appendix captures for every independently exercised named control',()=>{assert.equal(verifyContextSource(read('sop/index.html'),root,["AI 塗抹/畫線", "智慧去背", "恢復完整遮罩", "顏色距離門檻", "邊緣柔化", "筆刷大小", "筆刷柔邊", "主體寬度", "主體高度", "水平位置", "垂直位置", "旋轉", "不透明度", "邊緣羽化", "去色邊", "主體模糊", "亮度", "對比", "飽和度", "色溫", "陰影濃度", "陰影模糊", "陰影水平偏移", "陰影垂直偏移", "光包覆", "光包覆擴散", "全圖顆粒", "縮小", "放大", "回到全圖", "定位主體", "更亮", "更暗", "更暖", "更冷", "融合+", "融合-", "還原融入前", "還原調整參數", "全部重設"]),32);});

test('phone visual capture truthfully identifies each platform',()=>{const r=JSON.parse(read('sop/assets/context-mobile.json'));assert.equal(r.platform,'Android Chromium');assert.match(read('sop/index.html'),/手機畫面取自 iPhone WebKit 或 Android Chromium 390px 模擬/);assert.match(read('sop/index.html'),/實際手機畫面（圖1：Android Chromium、圖2：iPhone WebKit）/);});

test('main SOP is the actual complete photo workflow with paired operation frames',()=>{
 const sop=read('sop/index.html');assert.ok(verifyGuideWorkflow(sop));
 assert.throws(()=>verifyGuideWorkflow(sop.replace('步驟 3：調整主體位置與比例','步驟 3：按鈕說明')));
 assert.throws(()=>verifyGuideWorkflow(sop.replaceAll('data-control="回到全圖"','data-control="其他"')));
});
