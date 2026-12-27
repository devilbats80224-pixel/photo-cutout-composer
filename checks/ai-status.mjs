// Closed diagnostic categories only. Never emit raw browser error messages or URLs.
export function classifyPhotoAiStatus(text) {
 if(typeof text!=='string')return 'unknown';
 if(text.startsWith('本機 AI 上次分割耗時約 '))return 'complete';
 if(text.startsWith('本機 AI 初始化失敗：')||text.startsWith('本機 AI 執行失敗：')){
  const phase=text.startsWith('本機 AI 初始化失敗：')?'init':'execute';
  const reason=/webgl|gl context|gpu|graphics/i.test(text)?'graphics':
    /wasm|webassembly|simd|out of memory/i.test(text)?'wasm':
    /blob:|dynamic import|module script/i.test(text)?'module':
    /model|segmenter|tflite/i.test(text)?'model':
    /security|permission|not allowed/i.test(text)?'security':'other';
  return phase+'-failed-'+reason;
 }
 if(text.startsWith('本機 AI 初始化中'))return 'initializing';
 if(text.startsWith('本機 AI 已就緒'))return 'ready';
 if(text.startsWith('本機 AI 資產已內嵌')||text.startsWith('本機 AI 尚未啟動'))return 'not-started';
 return 'unknown';
}
