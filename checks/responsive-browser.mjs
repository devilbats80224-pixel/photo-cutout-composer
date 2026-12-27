import assert from 'node:assert/strict';

async function viewportProof(page,width,height,stage,modalSelector=null){
 const r=await page.evaluate(({width,height,modalSelector})=>{
  const d=document.documentElement,rect=e=>e.getBoundingClientRect(),modal=modalSelector?document.querySelector(modalSelector):null;
  const outside=[...document.querySelectorAll('body *')].filter(e=>{
   const b=rect(e);if(!b.width||!b.height||b.right<=width+1)return false;
   for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){
    const s=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(s.overflowX)&&rect(p).right<=width+1)return false;
   }
   return true;
  }).slice(0,6).map(e=>({tag:e.tagName,id:e.id||'',right:Math.round(rect(e).right),width:Math.round(rect(e).width)}));
  const b=modal?rect(modal):null;
  return {client:d.clientWidth,scroll:d.scrollWidth,inner:innerWidth,visual:visualViewport?.width??innerWidth,
   modal:b?{left:b.left,right:b.right,width:b.width,top:b.top,bottom:b.bottom,height:b.height}:null,outside};
 },{width,height,modalSelector});
 assert.ok(r.client<=width+1&&r.scroll<=width+1&&r.inner<=width+1&&r.visual<=width+1,
  JSON.stringify({stage,expectedWidth:width,actual:r}));
 if(modalSelector)assert.ok(r.modal&&r.modal.left>=-1&&r.modal.right<=width+1&&r.modal.width>0,
  JSON.stringify({stage,expectedWidth:width,actual:r}));
}
async function size(page,selector,width){
 const loc=page.locator(selector);await loc.waitFor({state:'visible'});
 const b=await loc.boundingBox();assert.ok(b&&b.x>=-1&&b.x+b.width<=width+1&&b.width>0,
  JSON.stringify({selector,expectedWidth:width,box:b?{x:b.x,width:b.width}:null}));
}
export async function verifyResponsiveApp(page,kind,device){
 assert.ok(['ios','android'].includes(device));
 const ua=await page.evaluate(()=>navigator.userAgent);
 assert.ok(device==='ios'?/iPhone/.test(ua)&&/Safari/.test(ua):/Android/.test(ua)&&/Chrome/.test(ua),'actual emulated device user agent');
 if(kind==='f20'&&await page.locator('#settingsModal').isVisible())await page.locator('#cancelSettingsBtn').click();
 const title=kind==='f20'?await page.locator('#appTitle').innerText():null;
 for(const [width,height] of [[320,640],[375,667],[390,844],[430,932],[844,390]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  if(kind==='f20'){
   await page.locator('#openSettingsBtn').click();await page.locator('#settingsModal').waitFor({state:'visible'});
   await page.locator('#titleInput').fill('合成寬度'+width);
   await size(page,'#titleInput',width);await size(page,'#saveSettingsBtn',width);
   await viewportProof(page,width,height,'F20 settings','#settingsModal .modal-card');
   await page.locator('#cancelSettingsBtn').click();assert.equal(await page.locator('#appTitle').innerText(),title);
   await page.locator('#viewerFrame').waitFor({state:'visible'});await size(page,'#viewerFrame',width);
  }else if(kind==='detector'||kind==='leak'){
   await page.locator('#q1').fill('TEST-GAS');await page.locator('#btnSearch').click();
   assert.ok((await page.locator('#resultGas').innerText()).includes('TEST-DETECTOR'));
   await size(page,'#q1',width);await size(page,'#btnSearch',width);
   if(kind==='detector'){
    await page.locator('#revPaper').fill('TEST-PAPER');await page.locator('#btnReverse').click();
    assert.ok((await page.locator('#resultPaper').innerText()).includes('TEST-GAS'));await size(page,'#revPaper',width);
   }
   await page.locator('#btnQueryManager').click();await page.locator('#queryManagerModal').waitFor({state:'visible'});
   await viewportProof(page,width,height,'query manager','#queryManagerModal .modal-card');
   await size(page,'#btnCloseQueryManagerModal',width);await page.locator('#btnCloseQueryManagerModal').click();
   if(kind==='leak'){
    await page.locator('#btnHazardSettings').click();await page.locator('#hazardSettingsModal').waitFor({state:'visible'});
    await viewportProof(page,width,height,'settings dialog','#hazardSettingsModal .modal-card');
    await page.locator('#btnCloseHazardSettingsModal').click();
   }
   const table=page.locator('#tableWrap .table-scroll');
   if(!await table.isVisible())await page.locator('#btnToggleOverview').click();
   await table.waitFor({state:'visible'});await size(page,'#tableWrap .table-scroll',width);
   const scroll=await table.evaluate(el=>{const from=el.scrollLeft,sw=el.scrollWidth,cw=el.clientWidth,ox=getComputedStyle(el).overflowX;
    el.scrollLeft=80;const moved=el.scrollLeft;el.scrollLeft=from;return {sw,cw,ox,moved};});
   assert.ok(scroll.sw<=scroll.cw||(/auto|scroll/.test(scroll.ox)&&scroll.moved>0),JSON.stringify({stage:'local table scrolling',width,scroll}));
  }else if(kind==='photo'){
   await page.locator('[data-mask-mode="sample"]').click();
   await size(page,'#sourceCanvas',width);const source=page.locator('#sourceCanvas');
   await source.scrollIntoViewIfNeeded();const box=await source.boundingBox();assert.ok(box&&box.height>0);
   await source.click({position:{x:Math.round(box.width*.08),y:Math.round(box.height*.82)}});
   await page.locator('#sampleText').getByText(/#ffffff/i).waitFor({timeout:10000});
   await size(page,'#compositeCanvas',width);await size(page,'#btnExportPng',width);
  }else assert.fail('unknown responsive suite');
  await viewportProof(page,width,height,kind+' actual interaction');
  console.log('Actual emulated '+device+' app interaction and responsive layout',kind,width+'x'+height);
 }
 // Restore actual initial mobile viewport for subsequent existing app/restore checks.
 await page.setViewportSize(device==='ios'?{width:390,height:664}:{width:393,height:851});
}
