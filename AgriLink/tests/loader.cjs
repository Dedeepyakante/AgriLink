const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const callbacks=[],scripts=[],w={};let mounts=0;w.agriRemount=()=>mounts++;
const exported={};
const code=ts.transpileModule(fs.readFileSync('app/client.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
vm.runInNewContext(code,{exports:exported,require:p=>p==='react'?{useEffect:f=>callbacks.push(f)}:{jsx:()=>null,jsxs:()=>null},window:w,document:{createElement:()=>({}),body:{appendChild:s=>{scripts.push(s);queueMicrotask(()=>s.onload())}},getElementById:()=>({})},Promise,Error});
const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 exported.default();const effect=callbacks.pop();const cleanup=effect();cleanup();effect();await flush();
 assert.deepEqual(scripts.map(s=>s.src),['/languages.js','/app.js']);assert.equal(mounts,1);
 effect();await flush();assert.equal(scripts.length,2);assert.equal(mounts,2);
 console.log('PASS: strict-mode mount/cleanup/remount and subsequent mounts load each script once and restore the app view.');
})().catch(e=>{console.error(e);process.exitCode=1});
