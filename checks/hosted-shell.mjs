import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const replaceOnce=(s,from,to)=>{
 const first=s.indexOf(from);
 if(first===-1||s.indexOf(from,first+from.length)!==-1) throw Error('Hosted package source mismatch: '+from.slice(0,70));
 return s.slice(0,first)+to+s.slice(first+from.length);
};
const marker='<script type="application/json" id="localAiAssets">';
export function buildHosted(original){
 const start=original.indexOf(marker)+marker.length;
 const end=original.indexOf('</script>',start);
 if(start<marker.length||end<start)throw Error('Missing original AI payload');
 const source=JSON.parse(original.slice(start,end));
 if(Object.keys(source).length!==4)throw Error('Original payload incomplete');
 let s=original.slice(0,start)+'{}'+original.slice(end);
 s=replaceOnce(s,'<span class="chip">本機 AI 離線分割</span>','<span class="chip" id="hostedAiState" role="status">本機 AI 資產正在背景載入</span><a class="chip" href="offline.html" download>下載完整離線版</a>');
 const loader=`let localAiAssets = JSON.parse(document.getElementById("localAiAssets").textContent);
    // Only this private fixed resource GET can use native fetch. All ordinary
    // application requests remain subject to installOfflineNetworkGuard().
    const fetchOfflineAsset = window.fetch.bind(window);
    const offlineAssetUrl = new URL("./offline.html", location.href);
    let hostedAiPromise;
    const hostedAiState = document.getElementById("hostedAiState");
    const setHostedAiState = text => { hostedAiState.textContent = text; };
    const expectedAssetLengths = ${JSON.stringify(Object.fromEntries(Object.entries(source).map(([k,v])=>[k,v.length])))};
    function acquireLocalAiAssets(){
      if(Object.keys(localAiAssets).length === 4) return Promise.resolve(localAiAssets);
      if(!hostedAiPromise){
        setHostedAiState("本機 AI 資產正在背景載入");
        hostedAiPromise = (async()=>{
          if(offlineAssetUrl.origin !== location.origin || !["http:","https:"].includes(offlineAssetUrl.protocol)) throw Error("請下載完整離線版");
          const response = await fetchOfflineAsset(offlineAssetUrl.href,{method:"GET",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",cache:"default"});
          if(!response.ok) throw Error("AI 資產下載失敗");
          const html = await response.text();
          const marker = '<script type="application/json" id="localAiAssets">';
          const start = html.indexOf(marker);
          const from = start+marker.length;
          const end = html.indexOf('<' + '/script>',from);
          if(start<0||end<from) throw Error("AI 資產缺失");
          const payload = JSON.parse(html.slice(from,end));
          if(Object.keys(payload).length!==4||Object.entries(expectedAssetLengths).some(([key,length])=>typeof payload[key]!=="string"||payload[key].length!==length))throw Error("AI 資產不完整");
          localAiAssets = payload;
          setHostedAiState("本機 AI 資產已載入");
          return localAiAssets;
        })().catch(error=>{
          hostedAiPromise=null;setHostedAiState("本機 AI 資產尚未載入，使用AI時重試");throw error;
        });
      }
      return hostedAiPromise;
    }
    acquireLocalAiAssets().catch(()=>{});
`;
 s=replaceOnce(s,'const localAiAssets = JSON.parse(document.getElementById("localAiAssets").textContent);',loader);
 s=replaceOnce(s,'return Object.values(localAiAssets).every(value => typeof value === "string" && !value.startsWith("__LOCAL_AI_"));','return true; // hosted mode has the complete fixed offline download available');
 s=replaceOnce(s,'const moduleUrl = URL.createObjectURL(new Blob([decodeBase64ToText(localAiAssets.visionModuleBase64)]','await acquireLocalAiAssets();\n        const moduleUrl = URL.createObjectURL(new Blob([decodeBase64ToText(localAiAssets.visionModuleBase64)]');
 s=replaceOnce(s,'本機 AI 資產已內嵌。首次啟動會比一般去背慢，但之後可反覆使用。','本機 AI 資產在背景下載；首次使用可能需等待，之後可重複使用。');
 s=replaceOnce(s,'本機 AI 已內嵌在這個 HTML。首次啟動會慢一些，之後同一頁面可重複使用。','本機 AI 資產會在背景下載；首次使用可能需等待。');
 return s;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const dir=resolve(process.argv[2]||'site'),file=resolve(dir,'index.html');
 const original=readFileSync(file,'utf8');const hosted=buildHosted(original);
 // In the temporary deployment artifact only, keep exact original file bytes.
 renameSync(file,resolve(dir,'offline.html'));
 writeFileSync(file,hosted,'utf8');
}
