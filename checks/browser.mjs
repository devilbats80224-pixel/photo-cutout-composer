import assert from 'node:assert/strict';
import {verifyPhotoAppendix} from './photo-appendix.mjs';
import { verifyGuideBrowser } from './guide-browser.mjs';
import { verifyResponsiveApp } from './responsive-browser.mjs';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium, webkit, devices } from 'playwright';
import { classifyPhotoAiStatus } from './ai-status.mjs';
import {buildHosted} from './hosted-shell.mjs';
const site=fileURLToPath(new URL('../site/',import.meta.url));
const html=readFileSync(resolve(site,'index.html'));
const hosted=buildHosted(html.toString('utf8'));
let staticReads=0;
const server=createServer((req,res)=>{if(req.url==='/'||req.url==='/index.html'){res.setHeader('content-type','text/html; charset=utf-8');res.end(hosted);}else if(req.url==='/offline.html'&&req.method==='GET'){staticReads++;res.setHeader('content-type','text/html; charset=utf-8');res.end(html);}else{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const egress=[],browserErrors=[];
const capture=process.env.SOP_CAPTURE_DIR;
const android=process.env.SOP_ANDROID==='1';
const ios=process.env.SOP_MOBILE==='1';
assert.ok(!(android&&ios));
const mobile=android||ios;
const device=android?'android':ios?'ios':'desktop';
const mobileOpts=android?{...devices['Pixel 7'],...(process.env.SOP_APPENDIX_CAPTURE_DIR?{viewport:{width:390,height:844}}:{})}:ios?{...devices['iPhone 13']}:{ };
let browser;
async function shot(page,name){if(capture){mkdirSync(capture,{recursive:true});await page.screenshot({path:resolve(capture,(mobile?'mobile-':'')+name),scale:mobile?'css':'device'});}}
async function synthetic(page,kind){
 const data=await page.evaluate(kind=>{
  const c=document.createElement('canvas');c.width=kind==='bg'?320:160;c.height=kind==='bg'?210:140;
  const x=c.getContext('2d');
  x.fillStyle=kind==='bg'?'#d8eaf1':'#ffffff';x.fillRect(0,0,c.width,c.height);
  if(kind==='bg'){x.fillStyle='#a8c6d6';x.fillRect(0,150,c.width,60);}
  else {x.fillStyle='#d96635';x.beginPath();x.ellipse(80,70,34,43,0,0,Math.PI*2);x.fill();x.fillStyle='#f9d48c';x.fillRect(65,43,30,10);}
  return c.toDataURL('image/png').split(',')[1];
 },kind);
 return {name:kind+'-synthetic.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')};
}
async function readDownload(download){const stream=await download.createReadStream();const a=[];for await(const b of stream)a.push(b);return Buffer.concat(a);}
try{
 browser=await (ios?webkit:chromium).launch({headless:true});
 console.log('Browser device',android?'Android Pixel 7 emulated Chromium':ios?'iPhone 13 emulated WebKit':'desktop Chromium',browser.version());
 const context=await browser.newContext({...mobileOpts,...(mobile?{}:{viewport:{width:1500,height:1050}}),acceptDownloads:true});
 await context.route('**/*',async route=>{
  const u=route.request().url();
  if(u.startsWith(base+'/')||u.startsWith('blob:')||u.startsWith('data:')||u.startsWith('file:'))await route.continue();
  else{egress.push('unexpected external request');await route.abort();}
 });
 const page=await context.newPage();page.on('pageerror',()=>browserErrors.push('pageerror'));
 await page.goto(base+'/');
 assert.equal(await page.locator('a[href="offline.html"]').getAttribute('download'),'');
 assert.equal(await page.evaluate(()=>fetch('/unauthorized').then(()=>false,()=>true)),true,'offline guard must still refuse ordinary same-origin HTTP');
 await page.locator('#bgInput').setInputFiles(await synthetic(page,'bg'));
 await page.locator('#fgInput').setInputFiles(await synthetic(page,'fg'));
 await page.waitForFunction(()=>document.querySelector('#bgMeta').textContent.includes('bg-synthetic.png')&&document.querySelector('#fgMeta').textContent.includes('fg-synthetic.png'));
 if(mobile)await page.locator('#fgInput').scrollIntoViewIfNeeded();
 await shot(page,'01-import.png');
 await page.locator('[data-mask-mode="sample"]').click();
 const source=page.locator('#sourceCanvas');await source.scrollIntoViewIfNeeded();let box=await source.boundingBox();assert.ok(box&&box.width>0&&box.height>0);
 await source.click({position:{x:Math.round(box.width*.08),y:Math.round(box.height*.82)}});
 await page.locator('#sampleText').getByText(/#ffffff/i).waitFor({timeout:10000});
 if(mobile){await page.locator('#sampleText').scrollIntoViewIfNeeded();await shot(page,'02a-mask.png');}
 await page.locator('#compositeCanvas').scrollIntoViewIfNeeded();
 await shot(page,'02-cutout.png');
 // Exercise actual embedded WASM/model on synthetic object, no mock network/model or success status.
 await page.locator('[data-mask-mode="ai"]').click();
 await source.scrollIntoViewIfNeeded();box=await source.boundingBox();
 await source.click({position:{x:Math.round(box.width*.50),y:Math.round(box.height*.50)}});
 try{
  await page.waitForFunction(()=>{const s=document.getElementById('aiStatus').textContent;return s.startsWith('本機 AI 上次分割耗時約 ')||s.startsWith('本機 AI 初始化失敗：')||s.startsWith('本機 AI 執行失敗：');},{},{timeout:90000});
 }catch(error){
  if(error?.name!=='TimeoutError')throw error;
  assert.fail('Expected actual embedded AI within original 90s; first observed stage: '+classifyPhotoAiStatus(await page.locator('#aiStatus').textContent()));
 }
 assert.equal(classifyPhotoAiStatus(await page.locator('#aiStatus').textContent()),'complete','Actual embedded AI must finish, not merely initialize');
 assert.equal(staticReads,1,'Fixed same-origin offline asset must be fetched only once');
 assert.equal(await page.locator('#hostedAiState').textContent(),'本機 AI 資產已載入');
 if(mobile)await page.locator('#aiStatus').scrollIntoViewIfNeeded();
 await shot(page,'03-local-ai.png');
 await page.locator('#btnAutoBlend').click();
 const pngPromise=page.waitForEvent('download');await page.locator('#btnExportPng').click();
 const png=await readDownload(await pngPromise);
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(png.readUInt32BE(16),320);assert.equal(png.readUInt32BE(20),210);
 const jpgPromise=page.waitForEvent('download');await page.locator('#btnExportJpg').click();
 const jpg=await readDownload(await jpgPromise);assert.equal(jpg.subarray(0,2).toString('hex'),'ffd8');
 if(mobile)await page.locator('#btnExportPng').scrollIntoViewIfNeeded();
 await shot(page,'04-export.png');
 assert.deepEqual(egress,[]);assert.deepEqual(browserErrors,[]);
 await verifyPhotoAppendix(page,site,mobile,synthetic);
 if(mobile)await verifyResponsiveApp(page,'photo',device);
 await context.close();
 const offline=await browser.newContext({...mobileOpts,...(mobile?{}:{viewport:{width:950,height:800}}),offline:!ios});
 // WebKit 26 headless cannot navigate a local file while Playwright offline emulation is enabled.
 // Keep ALL network schemes denied from the start; then emulate offline after actual local-file load.
 const offlineEgress=[];
 if(ios)await offline.route('**/*',async route=>{const u=route.request().url();if(u.startsWith('file:')||u.startsWith('blob:')||u.startsWith('data:'))await route.continue();else{offlineEgress.push('blocked');await route.abort();}});
 const standalone=await offline.newPage();await standalone.goto(pathToFileURL(resolve(site,'index.html')).href);
 await standalone.locator('#fgInput').waitFor({state:'visible'});
 await standalone.locator('#fgInput').setInputFiles(await synthetic(standalone,'fg'));
 await standalone.waitForFunction(()=>/fg-synthetic\.png|前景圖讀取失敗/.test(document.getElementById('fgMeta').textContent));
 assert.ok((await standalone.locator('#fgMeta').innerText()).includes('fg-synthetic.png'),'actual local single-file image decode');
 assert.deepEqual(offlineEgress,[],'local single-file made an external request');
 if(mobile){
  // WebKit emulation also rejects local blob image loads; network-denied file import above is real,
  // then offline emulation must permit actual manipulation of the loaded canvas.
  await offline.setOffline(true);
  await standalone.locator('[data-mask-mode="sample"]').click();
  const canvas=standalone.locator('#sourceCanvas');await canvas.scrollIntoViewIfNeeded();
  const box=await canvas.boundingBox();assert.ok(box&&box.width>0&&box.height>0);
  await canvas.click({position:{x:Math.round(box.width*.08),y:Math.round(box.height*.82)}});
  await standalone.locator('#sampleText').getByText(/#ffffff/i).waitFor({timeout:10000});
 }
 assert.deepEqual(offlineEgress,[],'standalone image interaction made an external request');
 await offline.close();
 await verifyGuideBrowser(browser,site,mobile,mobileOpts,35);
 console.log('Actual synthetic photo import, sample cutout, embedded local AI, PNG/JPG export and offline single file PASS');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
