import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {chromium,webkit,devices} from 'playwright';
import {verifyGuideBrowser} from './guide-browser.mjs';
assert.ok(process.env.SOP_GUIDE_CAPTURE_DIR,'explicit synthetic guide review path');
const mobile=process.env.SOP_ANDROID==='1'||process.env.SOP_MOBILE==='1',site=fileURLToPath(new URL('../site/',import.meta.url));
let browser;
try{browser=await (process.env.SOP_MOBILE==='1'?webkit:chromium).launch({headless:true});await verifyGuideBrowser(browser,site,mobile,mobile?{...devices[process.env.SOP_MOBILE==='1'?'iPhone 13':'Pixel 7']}:{},42);}
finally{await browser?.close();}
