import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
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
