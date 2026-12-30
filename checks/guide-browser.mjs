import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

// Actual guide DOM on the same real desktop / mobile WebKit engine, no new app data.
export async function verifyGuideBrowser(browser,site,mobile,mobileOpts,expectedFigures){
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  const file=path==='/sop/'?'sop/index.html':path==='/sop/guide.css'?'sop/guide.css':/^\/sop\/assets\/[a-z0-9-]+\.png$/.test(path)?path.slice(1):null;
  if(!file){res.writeHead(404);res.end();return;}
  try{res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'");res.setHeader('content-type',file.endsWith('.png')?'image/png':file.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8');res.end(readFileSync(resolve(site,file)));}
  catch{res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port,egress=[];
 let context;
 try{
  context=await browser.newContext({...mobileOpts,viewport:mobile?{width:375,height:664}:{width:1280,height:900}});
  await context.route('**/*',async route=>{
   if(route.request().url().startsWith(origin+'/'))await route.continue();
   else{egress.push('unexpected external request');await route.abort();}
  });
  const page=await context.newPage();
  await page.goto(origin+'/sop/');
  await page.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode()));});
  for(const width of mobile?[375,390,430]:[1280]){
   await page.setViewportSize({width,height:mobile?664:900});
   for(const mode of ['desktop','mobile']){await page.locator('.'+mode+'-mode-link').click();assert.equal(await page.locator('.mode-'+mode).isVisible(),true);assert.equal(await page.locator('.mode-'+(mode==='desktop'?'mobile':'desktop')).isVisible(),false);
   const result=await page.evaluate((mode)=>{
    const mistakes=[];const rect=(s)=>s.split(',').map(Number);
    const near=(a,b)=>Math.abs(a-b)<=1.0;
    const figures=[...document.querySelectorAll('.mode-'+mode+' figure[data-figure]')];let boxes=0;
    if(document.querySelector('.full-original')||document.body.textContent.includes('查看完整原始截圖'))mistakes.push('raw-link');
    if(document.documentElement.scrollWidth>innerWidth+1)mistakes.push('page-overflow');
    for(const step of document.querySelectorAll('.mode-'+mode+' .sop-step')){
     const names=[...step.querySelectorAll('h4.device-label')].map(e=>e.textContent.trim());
     if(names.join('|')!==(mode==='desktop'?'電腦操作':'手機操作'))mistakes.push('device-headings');
    }
    for(const f of figures){
     const id=f.dataset.figure,c=f.querySelector('.capture'),im=c.querySelector('img'),a=c.getBoundingClientRect(),b=im.getBoundingClientRect();
     const [x,y,w,h]=rect(c.dataset.crop),[sw,sh]=rect(c.dataset.source),scale=a.width/w;
     if(a.width<=0||a.height<=0||b.width<=0||b.height<=0||im.naturalWidth!==sw||im.naturalHeight!==sh||!near(a.height,h*scale)||!near(b.width,sw*scale)||!near(b.height,sh*scale)||!near(b.left,a.left-x*scale)||!near(b.top,a.top-y*scale))mistakes.push(id+':crop');
     if(a.width<Math.min(w,f.clientWidth)-1||a.left<0||a.right>innerWidth+.5||getComputedStyle(c).overflow!=='hidden')mistakes.push(id+':phone-readable');
     for(const r of c.querySelectorAll('.red-box')){
      const [rx,ry,rw,rh]=rect(r.dataset.rect),z=r.getBoundingClientRect(),style=getComputedStyle(r);
      if(!r.dataset.control||!r.dataset.number||!near(z.left,a.left+(rx-x)*scale)||!near(z.top,a.top+(ry-y)*scale)||!near(z.width,rw*scale)||!near(z.height,rh*scale))mistakes.push(id+':control-rect');
      if(parseFloat(style.outlineWidth)<4||style.outlineColor!=='rgb(240, 0, 32)'||style.display==='none'||style.visibility==='hidden'||z.left<a.left-.5||z.top<a.top-.5||z.right>a.right+.5||z.bottom>a.bottom+.5)mistakes.push(id+':red-visibility');
      // The numbered marker belongs to the frame corner and stays below its top edge.
      // Computed pseudo-element geometry checks the real painted badge offset.
      const marker=getComputedStyle(r,'::before'),mw=parseFloat(marker.width),mh=parseFloat(marker.height);
      const mt=new DOMMatrixReadOnly(marker.transform),ml=parseFloat(marker.left)+mt.e,mb=parseFloat(marker.top)+mt.f;
      if(!marker.content.includes(r.dataset.number)||!(mw>=9&&mw<=14&&mh>=9&&mh<=14)||
         !near(ml+(r.dataset.control==='本機 AI 分割完成狀態'?mw:mw/2),0)||!near(mb,0)||
         z.left+ml<a.left-0.5||z.top+mb<a.top-.5||z.left+ml+mw>a.right+.5||z.top+mb+mh>a.bottom+.5)mistakes.push(id+':numbered-marker-corner');
      boxes++;
     }
    }
    const overlaps=(a,b)=>a.left<b.right-.01&&a.right>b.left+.01&&a.top<b.bottom-.01&&a.bottom>b.top+.01;
    for(const f of [...figures,...document.querySelectorAll('.mode-'+mode+' .native-picker-shot')]){
     const native=f.classList.contains('native-picker-shot'),im=f.querySelector('img').getBoundingClientRect(),labels=[...f.querySelectorAll(native?'.native-picker-label':'.context-action')],marks=[...f.querySelectorAll(native?'.native-picker-box':'.red-box')];
     if(labels.length!==marks.length||!f.querySelector('.context-action-note'))mistakes.push('missing per-control action '+f.querySelector('img').getAttribute('src'));
     labels.forEach((l,i)=>{const t=l.getBoundingClientRect();if(t.left<im.left-.5||t.right>im.right+.5||t.top<im.top-.5||t.bottom>im.bottom+.5||marks.some((m,j)=>(native||i!==j)&&overlaps(t,m.getBoundingClientRect()))||labels.some((a,j)=>j!==i&&overlaps(t,a.getBoundingClientRect())))mistakes.push('overlapping local action '+l.textContent);});
    }
    if(document.querySelectorAll('.mode-'+mode+' .native-picker-shot').length!==(mode==='desktop'?4:0))mistakes.push('genuine file selection sequence missing');
    return {count:figures.length,boxes,mistakes,ids:figures.map(f=>f.dataset.figure)};
   },mode);
   assert.equal(result.count,await page.locator(".mode-"+mode+" figure[data-figure]").count());assert.ok(result.boxes>=result.count);
   assert.deepEqual(result.mistakes,[], 'actual guide geometry at '+width+'px '+mode);assert.equal(await page.locator('figure[data-figure]').count(),expectedFigures);
   console.log('Actual guide crop / named red controls',width,'px',result.count,'figures',result.boxes,'boxes');
   // One temporary visual review artifact, only guide crops, not repeat app screenshots.
   if(((mobile&&width===390)||(!mobile&&width===1280))&&process.env.SOP_GUIDE_CAPTURE_DIR){
    mkdirSync(process.env.SOP_GUIDE_CAPTURE_DIR,{recursive:true});
    for(const id of result.ids.filter(id=>id.startsWith(mobile?'mobile-':'desktop-'))){
     assert.match(id,/^(desktop|mobile)-[0-9]{2}-[0-9]{2}$/);
     const target=page.locator('[data-figure="'+id+'"]');
     await target.scrollIntoViewIfNeeded();
     await target.screenshot({path:resolve(process.env.SOP_GUIDE_CAPTURE_DIR,id+'.png'),scale:'css'});
    }
   }
   const link=page.locator('.mode-'+mode+' .guide-toc a').first();await link.click();await page.reload();assert.equal(await page.locator('.mode-'+mode).isVisible(),true);
   }
  }
  assert.deepEqual(egress,[],'guide made unexpected external request');
 }finally{await context?.close();await new Promise(r=>server.close(r));}
}
