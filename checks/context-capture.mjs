import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
// Each photo shows one genuinely visible application state. Related marks share
// the frame when visible together; an actual scroll creates a separate section.
export function contextualCapture(page,site,device,realSource=null){
 const dir=process.env.SOP_CONTEXT_CAPTURE_DIR,records=[];
 const group=async(name,targets)=>{
  if(!dir)return;
  assert.match(name,/^[a-z0-9-]+$/);const pending=[...targets];
  while(pending.length){
   const [first,locator]=pending[0];await locator.waitFor({state:'visible'});await locator.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const marks=[];
   for(const [control,target] of [...pending]){
    assert.equal(await target.count(),1);
    const rect=await target.evaluate(e=>{
     let r=e.getBoundingClientRect();const vw=innerWidth,vh=innerHeight;
     if(r.width>vw-16){
      if(['INPUT','SELECT','TEXTAREA'].includes(e.tagName))r={left:r.left,right:Math.min(r.right,r.left+Math.min(320,vw-12)),top:r.top,bottom:r.bottom};
      else{const range=document.createRange();range.selectNodeContents(e);const t=range.getBoundingClientRect();if(t.width>0&&t.width<vw-16&&t.height>0)r=t;}
     }
     const l=Math.floor(r.left-3),t=Math.floor(r.top-3),rr=Math.ceil(r.right+3),b=Math.ceil(r.bottom+3);
     if(l<0||t<0||rr>vw||b>vh||rr-l<7||b-t<7)return null;
     const cx=(l+rr)/2,cy=(t+b)/2,hit=document.elementFromPoint(cx,cy);
     if(!hit||!(e.contains(hit)||hit.contains(e)))return null;
     return [l,t,rr-l,b-t];
    });
    if(rect){marks.push({control,rect});pending.splice(pending.findIndex(v=>v[0]===control),1);}
   }
   assert.ok(marks.some(v=>v.control===first),'actual visible source control '+first);
   const filename='context-'+device+'-'+name+'-'+String(records.length+1).padStart(2,'0')+'.png';
   mkdirSync(dir,{recursive:true});const bytes=await page.screenshot({path:resolve(dir,filename),scale:'css',animations:'disabled'});
   const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
   for(const {rect:[x,y,w,h]} of marks)assert.ok(x>=0&&y>=0&&x+w<=width&&y+h<=height);
   records.push({filename,state:name,width,height,marks,sha256:createHash('sha256').update(bytes).digest('hex')});
  }
 };
 const finish=()=>{if(!dir)return;assert.ok(records.length);writeFileSync(resolve(dir,'context-'+device+'.json'),JSON.stringify({...(realSource?{realSource}:{syntheticOnly:true}),platform:process.env.SOP_ANDROID==='1'?'Android Chromium':process.env.SOP_MOBILE==='1'?'iPhone WebKit':'desktop Chromium',appHash:createHash('sha256').update(readFileSync(resolve(site,'index.html'))).digest('hex'),records},null,2)+'\n');};
 return {group,finish};
}
