import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
// Actual source-control crop on isolated synthetic pages only. No new app code or data.
export function appendixCapture(page,site,device){
 const dir=process.env.SOP_APPENDIX_CAPTURE_DIR, records=[];
 const capture=async(name,control,locator)=>{
  assert.match(name,/^[a-z0-9-]+$/);assert.ok(control&&typeof control==='string');
  await locator.waitFor({state:'visible'});assert.equal(await locator.count(),1);
  if(!dir)return;
  await locator.scrollIntoViewIfNeeded();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const g=await locator.evaluate(e=>{
   let r=e.getBoundingClientRect();const vw=innerWidth,vh=innerHeight;
   // Use exact printed label for controls whose empty background spans the page.
   if(r.width>vw-16||r.width>470){const range=document.createRange();range.selectNodeContents(e);const text=range.getBoundingClientRect();if(text.width>0&&text.width<Math.min(vw-16,470)&&text.height>0)r=text;}
   const l=Math.max(2,Math.floor(r.left-3)),t=Math.max(2,Math.floor(r.top-3)),rr=Math.min(vw-2,Math.ceil(r.right+3)),bb=Math.min(vh-2,Math.ceil(r.bottom+3));
   if(rr-l<7||bb-t<7||rr-l>Math.min(vw,500))return null;
   const w=Math.min(vw,Math.max(Math.min(vw,350),rr-l+44)),h=Math.min(vh,Math.max(170,bb-t+100));
   const x=Math.max(0,Math.min(vw-w,Math.floor((l+rr-w)/2))),y=Math.max(0,Math.min(vh-h,Math.floor((t+bb-h)/2)));
   return {clip:{x,y,width:w,height:h},rect:[l-x,t-y,rr-l,bb-t]};
  });
  assert.ok(g,'exact visible control crop '+name);
  const filename='appendix-'+device+'-'+name+'.png';mkdirSync(dir,{recursive:true});
  const bytes=await page.screenshot({path:resolve(dir,filename),clip:g.clip,scale:'css',animations:'disabled'});
  const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
  assert.deepEqual([width,height],[g.clip.width,g.clip.height]);assert.ok(g.rect[0]+g.rect[2]<=width&&g.rect[1]+g.rect[3]<=height);
  records.push({filename,control,width,height,rect:g.rect,sha256:createHash('sha256').update(bytes).digest('hex')});
 };
 const group=async(name,items)=>{
  assert.ok(items.length&&items.length<=6);
  for(const [control,locator] of items){assert.ok(control);await locator.waitFor({state:'visible'});assert.equal(await locator.count(),1);}
  if(!dir)return;
  await items[0][1].evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const viewport=await page.evaluate(()=>({w:innerWidth,h:innerHeight}));const rects=[];
  for(const [control,locator] of items){const r=await locator.evaluate(e=>{const r=e.getBoundingClientRect();return {l:Math.floor(r.left-2),t:Math.floor(r.top-2),r:Math.ceil(r.right+2),b:Math.ceil(r.bottom+2)};});rects.push({control,...r});}
  const l=Math.min(...rects.map(r=>r.l)),t=Math.min(...rects.map(r=>r.t)),r=Math.max(...rects.map(r=>r.r)),b=Math.max(...rects.map(r=>r.b));
  if(l<0||t<0||r>viewport.w||b>viewport.h||r-l>Math.min(500,viewport.w)||b-t>390){for(let i=0;i<items.length;i++)await capture(name+'-'+(i+1),...items[i]);return;}
  const width=Math.min(viewport.w,Math.max(350,r-l+24)),height=Math.min(viewport.h,Math.max(170,b-t+54));
  const x=Math.max(0,Math.min(viewport.w-width,Math.floor((l+r-width)/2))),y=Math.max(0,Math.min(viewport.h-height,Math.floor((t+b-height)/2)));
  const filename='appendix-'+device+'-'+name+'.png';mkdirSync(dir,{recursive:true});
  const bytes=await page.screenshot({path:resolve(dir,filename),clip:{x,y,width,height},scale:'css',animations:'disabled'});
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[width,height]);
  const marks=rects.map(z=>({control:z.control,rect:[z.l-x,z.t-y,z.r-z.l,z.b-z.t]}));
  assert.ok(marks.every(z=>z.rect[0]>=0&&z.rect[1]>=0&&z.rect[0]+z.rect[2]<=width&&z.rect[1]+z.rect[3]<=height));
  records.push({filename,width,height,marks,sha256:createHash('sha256').update(bytes).digest('hex')});
 };
 const finish=()=>{if(!dir)return;assert.ok(records.length);writeFileSync(resolve(dir,'appendix-'+device+'.json'),JSON.stringify({syntheticOnly:true,platform:process.env.SOP_ANDROID==='1'?'Android Chromium':process.env.SOP_MOBILE==='1'?'iPhone WebKit':'desktop Chromium',appHash:createHash('sha256').update(readFileSync(resolve(site,'index.html'))).digest('hex'),records},null,2)+'\n');};
 return {capture,group,finish};
}
